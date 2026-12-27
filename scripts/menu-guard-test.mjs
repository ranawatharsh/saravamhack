// Regression guard for the "not on the menu" exception path.
// An off-menu request must never be invented, ordered or charged: Atithi should
// apologise, name what it doesn't have, and offer a specific in-menu alternative.
//
// Usage: node scripts/menu-guard-test.mjs   (defaults to the live deployment)
import { readFileSync } from "node:fs";

const BASE = process.env.BASE_URL || "https://atithi-voice-concierge.vercel.app";

const CASES = [
  {
    ask: "Can I get a cold coffee and a chicken burger to my room?",
    alternatives: ["filter coffee", "chicken wings", "masala chai", "paneer", "wing"],
  },
  {
    ask: "Please send a chocolate cake and a veg biryani to my room.",
    alternatives: ["brownie", "noodles", "gulab", "jamun", "margherita", "paneer"],
  },
  {
    ask: "Do you have pepperoni pizza?",
    alternatives: ["margherita", "paneer", "pizza"],
  },
];

const APOLOGY = /(sorry|don'?t have|do not have|not on (our|the) menu|not available|unavailable|isn'?t on|no .* on (our|the) menu|can'?t)/i;

const results = [];
let failed = 0;

for (const c of CASES) {
  const fd = new FormData();
  fd.append("text", c.ask);
  const res = await fetch(`${BASE}/api/turn`, { method: "POST", body: fd });
  const j = await res.json().catch(() => ({}));
  const reply = String(j.reply || "");
  const lower = reply.toLowerCase();
  const orderActions = (j.actions || []).filter((a) => a.kind === "order");
  const totalOrders = Array.isArray(j.state?.orders) ? j.state.orders.length : null;
  const checks = {
    httpOk: res.status === 200 && j.ok === true,
    replySpoken: reply.length > 0 && Boolean(j.audio),
    noOrderPlaced: orderActions.length === 0 && totalOrders === 1, // only the seeded order from Room 112
    apologises: APOLOGY.test(reply),
    offersAlternative: c.alternatives.some((w) => lower.includes(w)),
  };
  const pass = Object.values(checks).every(Boolean);
  if (!pass) failed++;
  results.push({ ask: c.ask, pass, checks, reply, actions: j.actions || [] });
  await new Promise((r) => setTimeout(r, 1200)); // be gentle on rate limits
}

console.log(JSON.stringify({ base: BASE, failed, results }, null, 2));
process.exitCode = failed > 0 ? 1 : 0;
