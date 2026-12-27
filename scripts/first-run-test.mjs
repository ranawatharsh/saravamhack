// Validates the first-run onboarding strip, the post-checkout "Start over"
// banner, and mobile layout of the new elements.
// Usage: node scripts/first-run-test.mjs (with the app running on BASE_URL)
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const shots = resolve(root, "scripts/.tmp/shots");
mkdirSync(shots, { recursive: true });
const BASE = process.env.BASE_URL || "http://localhost:3000";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const report = { errors: [] };

// ---------- Desktop: onboarding → checkout → start over ---------------------
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, permissions: ["microphone"] });
  const page = await context.newPage();
  page.on("pageerror", (e) => report.errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") report.errors.push(`console: ${m.text().slice(0, 200)}`);
  });

  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForSelector(".stage.phase-idle", { timeout: 20000 });
  await page.waitForSelector(".onboard-strip", { timeout: 5000 });
  report.onboardingVisibleOnFirstVisit = true;
  report.feedbackLinkPresent = (await page.locator(".footer-link").count()) === 1;
  await page.waitForTimeout(400);
  await page.screenshot({ path: resolve(shots, "firstrun-onboarding.png"), fullPage: true });

  // Step 1: checkout prompt
  await page.getByRole("button", { name: /Express checkout I'd like to check out/i }).click();
  await page.waitForSelector(".msg-user", { timeout: 15000 });
  await page.waitForFunction(
    () => document.querySelectorAll(".msg-assistant .msg-bubble:not(.typing)").length >= 1 && !document.querySelector(".stage.phase-thinking"),
    null,
    { timeout: 30000 },
  );
  await page.waitForTimeout(400);
  report.onboardingHiddenAfterFirstMessage = (await page.locator(".onboard-strip").count()) === 0;
  report.checkoutStep1Reply = (await page.locator(".msg-assistant .msg-bubble").last().innerText()).trim();
  report.notYetCheckedOut = (await page.locator(".checkout-banner").count()) === 0;

  // Step 2: confirm via the text box
  await page.locator(".ask-bar input").fill("Yes, please go ahead with the express checkout.");
  await page.locator(".ask-bar input").press("Enter");
  await page.waitForSelector(".checkout-banner", { timeout: 30000 });
  report.checkoutBannerShown = true;
  report.checkoutReply = (await page.locator(".msg-assistant .msg-bubble").last().innerText()).trim();
  await page.waitForTimeout(500);
  await page.screenshot({ path: resolve(shots, "firstrun-checkout-banner.png"), fullPage: true });

  // Start over
  await page.locator(".checkout-reset").click();
  await page.waitForFunction(() => !document.querySelector(".checkout-banner") && document.querySelectorAll(".msg-user").length === 0, null, { timeout: 5000 });
  report.startOverClearedState = true;
  report.onboardingStaysHiddenAfterReset = (await page.locator(".onboard-strip").count()) === 0;

  // Onboarding "Open Front Desk" shortcut is wired: re-check in a fresh context below.
  await context.close();
}

// ---------- Fresh context: onboarding "Open the Front Desk" link -----------
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForSelector(".onboard-strip", { timeout: 15000 });
  await page.locator(".onboard-link").click();
  await page.waitForSelector(".staff-view", { timeout: 5000 });
  report.onboardingOpensFrontDesk = true;
  await context.close();
}

// ---------- Mobile: onboarding + no horizontal overflow ---------------------
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForSelector(".onboard-strip", { timeout: 15000 });
  await page.waitForTimeout(400);
  report.mobileOverflow = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
  }));
  await page.screenshot({ path: resolve(shots, "firstrun-mobile-onboarding.png"), fullPage: false });
  await context.close();
}

await browser.close();
console.log(JSON.stringify(report, null, 2));
