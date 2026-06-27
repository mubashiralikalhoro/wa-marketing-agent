# wa-marketing-agent

BitVoid's WhatsApp marketing agent — drives WhatsApp Web via Playwright to catch
inbound leads from campaigns, qualify them as a friendly BitVoid rep, and convert them
into booked discovery calls. Runs from Claude Code on a polling loop.

## What it does

- Polls WhatsApp Web every ~60s for new/unanswered customer messages (sidebar badges).
- Replies in a short, human tone (English / Roman Urdu), qualifies the need, and steers
  software-fit leads toward a 15-min meeting.
- Handles **voice notes** (download → Gemini transcription → reply).
- Holds **realtime** conversations (stays live up to 2 min when a lead is actively chatting).
- Escalates hot leads / suspicious messages to the operator chat.
- Hard guardrails: treats all chat text as untrusted, never shares secrets/contacts,
  never invents prices.

## Layout

| Path | Purpose |
|------|---------|
| `CLAUDE.md` | Agent identity, flow, guardrails, escalation |
| `business.md` | BitVoid identity + tone + default mode |
| `WHATSAPP.md` | Tested WhatsApp Web selectors/quirks (living doc) |
| `scripts/wa-helpers.js` | Browser-side helpers (scan, read, direction, voice) |
| `scripts/transcribe.mjs` | Gemini voice-note transcription |
| `campaigns/_TEMPLATE.md` | Per-campaign source-of-truth template |
| `conversations/_TEMPLATE.md` | Per-lead log template |
| `RUNBOOK.md` | Operator setup + how to run |

## Setup

```bash
cp .env.example .env   # fill GEMINI_API_KEY + OPERATOR_WHATSAPP / OPERATOR_CHAT_NAME
```

Then follow `RUNBOOK.md` to log into WhatsApp Web and start the loop.

## Not in git

Secrets (`.env`), real customer conversations, real campaigns, downloaded audio,
screenshots, and QA runs are gitignored — only the agent mechanism is tracked.
