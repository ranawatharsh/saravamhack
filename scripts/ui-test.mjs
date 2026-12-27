// Browser UI test with screenshots. Uses system Chrome + a fake microphone
// playing a Sarvam-generated guest request, so the real voice pipeline runs.
// Usage: node scripts/ui-test.mjs
import { chromium } from "playwright-core";
import { mkdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const shots = resolve(root, "scripts/.tmp/shots");
mkdirSync(shots, { recursive: true });
const BASE = process.env.BASE_URL || "http://localhost:3000";
const guestWav = resolve(root, "scripts/.tmp/guest-order.wav");
if (!existsSync(guestWav)) {
  console.error("Missing", guestWav, "- run `node scripts/make-guest-audio.mjs` first.");
  process.exit(1);
}

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-audio-capture=${guestWav}%noloop`,
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 950 },
  deviceScaleFactor: 1,
  permissions: ["microphone"],
});
const page = await context.newPage();
const errors = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text().slice(0, 300));
});
page.on("pageerror", (e) => errors.push(`PAGEERROR: ${e.message}`));

const report = {};

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForSelector(".stage", { timeout: 20000 });
await page.waitForTimeout(800);
await page.screenshot({ path: resolve(shots, "01-guest-initial.png"), fullPage: true });
report.initialTitle = await page.title();

// --- Text prompt: WiFi FAQ ------------------------------------------------
await page.getByRole("button", { name: /WiFi & stay FAQs/i }).click();
await page.waitForSelector(".msg-user", { timeout: 15000 });
await page.waitForFunction(
  () =>
    document.querySelectorAll(".msg-assistant .msg-bubble:not(.typing)").length >= 1 &&
    !document.querySelector(".stage")?.classList.contains("phase-thinking"),
  null,
  { timeout: 30000 },
);
await page.waitForTimeout(700);
report.faqReply = (await page.locator(".msg-assistant .msg-bubble").last().innerText()).trim();

// --- Text prompt: Room service order --------------------------------------
await page.getByRole("button", { name: /Room service Send a veg club sandwich/i }).click();
await page.waitForSelector(".action-chip", { timeout: 30000 });
await page.waitForFunction(() => !document.querySelector(".stage")?.classList.contains("phase-thinking"), null, { timeout: 30000 });
await page.waitForTimeout(700);
report.textOrderAction = (await page.locator(".action-chip").last().innerText()).replace(/\s+/g, " ").trim();
await page.screenshot({ path: resolve(shots, "02-guest-order.png"), fullPage: true });

// --- Front desk dashboard --------------------------------------------------
await page.getByRole("tab", { name: /Front Desk/i }).click();
await page.waitForSelector(".staff-view", { timeout: 10000 });
await page.waitForTimeout(500);
await page.screenshot({ path: resolve(shots, "03-staff.png"), fullPage: true });
report.kpis = await page.locator(".kpi-card").allInnerTexts();

// --- Reset, then real voice turn via fake microphone ------------------------
await page.getByRole("button", { name: /Reset/i }).click();
await page.waitForTimeout(400);
await page.getByRole("tab", { name: /Guest Concierge/i }).click();
await page.waitForSelector(".stage.phase-idle", { timeout: 10000 });

await page.locator(".orb").click();
await page.waitForSelector(".stage.phase-listening", { timeout: 8000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, "04-listening.png"), fullPage: false });

await page.waitForFunction(
  () => {
    const stage = document.querySelector(".stage");
    const user = document.querySelector(".msg-user");
    return Boolean(user) && stage && !stage.classList.contains("phase-listening") && !stage.classList.contains("phase-thinking");
  },
  null,
  { timeout: 40000 },
);
report.voiceUserText = (await page.locator(".msg-user .msg-bubble").first().innerText()).trim();
report.voiceReply = (await page.locator(".msg-assistant .msg-bubble").last().innerText()).trim();
report.voiceAction = (await page.locator(".action-chip").last().innerText().catch(() => "")).replace(/\s+/g, " ").trim();
await page.waitForTimeout(600);
await page.screenshot({ path: resolve(shots, "05-voice-result.png"), fullPage: true });

// End the call before moving on to the dashboard.
await page.locator(".end-call-btn").click({ timeout: 5000 });
await page.waitForFunction(() => !document.querySelector(".end-call-btn") && !document.querySelector(".call-pill"), null, { timeout: 5000 });
report.callEnded = true;

// --- Front desk after voice order ------------------------------------------
await page.getByRole("tab", { name: /Front Desk/i }).click();
await page.waitForSelector(".staff-view", { timeout: 10000 });
await page.waitForTimeout(500);
await page.screenshot({ path: resolve(shots, "06-staff-after-voice.png"), fullPage: true });
report.afterVoiceKpis = await page.locator(".kpi-card").allInnerTexts();

// --- Mobile viewport sanity shot --------------------------------------------
await page.setViewportSize({ width: 390, height: 844 });
await page.getByRole("tab", { name: /Guest Concierge/i }).click();
await page.waitForTimeout(500);
const overflow = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
report.mobileOverflow = overflow;
await page.screenshot({ path: resolve(shots, "07-mobile.png"), fullPage: false });

report.consoleErrors = errors;
console.log(JSON.stringify(report, null, 2));
await browser.close();
