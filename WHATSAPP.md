# WhatsApp Web automation — skill notes (living doc)

Tested facts about driving WhatsApp **Business** Web via Playwright MCP. **Keep this
updated**: whenever you discover a new selector, quirk, or better technique while
working in the browser, add it here and to `scripts/wa-helpers.js`. The loop reads
these as ground truth, so stale notes = broken passes.

## Hard rules (learned the hard way)

- **Open a chat:** Playwright *real* click on `#pane-side span[title="<name>"]`.
  Prefer this over `:has-text("<name>")` — has-text can match 2+ rows (e.g. the chat
  row + a quoted/preview row) and trip Playwright strict mode. `span[title=...]` is the
  exact chat title and unique. `WA.openChat()`'s programmatic `.click()` is UNRELIABLE
  for opening — use it only to locate, click with Playwright.
- **Send a message:** Playwright `browser_type` into `#main footer [contenteditable="true"]`
  with `submit:true`. Synthetic `execCommand`/keydown does NOT send (React ignores it).
- **Close/deselect a chat:** Playwright `browser_press_key` **Escape** (real key).
  Synthetic KeyboardEvent does nothing. Closing matters — an open chat auto-marks
  incoming as seen, so close after replying or you miss follow-ups.
- **Message direction:** `data-icon="tail-out"` = us, `tail-in` = them. Grouped
  consecutive messages omit the tail → inherit the previous row's direction.
  (The old `.message-in/.message-out` classes are GONE from current DOM.)
- **Unread:** sidebar row has `[aria-label*="unread"]`. This is the source of truth —
  never judge "new" from an open chat.
- **System notices** ("turned on disappearing messages", "missed call", "deleted this
  message", security-code changes) appear as the last sidebar preview but are NOT
  customer messages. The status-tick selector for "we sent last" is unreliable, so
  the unread badge is the primary pending signal.
- **Masking bug (fixed):** a system notice arriving AFTER an unanswered customer
  message — when that message was already auto-marked-seen (chat was open earlier, so
  no badge) — hides the lead. `WA.getUnreplied()` now flags such chats `needsVerify`
  instead of dropping them. Runner must OPEN a needsVerify chat and check
  `WA.lastReal()` (last non-system message); reply only if its `.dir === 'THEM'`.
  This is exactly how Taha's "estimate do" message got missed once.

## Voice notes

- Markers on the message row: `button[aria-label="Play voice message"]` + `data-icon="ptt-status"`.
- **You cannot read the audio from the page.** No `<audio>` element, no blob URL,
  `URL.createObjectURL` / `decodeAudioData` hooks capture nothing — WhatsApp decrypts
  and decodes in a Web Worker. Don't waste time on in-page extraction.
- **Working path = WhatsApp's own Download:**
  1. `browser_hover` the row (menu button only appears on hover).
  2. Click `WA.voiceMenuSelector()` → click **Download** menuitem.
  3. File lands in `.playwright-mcp/*.ogg`.
  4. `node scripts/transcribe.mjs <file>` → Roman-Urdu/English transcript (Gemini).
  5. `rm -f .playwright-mcp/*.ogg`.

## Other notes

- **Operator chat** = `OPERATOR_CHAT_NAME` from `.env` (the operator's WhatsApp chat).
  Send end-of-convo updates there. It's the operator, not a customer — don't run the
  sales flow on it. (Number/name live in `.env`, never hardcode in committed files.)
- Sidebar **search by raw number does NOT** create a new chat for an unsaved contact —
  it only filters existing chats. To message a new number reliably, save it as a
  contact first (or it must already be an existing chat).
- WhatsApp Business sidebar has promo banners ("background sync", "broadcast") that
  come and go — ignore them; key off `[role="row"]` items only.
- `tabs`/multiple WhatsApp Web sessions: NOT possible — one active tab per account.
  No parallel-tab multi-customer chatting. One chat open at a time.
