// Read-only verification of the deployed (or local) production site.
// Usage: node scripts/verify-live.mjs   (BASE_URL defaults to the Vercel production URL)
const BASE = process.env.BASE_URL || "https://atithi-voice-concierge.vercel.app";
const checks = [];
function check(name, cond, info) {
  checks.push({ name, pass: Boolean(cond), ...(cond ? {} : { info }) });
}

const health = await fetch(`${BASE}/api/health`).then((r) => r.json().catch(() => ({})));
check("health: api ok", health.ok === true, health);
check("health: database connected", health.database === "connected", health.dbError);
check("health: Sarvam key configured", health.keyConfigured === true);

for (const [path, needle] of [
  ["/", "Every guest request"],
  ["/login", "Enter the demo front desk"],
  ["/signup", "Create hotel account"],
  ["/demo", "demo.mp4"],
]) {
  const res = await fetch(BASE + path);
  const html = await res.text();
  check(`page ${path} renders`, res.status === 200 && html.includes(needle), { status: res.status });
}

{
  const head = await fetch(`${BASE}/demo.mp4`, { method: "HEAD" });
  check("demo.mp4 served", head.status === 200 && (head.headers.get("content-type") || "").includes("video/mp4"), head.status);
}

// Read-only demo guest room checks
{
  const room = await fetch(`${BASE}/api/public/room?slug=aranya&room=204&k=aranya-204-demo`);
  const json = await room.json().catch(() => ({}));
  check("demo guest room resolves", room.status === 200 && json.stay?.guestName === "Aarav Sharma" && json.stay?.propertyName === "Aranya Beach Resort", json.error);
  const folioEntries = json.state?.folios?.["204"] || [];
  check("demo folio seed present (room tariff charge)", folioEntries.some((f) => f.amount === 16000 && /Room tariff/i.test(f.label)), folioEntries);
  const ordersBefore = json.state?.orders?.length ?? -1;

  const bad = await fetch(`${BASE}/api/public/room?slug=aranya&room=204&k=wrong`);
  check("wrong room key rejected", bad.status === 403);

  const page = await fetch(`${BASE}/r/aranya/204?k=aranya-204-demo`);
  const html = await page.text();
  check("guest portal page renders", page.status === 200 && html.includes("Aarav Sharma") && html.includes("What was said"));

  // Harmless FAQ turn (no tools, no DB writes) through the real Sarvam pipeline
  const fd = new FormData();
  fd.append("slug", "aranya");
  fd.append("room", "204");
  fd.append("key", "aranya-204-demo");
  fd.append("text", "What's the WiFi password?");
  const t0 = Date.now();
  const turn = await fetch(`${BASE}/api/public/turn`, { method: "POST", body: fd });
  const data = await turn.json().catch(() => ({}));
  check("live guest turn (FAQ) works", turn.status === 200 && data.ok === true && /aranya2026/i.test(data.reply || "") && Boolean(data.audio), { status: turn.status, error: data.error, reply: data.reply });
  check("live turn is fast (< 8s)", Date.now() - t0 < 8000, `${Date.now() - t0}ms`);
  const after = await fetch(`${BASE}/api/public/room?slug=aranya&room=204&k=aranya-204-demo`).then((r) => r.json());
  check("FAQ turn did not mutate demo orders", (after.state?.orders?.length ?? -2) === ordersBefore);
}

// Demo front desk via one-click demo login (read-only state fetch)
{
  const demo = await fetch(`${BASE}/api/auth/demo`, { method: "POST" });
  const cookie = (demo.headers.getSetCookie?.() || [demo.headers.get("set-cookie") || ""]).map((c) => c.match(/atithi_session=([^;]+)/)).find(Boolean)?.[0] || "";
  check("demo login sets session", demo.status === 200 && cookie.startsWith("atithi_session="));
  const stateRes = await fetch(`${BASE}/api/desk/state`, { headers: { Cookie: cookie } });
  const state = await stateRes.json().catch(() => ({}));
  check("demo desk state loads", stateRes.status === 200 && state.snapshot?.property?.name === "Aranya Beach Resort" && state.snapshot?.rooms?.length === 3 && state.snapshot?.state?.tickets?.length >= 3, { status: stateRes.status, error: state.error });
  const noAuth = await fetch(`${BASE}/api/desk/state`);
  check("desk API without session is 401", noAuth.status === 401);
}

// PMS API read-only
{
  const rooms = await fetch(`${BASE}/api/v1/rooms`, { headers: { "x-api-key": "ak_aranya_demo_key" } });
  const json = await rooms.json().catch(() => ({}));
  check("PMS API lists demo rooms", rooms.status === 200 && json.rooms?.length === 3 && json.rooms[0].guestUrl?.includes("/r/aranya/"), json.error);
  const unauth = await fetch(`${BASE}/api/v1/rooms`);
  check("PMS API rejects missing key", unauth.status === 401);
}

{
  const qr = await fetch(`${BASE}/api/qr?text=${encodeURIComponent(`${BASE}/r/aranya/204?k=aranya-204-demo`)}`);
  check("QR endpoint returns SVG", qr.status === 200 && (qr.headers.get("content-type") || "").includes("image/svg+xml"));
}

const failed = checks.filter((c) => !c.pass);
console.log(JSON.stringify({ base: BASE, passed: checks.length - failed.length, failed: failed.length, checks }, null, 1));
process.exit(failed.length ? 1 : 0);
