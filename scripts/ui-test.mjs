// Browser UI test for the multi-tenant product (Playwright + system Chrome).
// Uses a throwaway hotel for mutating/admin flows (deleted at the end) and
// read-only checks on the seeded demo hotel.
//
// Usage: node scripts/ui-test.mjs   (server on BASE_URL, default http://localhost:3000)

import { chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = resolve(root, "scripts/.tmp");
const shots = resolve(tmp, "shots");
mkdirSync(shots, { recursive: true });
const BASE = process.env.BASE_URL || "http://localhost:3000";
const guestWav = resolve(tmp, "guest-order.wav");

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

async function api(path, { method = "GET", cookie, json } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (json !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(BASE + path, { method, headers, body: json !== undefined ? JSON.stringify(json) : undefined });
  const data = await res.json().catch(() => ({}));
  const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""];
  let sessionCookie = "";
  for (const c of setCookies) {
    const m = c.match(/atithi_session=([^;]+)/);
    if (m) sessionCookie = m[1];
  }
  return { status: res.status, data, sessionCookie };
}

const stamp = Date.now().toString(36);
const email = `owner.${stamp}@ui.atithi`;
const password = "ui-test-password-1";
let slug = "";
let roomKey = "";
let cleanupSlug = "";
const report = { checks: {}, consoleErrors: [] };

function check(name, cond, extra) {
  report.checks[name] = cond ? true : { pass: false, info: extra };
  if (!cond) console.error(`FAIL: ${name}`, extra !== undefined ? JSON.stringify(extra).slice(0, 240) : "");
}

// --- throwaway hotel -------------------------------------------------------
const signup = await api("/api/auth/signup", {
  method: "POST",
  json: { hotelName: `UI Palace ${stamp}`, location: "Udaipur", ownerName: "UI Owner", email, password },
});
if (signup.status !== 200) {
  console.error("signup failed", signup);
  process.exit(1);
}
slug = signup.data.property.slug;
cleanupSlug = slug;
const ownerSession = signup.sessionCookie;
const ownerCookie = `atithi_session=${ownerSession}`;
await api("/api/admin/property", {
  method: "PATCH",
  cookie: ownerCookie,
  json: {
    name: `UI Palace ${stamp}`,
    location: "Udaipur",
    wifiNetwork: "UI_Palace_WiFi",
    wifiPassword: "palace2026",
    checkoutTime: "11:00 AM",
    facts: "Breakfast: 7 to 10:30 AM at the lakeside lawn.\nPool: 6 AM to 8 PM.",
    onboarded: true,
  },
});
const addRoom = await api("/api/admin/rooms", {
  method: "POST",
  cookie: ownerCookie,
  json: { number: "101", roomType: "Garden Suite", guestName: "Riya Test", guests: 2 },
});
if (addRoom.status !== 200) {
  console.error("add room failed", addRoom);
  process.exit(1);
}
roomKey = addRoom.data.room.accessKey;

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-audio-capture=${guestWav}`,
    "--autoplay-policy=no-user-gesture-required",
    "--hide-scrollbars",
  ],
});

function watch(page) {
  page.on("pageerror", (e) => report.consoleErrors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") report.consoleErrors.push(`console: ${m.text().slice(0, 200)}`);
  });
}

try {
  // =========================================================================
  // A) Guest (fresh visitor): landing → demo guest portal → FAQ reply
  // =========================================================================
  const guestCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ["microphone"] });
  const guestPage = await guestCtx.newPage();
  watch(guestPage);

  await guestPage.goto(BASE, { waitUntil: "networkidle" });
  await guestPage.waitForSelector(".landing-hero", { timeout: 20000 });
  await guestPage.waitForTimeout(700);
  check("landing: headline + CTAs", (await guestPage.locator("h1").innerText()).includes("Every guest request") && (await guestPage.locator('a[href^="/r/"]').count()) >= 1);
  await guestPage.screenshot({ path: resolve(shots, "v2-landing.png"), fullPage: true });

  // click the primary "Try the live guest demo" CTA
  await guestPage.locator('a.btn-primary[href^="/r/aranya/204"]').first().click();
  await guestPage.waitForSelector(".stage", { timeout: 20000 });
  await guestPage.waitForSelector(".onboard-strip", { timeout: 8000 });
  const guestText = await guestPage.locator("body").innerText();
  check("guest portal (demo): loads room 204 stay", guestText.includes("Aarav Sharma") && guestText.includes("Aranya Beach Resort") && guestText.includes("Deluxe Garden View"));
  check("guest portal: onboarding strip shown on first visit", (await guestPage.locator(".onboard-strip").count()) === 1);
  await guestPage.waitForTimeout(700);
  await guestPage.screenshot({ path: resolve(shots, "v2-guest.png"), fullPage: true });

  // FAQ chip (read-only: no state change on the demo hotel)
  await guestPage.getByRole("button", { name: /WiFi & stay FAQs/i }).click();
  await guestPage.waitForSelector(".msg-user", { timeout: 15000 });
  await guestPage.waitForFunction(
    () => document.querySelectorAll(".msg-assistant .msg-bubble:not(.typing)").length >= 1 && !document.querySelector(".stage.phase-thinking"),
    null,
    { timeout: 30000 },
  );
  await guestPage.waitForTimeout(500);
  const faqReply = await guestPage.locator(".msg-assistant .msg-bubble").last().innerText();
  check("guest portal: FAQ answered from hotel facts", /aranya2026/i.test(faqReply), faqReply);
  check("guest portal: onboarding strip hidden after first request", (await guestPage.locator(".onboard-strip").count()) === 0);
  await guestPage.screenshot({ path: resolve(shots, "v2-guest-reply.png"), fullPage: true });
  await guestCtx.close();

  // =========================================================================
  // B) Login page + demo front desk via the one-click demo button (read-only)
  // =========================================================================
  const demoCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const demoPage = await demoCtx.newPage();
  watch(demoPage);
  await demoPage.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await demoPage.waitForSelector(".auth-card", { timeout: 15000 });
  check("login page: demo hint visible", (await demoPage.locator("body").innerText()).includes("owner@aranya.demo"));
  await demoPage.waitForTimeout(500);
  await demoPage.screenshot({ path: resolve(shots, "v2-login.png") });

  await demoPage.getByRole("button", { name: /Enter the demo front desk/i }).click();
  await demoPage.waitForURL("**/desk", { timeout: 20000 });
  await demoPage.waitForSelector(".staff-view", { timeout: 20000 });
  await demoPage.waitForTimeout(800);
  const deskText = await demoPage.locator("body").innerText();
  check("demo desk: loads Aranya dashboard", deskText.includes("Aranya Beach Resort") && deskText.includes("Requests & orders"));
  check("demo desk: shows seeded queue + folios", deskText.includes("Room 112") && deskText.includes("Extra bath towels") && deskText.includes("Room tariff"));
  await demoPage.screenshot({ path: resolve(shots, "v2-desk.png"), fullPage: true });
  await demoCtx.close();
  report.demoDeskViaButton = true;

  // =========================================================================
  // C) Admin: owner context for the throwaway hotel
  // =========================================================================
  const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await adminCtx.addCookies([{ name: "atithi_session", value: ownerSession, url: BASE }]);
  const adminPage = await adminCtx.newPage();
  watch(adminPage);

  await adminPage.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
  await adminPage.waitForSelector(".admin-page", { timeout: 15000 });
  check("admin overview: shows property + stats", (await adminPage.locator("body").innerText()).includes(`UI Palace ${stamp}`));
  await adminPage.waitForTimeout(500);
  await adminPage.screenshot({ path: resolve(shots, "v2-admin-overview.png"), fullPage: true });

  await adminPage.goto(`${BASE}/admin/rooms`, { waitUntil: "networkidle" });
  await adminPage.waitForSelector(".rooms-grid", { timeout: 15000 });
  await adminPage.waitForTimeout(500);
  const qrOk = await adminPage.evaluate(() => {
    const img = document.querySelector(".room-qr");
    return img ? img.complete && img.naturalWidth > 0 : false;
  });
  check("admin rooms: room card with QR rendered", (await adminPage.locator(".room-card").count()) === 1 && qrOk);
  // Add a room through the UI
  await adminPage.locator('input[placeholder="e.g. 204"]').fill("205");
  await adminPage.getByRole("button", { name: "Add room", exact: true }).click();
  await adminPage.waitForFunction(() => document.querySelectorAll(".room-card").length === 2, null, { timeout: 10000 });
  check("admin rooms: adding a room through the UI works", (await adminPage.locator("body").innerText()).includes("205"));
  await adminPage.screenshot({ path: resolve(shots, "v2-admin-rooms.png"), fullPage: true });

  await adminPage.goto(`${BASE}/admin/menu`, { waitUntil: "networkidle" });
  await adminPage.waitForSelector(".menu-row", { timeout: 15000 });
  check("admin menu: 21 starter items listed", (await adminPage.locator(".menu-row").count()) === 21, await adminPage.locator(".menu-row").count());
  await adminPage.waitForTimeout(400);
  await adminPage.screenshot({ path: resolve(shots, "v2-admin-menu.png") });

  await adminPage.goto(`${BASE}/admin/info`, { waitUntil: "networkidle" });
  await adminPage.waitForSelector(".admin-form", { timeout: 15000 });
  check("admin info: facts editor pre-filled", (await adminPage.locator("textarea").inputValue()).includes("Breakfast"));
  await adminPage.waitForTimeout(400);
  await adminPage.screenshot({ path: resolve(shots, "v2-admin-info.png") });

  await adminPage.goto(`${BASE}/admin/staff`, { waitUntil: "networkidle" });
  await adminPage.waitForSelector(".staff-list", { timeout: 15000 });
  check("admin staff: owner listed", (await adminPage.locator("body").innerText()).includes("UI Owner"));
  await adminPage.waitForTimeout(400);
  await adminPage.screenshot({ path: resolve(shots, "v2-admin-staff.png") });

  await adminPage.goto(`${BASE}/admin/integrations`, { waitUntil: "networkidle" });
  await adminPage.waitForSelector(".endpoint-card", { timeout: 15000 });
  const intText = await adminPage.locator("body").innerText();
  check("admin integrations: API key + endpoints documented", intText.includes("ak_") && intText.includes("/api/v1/rooms/checkin") && intText.includes("/api/v1/state"));
  await adminPage.waitForTimeout(400);
  await adminPage.screenshot({ path: resolve(shots, "v2-admin-integrations.png"), fullPage: true });

  await adminPage.goto(`${BASE}/onboarding`, { waitUntil: "networkidle" });
  await adminPage.waitForSelector(".onboard-grid", { timeout: 15000 });
  check("onboarding page renders for owner", (await adminPage.locator("body").innerText()).includes("get your hotel"));
  await adminPage.screenshot({ path: resolve(shots, "v2-onboarding.png"), fullPage: true });
  await adminCtx.close();

  // =========================================================================
  // D) Guest voice call on the throwaway hotel (fake mic → real pipeline)
  // =========================================================================
  const voiceCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ["microphone"] });
  const voicePage = await voiceCtx.newPage();
  watch(voicePage);
  await voicePage.goto(`${BASE}/r/${slug}/101?k=${roomKey}`, { waitUntil: "networkidle" });
  await voicePage.waitForSelector(".stage", { timeout: 20000 });
  const vText = await voicePage.locator("body").innerText();
  check("temp guest portal: custom hotel + guest + room type", vText.includes(`UI Palace ${stamp}`) && vText.includes("Riya Test") && vText.includes("Garden Suite"));
  check("temp guest portal: prompts built from menu", (await voicePage.getByRole("button", { name: /Room service/i }).innerText()).includes("Veg Club Sandwich"));

  await voicePage.locator(".orb").click();
  await voicePage.waitForSelector(".stage.phase-listening", { timeout: 8000 });
  await voicePage.waitForSelector(".call-pill", { timeout: 4000 });
  await voicePage.waitForFunction(
    () => document.querySelectorAll(".msg-user").length >= 1 && document.querySelectorAll(".action-chip").length >= 1 && document.querySelector(".stage")?.classList.contains("phase-speaking"),
    null,
    { timeout: 40000 },
  );
  await voicePage.waitForTimeout(700);
  const voiceTranscript = await voicePage.locator(".msg-user .msg-bubble").last().innerText();
  const voiceAction = await voicePage.locator(".action-chip").last().innerText();
  check("voice call: fake mic → real order placed", /club sandwich|masala chai/i.test(voiceTranscript) && /₹780|780/.test(voiceAction), { voiceTranscript, voiceAction });
  await voicePage.screenshot({ path: resolve(shots, "v2-guest-voice.png"), fullPage: true });
  await voicePage.locator(".end-call-btn").click();
  await voicePage.waitForFunction(() => !document.querySelector(".end-call-btn") && !document.querySelector(".call-pill"), null, { timeout: 5000 });
  check("voice call: End call cleans up", (await voicePage.locator(".stage.phase-idle").count()) === 1);

  // Typed follow-up with a special note: the note must show on the order card
  await voicePage.locator(".ask-bar input").fill("Please send a Filter Coffee to my room, less sugar.");
  await voicePage.locator(".ask-bar input").press("Enter");
  await voicePage.waitForFunction(
    () => document.querySelectorAll(".msg-user").length >= 2 && document.querySelectorAll(".action-chip").length >= 2 && !document.querySelector(".stage.phase-thinking"),
    null,
    { timeout: 30000 },
  );
  await voicePage.waitForTimeout(500);
  const noteText = await voicePage.locator(".action-note").last().innerText().catch(() => "");
  check("order card shows the kitchen note (less sugar)", /less sugar/i.test(noteText), noteText);
  await voicePage.screenshot({ path: resolve(shots, "v2-guest-note.png"), fullPage: true });
  await voiceCtx.close();

  // Desk for temp hotel should now show the order (owner session)
  const tempDeskCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await tempDeskCtx.addCookies([{ name: "atithi_session", value: ownerSession, url: BASE }]);
  const tempDesk = await tempDeskCtx.newPage();
  watch(tempDesk);
  await tempDesk.goto(`${BASE}/desk`, { waitUntil: "networkidle" });
  await tempDesk.waitForSelector(".queue-list .queue-item", { timeout: 15000 });
  const qText = await tempDesk.locator(".queue-list").innerText();
  check("desk (temp hotel): voice order appears in live queue", /Room service/.test(qText) && /Riya Test/.test(qText) && /780/.test(qText), qText.slice(0, 200));
  check("desk (temp hotel): kitchen note box shows the guest's note", /Kitchen note/i.test(qText) && /less sugar/i.test(qText), qText.slice(0, 300));
  await tempDesk.screenshot({ path: resolve(shots, "v2-desk-temp.png"), fullPage: true });
  await tempDeskCtx.close();

  // =========================================================================
  // E) Mobile: landing + guest portal have no horizontal overflow
  // =========================================================================
  const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mobPage = await mobCtx.newPage();
  watch(mobPage);
  await mobPage.goto(BASE, { waitUntil: "networkidle" });
  await mobPage.waitForSelector(".landing-hero", { timeout: 15000 });
  await mobPage.waitForTimeout(500);
  const mobLanding = await mobPage.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check("mobile landing: no horizontal overflow", mobLanding.sw <= mobLanding.cw + 1, mobLanding);
  await mobPage.screenshot({ path: resolve(shots, "v2-mobile-landing.png"), fullPage: false });

  await mobPage.goto(`${BASE}/r/aranya/204?k=aranya-204-demo`, { waitUntil: "networkidle" });
  await mobPage.waitForSelector(".stage", { timeout: 15000 });
  await mobPage.waitForSelector(".onboard-strip", { timeout: 8000 });
  await mobPage.waitForTimeout(500);
  const mobGuest = await mobPage.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check("mobile guest portal: no horizontal overflow", mobGuest.sw <= mobGuest.cw + 1, mobGuest);
  await mobPage.screenshot({ path: resolve(shots, "v2-mobile-guest.png"), fullPage: false });
  await mobCtx.close();
} catch (err) {
  report.fatal = err instanceof Error ? err.message : String(err);
  console.error("UI TEST ERROR:", report.fatal);
} finally {
  await browser.close();
  // cleanup throwaway hotel
  try {
    if (cleanupSlug) {
      const pg = (await import("pg")).default;
      const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
      await pool.query("delete from properties where slug = $1", [cleanupSlug]);
      await pool.end();
    }
  } catch (err) {
    console.error("cleanup failed:", err);
  }
}

report.consoleErrors = [...new Set(report.consoleErrors)];
console.log(JSON.stringify(report, null, 1));
const failed = Object.values(report.checks).filter((v) => v !== true).length + (report.fatal ? 1 : 0) + (report.consoleErrors.length ? 1 : 0);
if (failed) process.exitCode = 1;
