// Verifies the deployed production site is publicly reachable and functional.
const BASE = process.env.BASE_URL || "https://atithi-voice-concierge.vercel.app";
const out = {};

async function get(path) {
  const res = await fetch(BASE + path, { redirect: "manual" });
  const text = await res.text();
  return { status: res.status, type: res.headers.get("content-type"), len: text.length, body: text.slice(0, 160) };
}

{
  const h = await get("/api/health");
  out.health = { status: h.status, body: h.body };
}
{
  const h = await get("/");
  out.home = { status: h.status, type: h.type, len: h.len, hasTitle: h.body.includes("Atithi") || h.len > 20000 };
}
{
  const h = await get("/demo");
  out.demoPage = { status: h.status, type: h.type, len: h.len };
}
{
  const res = await fetch(BASE + "/demo.mp4", { method: "HEAD" });
  out.demoVideo = { status: res.status, type: res.headers.get("content-type"), bytes: res.headers.get("content-length") };
}
{
  const res = await fetch(BASE + "/demo-poster.jpg", { method: "HEAD" });
  out.poster = { status: res.status, type: res.headers.get("content-type") };
}
{
  const fd = new FormData();
  fd.append("text", "Hi! Can I get a masala chai and a paneer tikka?");
  const t0 = Date.now();
  const res = await fetch(BASE + "/api/turn", { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  out.turn = {
    status: res.status,
    ok: data.ok,
    ms: Date.now() - t0,
    reply: data.reply,
    actions: data.actions?.map((a) => `${a.label} | ${a.detail}`),
    audio: data.audio ? "received" : null,
    error: data.error,
    meta: data.meta,
  };
}

console.log(JSON.stringify(out, null, 2));
