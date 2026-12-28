// Full API + product end-to-end test against a running server (default localhost:3000).
// Creates a throwaway hotel (signup → rooms → menu → guest voice/text turns →
// desk updates → staff login → PMS API → webhook), verifies everything, and
// deletes the throwaway property afterwards. The seeded demo hotel is only read.
//
// Usage: node scripts/e2e.mjs   (BASE_URL=http://localhost:3000 to override)

import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000";

function loadEnv() {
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
}
loadEnv();

const results = [];
function check(name, cond, extra) {
  results.push({ name, pass: Boolean(cond), ...(extra !== undefined ? { info: extra } : {}) });
  if (!cond) console.error(`FAIL: ${name}`, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : "");
}

function grabCookie(res) {
  const raw = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""];
  for (const c of raw) {
    const m = c.match(/atithi_session=([^;]+)/);
    if (m) return `atithi_session=${m[1]}`;
  }
  return "";
}

async function api(path, { method = "GET", cookie, headers = {}, json, form } = {}) {
  const h = { ...headers };
  if (cookie) h.Cookie = cookie;
  let body;
  if (json !== undefined) {
    h["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  } else if (form) {
    body = form;
  }
  const res = await fetch(BASE + path, { method, headers: h, body, redirect: "manual" });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 300) };
  }
  return { status: res.status, data, text, cookie: grabCookie(res) };
}

const stamp = Date.now().toString(36);
const email = `owner.${stamp}@test.atithi`;
const staffEmail = `staff.${stamp}@test.atithi`;
const password = "test-password-123";
let slug = "";
let ownerCookie = "";
let staffCookie = "";
let apiKey = "";
let room101 = null;
let webhookHits = [];

// Tiny local webhook receiver
const hookServer = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    try {
      webhookHits.push(JSON.parse(body));
    } catch {
      /* ignore */
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end('{"ok":true}');
  });
});
await new Promise((resolve) => hookServer.listen(0, "127.0.0.1", resolve));
const hookPort = hookServer.address().port;

try {
  // 1) Health + public pages -----------------------------------------------
  {
    const h = await api("/api/health");
    check("health ok + db connected + key configured", h.status === 200 && h.data.ok === true && h.data.database === "connected" && h.data.keyConfigured === true, h.data);
    const home = await api("/");
    check("landing renders", home.status === 200 && home.text.includes("Every guest request") && home.text.includes("Try the live guest demo"));
    const login = await api("/login");
    check("login page renders", login.status === 200 && login.text.includes("Enter the demo front desk"));
    const signup = await api("/signup");
    check("signup page renders", signup.status === 200 && signup.text.includes("Create hotel account"));
    const deskNoAuth = await api("/desk");
    check("desk redirects when logged out", [302, 303, 307, 308].includes(deskNoAuth.status) && String(deskNoAuth.data.raw || "").length >= 0, deskNoAuth.status);
    const adminNoAuth = await api("/admin");
    check("admin redirects when logged out", [302, 303, 307, 308].includes(adminNoAuth.status), adminNoAuth.status);
    const stateNoAuth = await api("/api/desk/state");
    check("desk API requires login", stateNoAuth.status === 401);
  }

  // 2) Demo hotel (read-only checks) ---------------------------------------
  {
    const demo = await api("/api/public/room?slug=aranya&room=204&k=aranya-204-demo");
    check("demo room resolves with seeded stay", demo.status === 200 && demo.data.stay?.guestName === "Aarav Sharma" && demo.data.stay?.propertyName === "Aranya Beach Resort");
    const folio = demo.data.state?.folios?.["204"] || [];
    const seededTariff = folio.some((f) => f.amount === 16000 && /Room tariff/i.test(f.label));
    check("demo folio seeded (room tariff charge present; live orders may add to it)", seededTariff, folio);
    const bad = await api("/api/public/room?slug=aranya&room=204&k=wrong-key");
    check("guest room rejects wrong key", bad.status === 403);
    const guestPage = await api("/r/aranya/204?k=aranya-204-demo");
    check("guest portal page renders", guestPage.status === 200 && guestPage.text.includes("What was said"));
    const guestBad = await api("/r/aranya/204?k=nope");
    check("guest portal shows invalid-link notice", guestBad.status === 200 && guestBad.text.includes("isn&#x27;t valid"));
    const qr = await fetch(`${BASE}/api/qr?text=${encodeURIComponent("https://example.com/r/aranya/204")}`);
    check("QR SVG endpoint works", qr.status === 200 && (qr.headers.get("content-type") || "").includes("image/svg+xml"));
  }

  // 3) Signup creates a new tenant -----------------------------------------
  {
    const s = await api("/api/auth/signup", {
      method: "POST",
      json: { hotelName: `Test Palace ${stamp}`, location: "Jaipur", ownerName: "Test Owner", email, password },
    });
    check("signup creates hotel + session", s.status === 200 && s.data.ok === true && s.data.redirect === "/onboarding" && s.cookie.length > 10, s.data);
    ownerCookie = s.cookie;
    slug = s.data.property?.slug || "";
    check("slug generated", /^test-palace/.test(slug), slug);
    const dup = await api("/api/auth/signup", { method: "POST", json: { hotelName: "Dup", location: "", ownerName: "Dup", email, password } });
    check("duplicate email rejected", dup.status === 409);
  }

  // 4) Admin: property, rooms, menu ----------------------------------------
  {
    const p = await api("/api/admin/property", {
      method: "PATCH",
      cookie: ownerCookie,
      json: { name: `Test Palace ${stamp}`, location: "Jaipur", wifiNetwork: "Palace_WiFi", wifiPassword: "palace123", checkoutTime: "11:00 AM", facts: "Breakfast: 7 to 10 AM at the courtyard.\nPool: 6 AM to 8 PM.", onboarded: true },
    });
    check("admin can update property facts", p.status === 200 && p.data.property?.wifiPassword === "palace123" && p.data.property?.onboarded === true);

    const r = await api("/api/admin/rooms", { method: "POST", cookie: ownerCookie, json: { number: "101", roomType: "Royal Suite", guestName: "Riya Test", guests: 2 } });
    check("add room 101 with guest", r.status === 200 && r.data.room?.status === "occupied" && r.data.room?.accessKey?.length > 5, r.data);
    room101 = r.data.room;
    const dupRoom = await api("/api/admin/rooms", { method: "POST", cookie: ownerCookie, json: { number: "101" } });
    check("duplicate room rejected", dupRoom.status === 409);
    const bulk = await api("/api/admin/rooms/bulk", { method: "POST", cookie: ownerCookie, json: { numbers: "102, 103\n101", roomType: "Garden Room" } });
    check("bulk add rooms skips duplicate", bulk.status === 200 && bulk.data.added === 2 && bulk.data.skipped === 1, bulk.data);

    const menu = await api("/api/admin/menu", { cookie: ownerCookie });
    const chai = (menu.data.items || []).find((i) => i.itemKey === "masala-chai");
    check("starter menu seeded (21 items)", menu.status === 200 && menu.data.items?.length === 21 && chai && chai.price === 180, menu.data.items?.length);
    const add = await api("/api/admin/menu", { method: "POST", cookie: ownerCookie, json: { name: "Chicken Tikka Roll", category: "snacks", price: 320, prepMins: 18, veg: false } });
    check("add menu item", add.status === 200 && add.data.item?.itemKey === "chicken-tikka-roll" && add.data.item?.veg === false, add.data);
    const patchItem = await api(`/api/admin/menu/${add.data.item.id}`, { method: "PATCH", cookie: ownerCookie, json: { price: 340 } });
    check("edit menu price", patchItem.status === 200 && patchItem.data.item?.price === 340);
    const staff = await api("/api/admin/staff", { method: "POST", cookie: ownerCookie, json: { name: "Front Desk Test", email: staffEmail, password: "staff-pass-123" } });
    check("owner can add staff", staff.status === 200 && staff.data.user?.role === "staff", staff.data);
    apiKey = (await api("/api/admin/integrations", { cookie: ownerCookie })).data.apiKey || "";
    check("integrations returns API key", apiKey.startsWith("ak_"));
  }

  // 5) Front-desk API + auth state -----------------------------------------
  {
    const desk = await api("/api/desk/state", { cookie: ownerCookie });
    check("desk state for new hotel is isolated (0 orders, 3 rooms)", desk.status === 200 && desk.data.snapshot?.state?.orders?.length === 0 && desk.data.snapshot?.rooms?.length === 3, desk.data.snapshot?.state?.orders?.length);
    check("desk snapshot includes guest link", /^\/r\/test-palace/.test(desk.data.snapshot?.guestHref || ""), desk.data.snapshot?.guestHref);
  }

  // 6) Guest portal API + turns --------------------------------------------
  {
    const key = room101.accessKey;
    const room = await api(`/api/public/room?slug=${slug}&room=101&k=${encodeURIComponent(key)}`);
    check("new hotel guest room resolves with its own data", room.status === 200 && room.data.stay?.propertyName === `Test Palace ${stamp}` && room.data.stay?.guestName === "Riya Test" && room.data.stay?.roomType === "Royal Suite");
    const wrongKey = await api(`/api/public/room?slug=${slug}&room=101&k=bad`);
    check("new hotel guest room rejects wrong key", wrongKey.status === 403);

    const form = new FormData();
    form.append("slug", slug);
    form.append("room", "101");
    form.append("key", key);
    form.append("text", "Hi, can I get a Chicken Tikka Roll and a Masala Chai to my room? Less spicy, please.");
    const t1 = await api("/api/public/turn", { method: "POST", form });
    check("voice-turn pipeline (text input) places order", t1.status === 200 && t1.data.ok === true && t1.data.actions?.some((a) => a.kind === "order") && t1.data.audio, { status: t1.status, actions: t1.data.actions, err: t1.data.error });
    check("reply mentions total (₹520 = 340 + 180)", /520/.test(t1.data.reply || ""), t1.data.reply);
    const orders = t1.data.state?.orders || [];
    check("order stored in DB (1 order, ₹520)", orders.length === 1 && orders[0].total === 520 && orders[0].room === "101", orders[0]);
    check("special note captured on order + surfaced on the guest action card", /spicy/i.test(orders[0]?.notes || "") && /spicy/i.test(t1.data.actions?.find((a) => a.kind === "order")?.notes || ""), { orderNotes: orders[0]?.notes, action: t1.data.actions?.[0] });
    const folio = (t1.data.state?.folios?.["101"] || []).reduce((s, f) => s + f.amount, 0);
    check("folio charged ₹520", folio === 520, folio);

    // Off-menu: allowed to fail the order; must not create a new order
    const t2 = await api("/api/public/turn", { method: "POST", form: makeForm({ slug, room: "101", key, text: "Do you have pepperoni pizza?" }) });
    const offOrders = t2.data.state?.orders || [];
    const lower = String(t2.data.reply || "").toLowerCase();
    check("off-menu: no order placed, apologises + suggests in-menu option", t2.status === 200 && offOrders.length === 1 && /(sorry|don'?t have|do not have|not on|aren'?t)/.test(lower) && lower.includes("margherita"), t2.data.reply);

    // Hindi housekeeping
    const t3 = await api("/api/public/turn", { method: "POST", form: makeForm({ slug, room: "101", key, text: "मेरे कमरे में दो एक्स्ट्रा तौलिए भेज दीजिए।" }) });
    check("Hindi housekeeping creates ticket + Hindi reply", t3.status === 200 && t3.data.actions?.some((a) => a.kind === "ticket") && /[\u0900-\u097F]/.test(t3.data.reply || ""), { reply: t3.data.reply, actions: t3.data.actions });
    const tickets = t3.data.state?.tickets || [];
    check("housekeeping ticket stored for room 101", tickets.some((t) => t.type === "housekeeping" && t.room === "101"), tickets.length);
  }

  // 7) Webhook + desk updates + PMS API ------------------------------------
  {
    const hookUrl = `http://127.0.0.1:${hookPort}/hook`;
    const hookSave = await api("/api/admin/integrations", { method: "POST", cookie: ownerCookie, json: { action: "set_webhook", webhookUrl: hookUrl } });
    check("webhook URL saved", hookSave.status === 200 && hookSave.data.webhookUrl === hookUrl);

    const key = room101.accessKey;
    webhookHits = [];
    const t4 = await api("/api/public/turn", { method: "POST", form: makeForm({ slug, room: "101", key, text: "Please send a Masala Chai to my room." }) });
    check("second order via guest turn", t4.status === 200 && (t4.data.state?.orders || []).length === 2, t4.data.actions);
    await new Promise((r) => setTimeout(r, 900));
    const localBase = /localhost|127\.0\.0\.1/.test(BASE);
    check(
      localBase ? "webhook received order.created" : "webhook received order.created (skipped: receiver is localhost-only)",
      !localBase || webhookHits.some((h) => h.event === "order.created" && h.data?.order?.room === "101"),
      webhookHits.map((h) => h.event),
    );

    const desk = await api("/api/desk/state", { cookie: ownerCookie });
    const notedOrder = desk.data.snapshot.state.orders.find((o) => o.room === "101" && /spicy/i.test(o.notes || ""));
    check("desk queue carries the special note for the kitchen", Boolean(notedOrder), desk.data.snapshot.state.orders.map((o) => ({ id: o.id, notes: o.notes })));
    const order = desk.data.snapshot.state.orders.find((o) => o.room === "101" && o.status === "placed");
    check("desk sees the placed order", Boolean(order), desk.data.snapshot.state.orders.map((o) => `${o.id}:${o.status}`));
    const upd = await api(`/api/desk/orders/${order.id}`, { method: "PATCH", cookie: ownerCookie, json: { status: "preparing" } });
    check("desk can mark order preparing", upd.status === 200);
    const ticket = desk.data.snapshot.state.tickets.find((t) => t.type === "housekeeping");
    const updT = await api(`/api/desk/tickets/${ticket.id}`, { method: "PATCH", cookie: ownerCookie, json: { status: "resolved" } });
    check("desk can resolve a ticket", updT.status === 200);
    const after = await api("/api/desk/state", { cookie: ownerCookie });
    check("status changes persisted", after.data.snapshot.state.orders.find((o) => o.id === order.id)?.status === "preparing" && after.data.snapshot.state.tickets.find((t) => t.id === ticket.id)?.status === "resolved");
    const guestPoll = await api(`/api/public/room?slug=${slug}&room=101&k=${encodeURIComponent(key)}`);
    const gpOrders = guestPoll.data?.state?.orders || [];
    const gpTickets = guestPoll.data?.state?.tickets || [];
    check(
      "guest polling sees staff status updates",
      gpOrders.find((o) => o.id === order.id)?.status === "preparing" && gpTickets.find((t) => t.id === ticket.id)?.status === "resolved",
      { status: guestPoll.status, error: guestPoll.data?.error, raw: guestPoll.data?.raw, url: `/api/public/room?slug=${slug}&room=101&k=${key}` },
    );

    // PMS API
    const noKey = await api("/api/v1/rooms");
    check("PMS API rejects missing key", noKey.status === 401);
    const roomsV1 = await api("/api/v1/rooms", { headers: { "x-api-key": apiKey } });
    check("PMS API lists rooms with guestUrl", roomsV1.status === 200 && roomsV1.data.rooms?.length === 3 && roomsV1.data.rooms.find((r) => r.number === "101")?.guestUrl?.includes("/r/"));
    const checkin = await api("/api/v1/rooms/checkin", { method: "POST", headers: { "x-api-key": apiKey }, json: { room: "102", guestName: "PMS Guest", guests: 2, roomType: "Garden Room" } });
    check("PMS check-in works", checkin.status === 200 && checkin.data.ok === true && typeof checkin.data.guestUrl === "string" && checkin.data.guestUrl.includes("/r/"), checkin.data);
    const guest102 = await api(`/api/public/room?slug=${slug}&room=102&k=${encodeURIComponent(checkin.data.guestUrl.split("k=")[1])}`);
    check("PMS check-in room is guest-ready (fresh folio, guest name)", guest102.status === 200 && guest102.data.roomStatus === "occupied" && guest102.data.stay.guestName === "PMS Guest" && (guest102.data.state.folios?.["102"] || []).length === 0);
    const stateV1 = await api("/api/v1/state", { headers: { "x-api-key": apiKey } });
    check("PMS state returns orders + requests", stateV1.status === 200 && stateV1.data.ok === true && stateV1.data.orders?.length === 2 && stateV1.data.requests?.length >= 1);
    const checkout = await api("/api/v1/rooms/checkout", { method: "POST", headers: { "x-api-key": apiKey }, json: { room: "102" } });
    check("PMS checkout works", checkout.status === 200 && checkout.data.ok === true && checkout.data.total === 0);
    const guest102After = await api(`/api/public/room?slug=${slug}&room=102&k=${encodeURIComponent(checkin.data.guestUrl.split("k=")[1])}`);
    check("after PMS checkout the room shows checked out", guest102After.data.roomStatus === "checked_out" && guest102After.data.state.checkedOut.includes("102"));
  }

  // 8) Staff login + role isolation ----------------------------------------
  {
    const ownerLogin = await api("/api/auth/login", { method: "POST", json: { email, password } });
    check("owner login → /admin", ownerLogin.status === 200 && ownerLogin.data.redirect === "/admin", ownerLogin.data);
    const staffLogin = await api("/api/auth/login", { method: "POST", json: { email: staffEmail, password: "staff-pass-123" } });
    check("staff login → /desk", staffLogin.status === 200 && staffLogin.data.redirect === "/desk", staffLogin.data);
    staffCookie = staffLogin.cookie;
    const staffDesk = await api("/api/desk/state", { cookie: staffCookie });
    check("staff can read desk state", staffDesk.status === 200 && staffDesk.data.snapshot.user.role === "staff");
    const staffAdmin = await api("/api/admin/property", { method: "PATCH", cookie: staffCookie, json: { name: "Hacked" } });
    check("staff cannot change hotel settings", staffAdmin.status === 403, staffAdmin.status);
    const badLogin = await api("/api/auth/login", { method: "POST", json: { email, password: "wrong-password" } });
    check("wrong password rejected", badLogin.status === 401);
  }

  // 9) Demo login endpoint --------------------------------------------------
  {
    const demo = await api("/api/auth/demo", { method: "POST" });
    check("demo front-desk login works", demo.status === 200 && demo.data.redirect === "/desk" && demo.cookie.length > 10);
    const demoDesk = await api("/api/desk/state", { cookie: demo.cookie });
    check("demo desk shows Aranya", demoDesk.status === 200 && demoDesk.data.snapshot.property.name === "Aranya Beach Resort");
  }
} catch (err) {
  console.error("E2E crashed:", err);
  results.push({ name: "e2e crashed", pass: false, info: String(err) });
} finally {
  hookServer.close();
  // Cleanup: remove the throwaway property (cascades to users, rooms, orders…)
  try {
    if (slug) {
      const pg = (await import("pg")).default;
      const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
      await pool.query("delete from properties where slug = $1", [slug]);
      await pool.end();
      results.push({ name: `cleanup: deleted test property ${slug}`, pass: true });
    }
  } catch (err) {
    console.error("Cleanup failed:", err);
  }
}

const failed = results.filter((r) => !r.pass);
console.log(JSON.stringify({ base: BASE, passed: results.length - failed.length, failed: failed.length, results }, null, 1));
process.exit(failed.length ? 1 : 0);

function makeForm(fields) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
}
