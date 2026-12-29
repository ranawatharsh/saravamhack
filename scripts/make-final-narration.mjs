// Generates the narration segments for the ~2-minute final demo video using
// Sarvam Bulbul v4 Flash (English, warm female brand voice). Writes MP3s +
// manifest.json (text + duration) into scripts/.tmp/narr/.
//
// Usage: node scripts/make-final-narration.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "scripts/.tmp/narr");
mkdirSync(outDir, { recursive: true });

for (const f of [".env", ".env.local"]) {
  try {
    for (const line of readFileSync(resolve(root, f), "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* ignore */
  }
}
const KEY = process.env.SARVAM_API_KEY;
if (!KEY) {
  console.error("SARVAM_API_KEY missing");
  process.exit(1);
}

export const SEGMENTS = [
  {
    id: "N1",
    text: "In a hotel, most guest requests start the same way: a call to the front desk. A sandwich at midnight, extra towels, the WiFi password, the bill. Staff juggle those calls while checking guests in, orders get misheard, and guests who speak another language struggle to be understood.",
  },
  {
    id: "N2",
    text: "So we built Atithi: a twenty-four seven voice concierge behind a QR code in every room. Guests speak in their own language: Atithi takes real action, and keeps the front desk in the loop. Let me show you.",
  },
  {
    id: "N3",
    text: "Here's Room 204. Watch what happens when a guest taps once, and just speaks.",
  },
  {
    id: "N4",
    text: "Atithi matched the menu, priced the order, charged the room's folio, and sent it to the kitchen, in about three seconds. The call keeps listening for the next request until the guest ends it.",
  },
  {
    id: "N5",
    text: "Meanwhile, the same order appears on the front desk dashboard, with the guest's note and updated folio. Staff update the status in one click, and the guest's screen stays in sync.",
  },
  {
    id: "N6",
    text: "Setup takes minutes. Every room gets a private link and printable QR code; check guests in or out, or rotate a link anytime.",
  },
  {
    id: "N7a",
    text: "The menu, prices and hotel facts are editable.",
  },
  {
    id: "N7b",
    text: "Atithi answers only from what you write, and escalates anything else to your team instead of guessing.",
  },
  {
    id: "N8",
    text: "And for operations: a PMS API for check-in and checkout, plus webhooks that push every order and request into your existing systems.",
  },
  {
    id: "N9",
    text: "Atithi is live, powered by four Sarvam AI models: Saaras v4 for speech to text, Sarvam 105B for the agent and tools, Bulbul v4 Flash for the voice, and Mayura for staff translations. One tap, every guest request handled. That's Atithi.",
  },
];

const manifest = [];
for (const seg of SEGMENTS) {
  const mp3 = resolve(outDir, `${seg.id}.mp3`);
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      text: seg.text,
      language_code: "en-IN",
      model: "bulbul:v4-flash",
      speaker: "simran_en_customer",
      output_audio_codec: "mp3",
      pace: 1.06,
      temperature: 0.45,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.audios?.[0]) {
    console.error("TTS failed for", seg.id, res.status, JSON.stringify(data).slice(0, 300));
    process.exit(1);
  }
  writeFileSync(mp3, Buffer.from(data.audios[0], "base64"));
  const duration = parseFloat(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", mp3]).toString(),
  );
  manifest.push({ ...seg, duration: Number(duration.toFixed(2)) });
  console.log(`${seg.id}: ${duration.toFixed(2)}s (${seg.text.split(/\s+/).length} words)`);
}
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, "manifest.json"), JSON.stringify(manifest, null, 1));
console.log("total narration:", manifest.reduce((s, m) => s + m.duration, 0).toFixed(1) + "s");
