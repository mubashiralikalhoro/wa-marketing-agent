// Transcribe a customer voice note with Gemini.
// Usage: node scripts/transcribe.mjs <audioFilePath>
// Prints the transcript to stdout. Reads GEMINI_API_KEY / GEMINI_MODEL from .env.
//
// WhatsApp voice notes are OGG/Opus. Gemini is multimodal — we send the audio
// inline and ask for a verbatim transcript plus the detected language so the
// agent can reply in the same language (English / Roman Urdu).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dir = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  const env = {};
  try {
    const raw = readFileSync(resolve(__dir, '..', '.env'), 'utf8');
    for (const line of raw.split('\n')) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
      if (m && !line.trim().startsWith('#')) env[m[1]] = m[2];
    }
  } catch {}
  return env;
}

async function main() {
  const file = process.argv[2];
  if (!file) { console.error('usage: node transcribe.mjs <audioFile>'); process.exit(2); }

  const env = loadEnv();
  const key = env.GEMINI_API_KEY || process.env.GEMINI_API_KEY;
  const model = env.GEMINI_MODEL || 'gemini-2.0-flash';
  if (!key) { console.error('missing GEMINI_API_KEY'); process.exit(2); }

  const bytes = readFileSync(file);
  const b64 = bytes.toString('base64');
  const mime = file.endsWith('.mp3') ? 'audio/mp3'
    : file.endsWith('.m4a') ? 'audio/mp4'
    : file.endsWith('.wav') ? 'audio/wav' : 'audio/ogg';

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
  const body = {
    contents: [{
      parts: [
        { text: 'Transcribe this voice message verbatim, then transliterate the ENTIRE transcript into the English/Latin alphabet (Roman script). Output ONLY that romanized transcript — no Devanagari, no Arabic/Urdu script, no translation, no extra words. Example of the required style: "yeh ek voice note hai check karne ke liye ke tumhara text to speech system kaise kaam kar raha hai".' },
        { inlineData: { mimeType: mime, data: b64 } },
      ],
    }],
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) { console.error(`gemini ${res.status}: ${await res.text()}`); process.exit(1); }
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim();
  if (!text) { console.error('no transcript in response'); process.exit(1); }
  process.stdout.write(text);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
