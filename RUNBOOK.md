# Operator Runbook

How to run the marketing agent.

## One-time setup

1. **Playwright MCP** must be connected (it is — `mcp__playwright__*` tools available).
2. Open WhatsApp Web once and scan the QR with the business phone:
   - Ask Claude: "open WhatsApp Web in Playwright" → it navigates to `https://web.whatsapp.com`.
   - Scan the QR on screen with the phone. Session persists in the browser profile.
3. Add your real campaigns into `campaigns/` (copy `_TEMPLATE.md`). Keep them accurate — the agent only says what's in them.

## Running the 2-minute loop

In Claude Code, start the loop:

```
/loop 2m Check WhatsApp Web for new unread customer messages. For each new message, follow CLAUDE.md: match the campaign, reply in a friendly tone, steer toward a 15-min meeting, and log it in conversations/.
```

Each fire: Claude opens/checks WhatsApp via Playwright, finds unread chats, replies to genuinely new messages only, and updates `conversations/`.

Stop the loop anytime with `/loop stop` (or just interrupt).

> Tip: keep the cycle cheap — only act on chats with the unread badge, skip the rest.

## Manual single pass

Don't want the loop? Just say: **"check whatsapp and reply to new messages"** and Claude runs one cycle.

## Daily operator tasks

- Update meeting slots in each campaign file with real availability.
- Review `conversations/` flagged **Booking** → confirm the meeting on the real calendar, reply with confirmation, move stage to **Booked**.
- Spot-check tone. Adjust CLAUDE.md tone rules if needed.

## Handoff points (human required)

- **Booking stage:** agent collects name + email + preferred slot and flags it. You book the real event.
- Anything legal, pricing-negotiation, or angry-customer → take over the chat manually.
