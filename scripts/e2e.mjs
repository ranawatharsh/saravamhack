// End-to-end API test against the local dev server.
// Usage: node scripts/e2e.mjs
// Tests: health, FAQ (no tools), room service order, Hindi housekeeping (translation),
// repeated order, bill, checkout confirmation flow, post-checkout guard.

import { readFileSync } from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000";

function loadEnv() {
  try {
    const raw = readFileSync(new URL("../.env", import.meta.url), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {}
}
loadEnv();

const results = [];
let state = null;
let history = [];

async function turn(label, text, { saveAudio = false } = {}) {
  const fd = new FormData();
  fd.append("text", text);
  fd.append("history", JSON.stringify(history.slice(-10)));
  fd.append("state", JSON.stringify(state));
  const t0 = Date.now();
  const res = await fetch(`${BASE}/api/turn`, { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  const entry = {
    label,
    http: res.status,
    ok: data.ok,
    ms: Date.now() - t0,
    transcript: data.transcript,
    lang: data.languageCode,
    reply: data.reply,
    actions: data.actions?.map((a) => `${a.label} | ${a.detail}`),
    audio: data.audio ? `${Math.round((data.audio.length * 0.75) / 1024)}KB mp3` : null,
    ttsError: data.ttsError,
    meta: data.meta,
    error: data.error,
  };
  results.push(entry);
  if (data.ok) {
    state = data.state;
    history.push({ role: "user", content: data.transcript });
    history.push({ role: "assistant", content: data.reply });
    if (saveAudio && data.audio) {
      const b64 = data.audio.split(",")[1];
      const fs = await import("node:fs");
      fs.mkdirSync(new URL("./.tmp", import.meta.url), { recursive: true });
      fs.writeFileSync(new URL(`./.tmp/${label}.mp3`, import.meta.url), Buffer.from(b64, "base64"));
    }
  }
  return data;
}

// 1) Health
{
  const res = await fetch(`${BASE}/api/health`);
  results.push({ label: "health", http: res.status, body: await res.json() });
}

// 2) FAQ — should not call tools
await turn("faq-wifi", "What's the WiFi password?");

// 3) Room service order (English)
await turn("order-en", "Hi, can I get a veg club sandwich and two masala chais sent to my room, less sugar please?", { saveAudio: true });

// 4) Hindi housekeeping (translation via Mayura)
await turn("housekeeping-hi", "मेरे कमरे में दो एक्स्ट्रा तौलिए और एक टूथब्रश भेज दीजिए।", { saveAudio: true });

// 5) AC complaint
await turn("maintenance-en", "The AC in my room isn't cooling properly, it's quite warm in here.");

// 6) Restaurant / policy FAQ
await turn("faq-breakfast", "What time does breakfast start and where is it served?");

// 7) Checkout — step 1 (must NOT check out yet)
await turn("checkout-ask", "I'd like to check out now. What's my total?");
{
  const stillIn = state && !state.checkedOut.includes("204");
  results.push({ label: "checkout-not-premature", passed: stillIn });
}

// 8) Checkout — step 2 (confirm)
await turn("checkout-confirm", "Yes, please go ahead with the express checkout.");
{
  const out = state && state.checkedOut.includes("204");
  results.push({ label: "checkout-completed", passed: out, checkout: state?.checkouts?.[0] });
}

// 9) Post-checkout guard — ordering should be refused gracefully
await turn("post-checkout-order", "Actually, can I also order a masala chai now?");

console.log(JSON.stringify(results, null, 2));
console.log("\n--- FINAL STATE SUMMARY ---");
console.log(
  JSON.stringify(
    {
      orders: state?.orders?.map((o) => ({ id: o.id, total: o.total, status: o.status, staffNote: o.staffNote })),
      tickets: state?.tickets?.map((t) => ({ id: t.id, type: t.type, title: t.title, status: t.status, staffNote: t.staffNote })),
      checkedOut: state?.checkedOut,
      folio204Total: state?.folios?.["204"]?.reduce((s, f) => s + f.amount, 0),
    },
    null,
    2,
  ),
);
