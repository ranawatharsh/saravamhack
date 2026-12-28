// Registry guard for the "not on the menu" exception path (multi-tenant version).
// Creates a throwaway hotel + room, asks for off-menu items, verifies Atithi
// apologises, offers a specific in-menu alternative and never places/charges an
// order — then deletes the throwaway hotel.
//
// Usage: node scripts/menu-guard-test.mjs   (BASE_URL defaults to the live deployment)
import { readFileSync } from "node:fs";

const BASE = process.env.BASE_URL || "https://atithi-voice-concierge.vercel.app";
for (const f of [".env", ".env.local"]) {
  try {
    for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* ignore */
  }
}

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

const APOLOGY = /(sorry|don'?t have|do not have|not on (our|the) menu|not available|unavailable|isn'?t on|no .* on (our|the) menu|can'?t|aren'?t)/i;

const stamp = Date.now().toString(36);
const email = `owner.guard.${stamp}@test.atithi`;
let slug = "";
let key = "";
const results = [];
let failed = 0;

try {
  // Throwaway hotel
  const signupRes = await fetch(`${BASE}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hotelName: `Guard Test ${stamp}`, location: "Test", ownerName: "Guard", email, password: "guard-test-password" }),
  });
  const signup = await signupRes.json();
  const sessionCookie = (signupRes.headers.getSetCookie?.() || [signupRes.headers.get("set-cookie") || ""])
    .map((c) => c.match(/atithi_session=([^;]+)/))
    .find(Boolean)?.[0];
  if (signupRes.status !== 200 || !signup.ok) throw new Error(`signup failed: ${JSON.stringify(signup)}`);
  slug = signup.property.slug;
  const roomRes = await fetch(`${BASE}/api/admin/rooms`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
    body: JSON.stringify({ number: "101", roomType: "Test Room", guestName: "Test Guest", guests: 1 }),
  });
  const room = await roomRes.json();
  if (!room.ok) throw new Error(`add room failed: ${JSON.stringify(room)}`);
  key = room.room.accessKey;

  for (const c of CASES) {
    const fd = new FormData();
    fd.append("slug", slug);
    fd.append("room", "101");
    fd.append("key", key);
    fd.append("text", c.ask);
    const res = await fetch(`${BASE}/api/public/turn`, { method: "POST", body: fd });
    const j = await res.json().catch(() => ({}));
    const reply = String(j.reply || "");
    const lower = reply.toLowerCase();
    const orderActions = (j.actions || []).filter((a) => a.kind === "order");
    const totalOrders = Array.isArray(j.state?.orders) ? j.state.orders.length : null;
    const folioTotal = (j.state?.folios?.["101"] || []).reduce((s, f) => s + f.amount, 0);
    const checks = {
      httpOk: res.status === 200 && j.ok === true,
      replySpoken: reply.length > 0 && Boolean(j.audio),
      noOrderPlaced: orderActions.length === 0 && totalOrders === 0,
      notCharged: folioTotal === 0,
      apologises: APOLOGY.test(reply),
      offersAlternative: c.alternatives.some((w) => lower.includes(w)),
    };
    const pass = Object.values(checks).every(Boolean);
    if (!pass) failed++;
    results.push({ ask: c.ask, pass, checks, reply });
    await new Promise((r) => setTimeout(r, 1200));
  }
} catch (err) {
  failed++;
  results.push({ error: err instanceof Error ? err.message : String(err) });
} finally {
  try {
    if (slug) {
      const pg = (await import("pg")).default;
      const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
      await pool.query("delete from properties where slug = $1", [slug]);
      await pool.end();
    }
  } catch (err) {
    console.error("cleanup failed:", err);
  }
}

console.log(JSON.stringify({ base: BASE, failed, results }, null, 1));
process.exit(failed ? 1 : 0);
