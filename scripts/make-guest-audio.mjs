// Generates a "guest voice" WAV used for the Chrome fake-microphone demo recording
// and UI tests. Usage: node scripts/make-guest-audio.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = resolve(root, "scripts/.tmp");
mkdirSync(tmp, { recursive: true });

const env = {};
for (const line of readFileSync(resolve(root, ".env"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const KEY = env.SARVAM_API_KEY;

const lines = [
  {
    name: "guest-order",
    speaker: "shubh_enhi_ads",
    text: "Hi! Can I get a veg club sandwich and two masala chais?",
  },
  {
    name: "guest-hindi",
    speaker: "shubh_enhi_ads",
    text: "मेरे कमरे में दो एक्स्ट्रा तौलिए भेज दीजिए।",
  },
];

for (const line of lines) {
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      text: line.text,
      language_code: line.name === "guest-hindi" ? "hi-IN" : "en-IN",
      model: "bulbul:v4-flash",
      speaker: line.speaker,
      output_audio_codec: "mp3",
      pace: 1.06,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.audios?.[0]) {
    console.error("TTS failed", res.status, JSON.stringify(data).slice(0, 400));
    process.exit(1);
  }
  const mp3Path = resolve(tmp, `${line.name}.mp3`);
  const wavPath = resolve(tmp, `${line.name}.wav`);
  writeFileSync(mp3Path, Buffer.from(data.audios[0], "base64"));

  // 450 ms lead-in silence, speech, 2 s tail silence — 48 kHz mono 16-bit PCM.
  execFileSync("ffmpeg", [
    "-y",
    "-i",
    mp3Path,
    "-af",
    "adelay=450:all=1,apad=pad_dur=2",
    "-ar",
    "48000",
    "-ac",
    "1",
    "-c:a",
    "pcm_s16le",
    wavPath,
  ], { stdio: "ignore" });
  console.log(`wrote ${wavPath}`);
}
