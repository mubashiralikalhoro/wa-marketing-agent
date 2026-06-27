// BitVoid WhatsApp Web helpers — console (DOM-read) side of the loop.
// Install once per pass via Playwright browser_evaluate (paste this whole IIFE),
// then call window.WA.getUnread() / WA.openChat() / WA.readOpen().
//
// TESTED REALITY (don't fight it):
//  - READ from the SIDEBAR badge, never trust an open chat (opening marks seen).
//  - SENDING and CLOSING must use REAL key events (Playwright browser_type /
//    browser_press_key). Synthetic KeyboardEvents are ignored by WhatsApp's React
//    handlers — execCommand-send and synthetic-Escape DO NOT work. Proven by test.
//
// Per-chat loop the runner executes:
//   1. evaluate(this file)            -> install WA
//   2. WA.getUnread()                 -> [{name, preview, unread}]
//   3. for each unread chat:
//        WA.openChat(name)            -> opens it (marks it seen — that's why we close after)
//        WA.readOpen()                -> {title, msgs:[{dir,text}]}  (decide reply)
//        Playwright browser_type into '#main footer [contenteditable="true"]', submit:true
//        Playwright browser_press_key 'Escape'   -> DESELECT so new msgs re-badge
//        append to conversations/<id>.md
//   4. wait 60s, repeat.

(() => {
  const PANE = '#pane-side';
  const txt = (el) => (el ? el.innerText.replace(/\s+/g, ' ').trim() : '');
  const rows = () => [...document.querySelectorAll(`${PANE} [role="row"]`)];

  // Sidebar chats that currently show an unread badge.
  function getUnread() {
    return rows().map((r) => {
      const badge = r.querySelector('[aria-label*="unread"]');
      if (!badge) return null;
      const titleEl = r.querySelector('span[title]');
      const name = titleEl ? titleEl.getAttribute('title') : txt(r.querySelector('[role="gridcell"]')).split(' ')[0];
      const count = (badge.getAttribute('aria-label') || '').match(/\d+/);
      return { name, preview: txt(r).replace(name, '').trim(), unread: count ? +count[0] : 1 };
    }).filter(Boolean);
  }

  // Open a sidebar chat by exact name. Returns true if found.
  function openChat(name) {
    const row = rows().find((r) => {
      const t = r.querySelector('span[title]');
      return t ? t.getAttribute('title') === name : r.innerText.includes(name);
    });
    if (!row) return false;
    (row.querySelector('[role="gridcell"]') || row).click();
    return true;
  }

  // Direction of a message row. RELIABLE marker = the bubble tail icon:
  //   data-icon="tail-out" => our message (US), "tail-in" => their message (THEM).
  // Grouped consecutive messages omit the tail, so inherit the previous direction.
  // (.message-in/.message-out classes are NOT present in current WhatsApp DOM.)
  function rowDirs(main) {
    let last = 'THEM';
    return [...main.querySelectorAll('[role="row"]')].map((r) => {
      const dir = r.querySelector('[data-icon="tail-out"]') ? 'US'
        : r.querySelector('[data-icon="tail-in"]') ? 'THEM' : last;
      last = dir;
      return { dir, text: txt(r) };
    }).filter((m) => m.text.length > 1 && !m.text.startsWith('Messages and calls are end-to-end'));
  }

  // Read the currently-open conversation (call after openChat).
  function readOpen() {
    const main = document.querySelector('#main');
    if (!main) return { open: false };
    const header = main.querySelector('header');
    const title = header ? header.querySelector('span[title]') : null;
    return { open: true, title: title ? title.getAttribute('title') : txt(header), msgs: rowDirs(main) };
  }

  // Last message of the open chat + a per-direction count. Used by realtime mode
  // to detect a NEW incoming reply: poll lastMsg(), compare .them count vs before.
  function lastMsg() {
    const main = document.querySelector('#main');
    if (!main) return { open: false };
    const all = rowDirs(main);
    return {
      open: true,
      them: all.filter((m) => m.dir === 'THEM').length,
      us: all.filter((m) => m.dir === 'US').length,
      last: all[all.length - 1] || null,
    };
  }

  // Best-effort: sidebar chats whose LAST message is incoming and not yet answered.
  // Detects an outgoing status tick (Sent/Delivered/Read) in the row preview — if
  // present we replied last; if absent (and it's a real chat) they're awaiting us.
  // getUnread() (badge) is still the primary signal; this catches read-but-unreplied.
  // System/notice previews that are NOT customer messages — ignore as "pending".
  const SYSTEM_RE = /turned on disappearing messages|disappear from this chat|you (?:added|removed|created)|changed the|security code|missed (?:voice|video) call|deleted this message|joined using|left$/i;

  // Returns chats that may need a reply:
  //   unread:true     -> definitely pending (sidebar badge).
  //   needsVerify:true -> badge is absent BUT the last preview is a system notice
  //     (e.g. "disappearing messages"), which can MASK a real unanswered message that
  //     was already auto-marked-seen. Runner must OPEN it and check the last
  //     NON-system message direction (use WA.lastReal()); reply only if it's THEM.
  // Chats with no badge and a normal preview are assumed answered (genuine new
  // messages always raise a badge once we close chats after replying).
  function getUnreplied() {
    return rows().map((r) => {
      const titleEl = r.querySelector('span[title]');
      if (!titleEl) return null;
      const name = titleEl.getAttribute('title');
      const preview = txt(r).replace(name, '').trim();
      const hasUnread = !!r.querySelector('[aria-label*="unread"]');
      if (hasUnread) return { name, unread: true, needsVerify: false, preview };
      if (SYSTEM_RE.test(preview)) return { name, unread: false, needsVerify: true, preview };
      return null;
    }).filter(Boolean);
  }

  // Last NON-system message of the open chat (dir + text). For needsVerify chats:
  // if .dir === 'THEM' it's an unanswered customer message hidden behind a notice.
  function lastReal() {
    const main = document.querySelector('#main');
    if (!main) return { open: false };
    const real = rowDirs(main).filter((m) => !SYSTEM_RE.test(m.text));
    return { open: true, last: real[real.length - 1] || null };
  }

  // --- Voice notes ---------------------------------------------------------
  // Is the LAST incoming message a voice note (and not yet answered)?
  // TESTED markers: a button[aria-label="Play voice message"] + data-icon "ptt-status".
  // (We CANNOT read the audio bytes from the page — WhatsApp decrypts/decodes in a
  //  Web Worker, so there is no <audio> element and no exposed blob URL. The working
  //  path is WhatsApp's own context-menu -> Download. See whoever runs this / CLAUDE.md.)
  function lastIsVoice() {
    const main = document.querySelector('#main');
    if (!main) return false;
    const rows = [...main.querySelectorAll('[role="row"]')];
    const last = rows[rows.length - 1];
    if (!last) return false;
    const isVoice = !!last.querySelector('button[aria-label="Play voice message"], [data-icon="ptt-status"]');
    const out = !!last.querySelector('[data-icon="tail-out"]');
    return isVoice && !out;
  }

  // Selector for the per-message context-menu button on the last voice note.
  // Runner: hover the row first (button only renders on hover), then Playwright-click
  // this, then click the "Download" menuitem. File saves to .playwright-mcp/*.ogg.
  function voiceMenuSelector() {
    return '#main [role="row"]:has(button[aria-label="Play voice message"]) button[aria-label^="Context menu for message"]';
  }

  window.WA = { getUnread, getUnreplied, openChat, readOpen, lastMsg, lastReal, lastIsVoice, voiceMenuSelector };
  return JSON.stringify({ installed: true, unread: getUnread() });
})();
