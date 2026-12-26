// Quick live smoke test for the Sarvam endpoints used by Atithi.
// Usage: node scripts/smoke.mjs
// Reads SARVAM_API_KEY from .env (no dependencies).

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnv() {
  try {
    const raw = readFileSync(resolve(root, ".env"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {}
}
loadEnv();

const KEY = process.env.SARVAM_API_KEY;
if (!KEY) {
  console.error("SARVAM_API_KEY missing in .env");
  process.exit(1);
}

const BASE = "https://api.sarvam.ai";
const h = { "api-subscription-key": KEY };

async function post(path, body, extraHeaders = {}) {
  const started = Date.now();
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { ...h, "Content-Type": "application/json", ...extraHeaders },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: res.status, ms: Date.now() - started, json };
}

const results = {};

// 1) TTS — English + Hindi + Tamil
for (const [lang, speaker, text] of [
  ["en-IN", "simran_en_customer", "Good evening, Mr. Sharma. Your veg club sandwich and masala chai are on the way."],
  ["hi-IN", "simran_en_customer", "नमस्ते! आपका ऑर्डर रसोई में भेज दिया गया है, लगभग पच्चीस मिनट में पहुँच जाएगा।"],
]) {
  const r = await post("/text-to-speech", {
    text, language_code: lang, model: "bulbul:v4-flash", speaker, output_audio_codec: "mp3",
  });
  results[`tts:${lang}:${speaker}`] = {
    status: r.status, ms: r.ms,
    audio: r.status === 200 ? `${Math.round((r.json.audios?.[0]?.length ?? 0) * 0.75 / 1024)}KB base64` : undefined,
    err: r.status !== 200 ? (r.json.error?.message || r.json.detail || r.json) : undefined,
  };
  if (r.status === 200 && lang === "en-IN") {
    mkdirSync(resolve(root, "scripts/.tmp"), { recursive: true });
    writeFileSync(resolve(root, "scripts/.tmp/sample.mp3"), Buffer.from(r.json.audios[0], "base64"));
  }
}

// 2) STT round-trip using the generated sample.mp3
try {
  const mp3 = readFileSync(resolve(root, "scripts/.tmp/sample.mp3"));
  const fd = new FormData();
  fd.append("file", new Blob([mp3], { type: "audio/mpeg" }), "sample.mp3");
  fd.append("model", "saaras:v4");
  fd.append("mode", "transcribe");
  const t0 = Date.now();
  const res = await fetch(BASE + "/speech-to-text", { method: "POST", headers: h, body: fd });
  const json = await res.json();
  results["stt:roundtrip"] = { status: res.status, ms: Date.now() - t0, json };
} catch (e) {
  results["stt:roundtrip"] = { error: String(e) };
}

// 3) Chat + tool calling on both 105B variants
const tools = [{
  type: "function",
  function: {
    name: "place_room_service_order",
    description: "Place a room service order",
    parameters: {
      type: "object",
      properties: { items: { type: "array", items: { type: "object", properties: { id: { type: "string" }, quantity: { type: "integer" } }, required: ["id", "quantity"] } } },
      required: ["items"],
    },
  },
}];
const messages = [
  { role: "system", content: "You are Atithi, a hotel voice concierge. Use tools for orders. Reply briefly." },
  { role: "user", content: "Please send one veg club sandwich and two masala chai to my room." },
];
for (const [label, payload] of [
  ["chat:conversations", { model: "sarvam-105b-conversations", messages, tools, tool_choice: "auto", temperature: 0.35, max_tokens: 700 }],
  ["chat:105b:null", { model: "sarvam-105b", messages, tools, tool_choice: "auto", temperature: 0.35, max_tokens: 700, reasoning_effort: null }],
  ["chat:105b:none", { model: "sarvam-105b", messages, tools, tool_choice: "auto", temperature: 0.35, max_tokens: 700, reasoning_effort: "none" }],
  ["chat:105b:plain", { model: "sarvam-105b", messages, tools, tool_choice: "auto", temperature: 0.35, max_tokens: 700 }],
]) {
  const r = await post("/v2/chat/completions", payload);
  const msg = r.json.choices?.[0]?.message;
  results[label] = {
    status: r.status, ms: r.ms,
    finish: r.json.choices?.[0]?.finish_reason,
    content: msg?.content?.slice(0, 120),
    tool_calls: msg?.tool_calls?.map((t) => `${t.function.name}(${t.function.arguments})`),
    err: r.status !== 200 ? (r.json.error?.message || r.json.detail || r.json) : undefined,
  };
}

// 4) Mayura translate
{
  const r = await post("/translate", {
    input: "कमरे में एसी ठीक से ठंडा नहीं कर रहा है, कृपया जल्दी कुछ कीजिए।",
    source_language_code: "hi-IN", target_language_code: "en-IN", model: "mayura:v1", mode: "modern-colloquial",
  });
  results["translate:hi-en"] = { status: r.status, ms: r.ms, text: r.json.translated_text, err: r.status !== 200 ? r.json : undefined };
}

console.log(JSON.stringify(results, null, 2));
