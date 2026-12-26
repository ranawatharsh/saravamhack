// Second end-to-end pass: late checkout, wake-up call, taxi, escalation, Hinglish.
import { readFileSync } from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const results = [];
let state = null;
let history = [];

async function turn(label, text) {
  const fd = new FormData();
  fd.append("text", text);
  fd.append("history", JSON.stringify(history.slice(-10)));
  fd.append("state", JSON.stringify(state));
  const res = await fetch(`${BASE}/api/turn`, { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  results.push({
    label,
    http: res.status,
    ok: data.ok,
    ms: data.meta?.totalMs,
    lang: data.languageCode,
    reply: data.reply,
    actions: data.actions?.map((a) => `${a.label} | ${a.detail}`),
    audio: data.audio ? "yes" : "no",
    error: data.error,
  });
  if (data.ok) {
    state = data.state;
    history.push({ role: "user", content: data.transcript });
    history.push({ role: "assistant", content: data.reply });
  }
}

await turn("late-checkout-ok", "Can I get a late checkout till 1:30 PM please?");
await turn("late-checkout-late", "Actually, could I keep the room until 4 PM instead?");
await turn("wakeup", "Please schedule a wake-up call for 6:30 AM tomorrow.");
await turn("taxi", "Book a taxi to Mopa airport tomorrow at 7:30 AM for two people.");
await turn("escalation", "I've had a bad stomach ache since morning. Can a doctor come to my room?");
await turn("hinglish-order", "Bhaiya ek paneer tikka aur ek masala chai bhej do room pe, thoda kam spicy.");
await turn("unknown-faq", "Do you allow pets at the resort?");
await turn("bill-anytime", "How much is my bill so far?");

console.log(JSON.stringify(results, null, 2));
console.log("\n--- tickets ---");
console.log(JSON.stringify(state?.tickets?.map((t) => ({ id: t.id, type: t.type, title: t.title, status: t.status, priority: t.priority, staffNote: t.staffNote })), null, 2));
console.log("\n--- orders ---");
console.log(JSON.stringify(state?.orders?.map((o) => ({ id: o.id, total: o.total, notes: o.notes, staffNote: o.staffNote })), null, 2));
console.log("\n--- wakeups ---", JSON.stringify(state?.wakeups));
