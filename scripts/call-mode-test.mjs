// Verifies "call mode" end to end in a real browser with fake microphones:
//   A) Looping guest voice  → one tap starts a call, Atithi replies and the mic
//      reopens on its own, a second request is placed without touching the orb,
//      then "End call" stops everything.
//   B) Silent microphone    → listening with no speech pauses quietly (call stays
//      open, no error), tapping resumes, a typed message works on the call, and
//      tapping the orb while Atithi speaks interrupts it (barge-in).
//
// Usage: node scripts/call-mode-test.mjs (server on BASE_URL + scripts/.tmp/guest-order.wav)
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = resolve(root, "scripts/.tmp");
const shots = resolve(tmp, "shots");
mkdirSync(shots, { recursive: true });
const BASE = process.env.BASE_URL || "http://localhost:3000";
const guestWav = resolve(tmp, "guest-order.wav");
const silentWav = resolve(tmp, "silence.wav");
if (!existsSync(guestWav)) {
  console.error("Missing scripts/.tmp/guest-order.wav — run `npm run demo:audio` first.");
  process.exit(1);
}
if (!existsSync(silentWav)) {
  execFileSync("ffmpeg", ["-y", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono", "-t", "2", "-c:a", "pcm_s16le", silentWav], { stdio: "ignore" });
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
const report = { errors: [], multiTurn: {}, quietPause: {} };

async function openPage(wavFile) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, permissions: ["microphone"] });
  const page = await context.newPage();
  page.on("pageerror", (e) => report.errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") report.errors.push(`console: ${m.text().slice(0, 200)}`);
  });
  await page.addInitScript((wav) => {
    // Chrome reads the fake capture file from the command line, so nothing to do here.
    void wav;
  }, wavFile);
  return { context, page };
}

// ---------------------------------------------------------------------------
// A) Multi-turn call with the command-line fake mic (set below)
// ---------------------------------------------------------------------------
const ctxA = await browser.newContext({
  viewport: { width: 1440, height: 950 },
  permissions: ["microphone"],
});
const pageA = await ctxA.newPage();
pageA.on("pageerror", (e) => report.errors.push(`pageerror(A): ${e.message}`));
pageA.on("console", (m) => {
  if (m.type() === "error") report.errors.push(`console(A): ${m.text().slice(0, 200)}`);
});

async function runMultiTurn(page) {
  const r = report.multiTurn;
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForSelector(".stage.phase-idle", { timeout: 20000 });
  r.noCallUiBeforeStart = (await page.locator(".call-pill").count()) === 0 && (await page.locator(".end-call-btn").count()) === 0;
  r.idleLabel = await page.locator(".orb").getAttribute("aria-label");

  // One tap starts the call.
  await page.locator(".orb").click();
  await page.waitForSelector(".stage.phase-listening", { timeout: 8000 });
  await page.waitForSelector(".call-pill", { timeout: 3000 });
  r.callPillText = (await page.locator(".call-pill").innerText()).trim();
  r.endCallVisible = (await page.locator(".end-call-btn").isVisible()) === true;
  await page.waitForTimeout(1100);
  await page.screenshot({ path: resolve(shots, "call-01-listening.png") });

  // Turn 1: guest line → order placed → Atithi speaks.
  await page.waitForFunction(
    () => document.querySelectorAll(".action-chip").length >= 1 && document.querySelector(".stage")?.classList.contains("phase-speaking"),
    null,
    { timeout: 30000 },
  );
  // Turn 2 happens on its own: the looping fake mic is heard again after the reply.
  await page.waitForFunction(
    () => document.querySelectorAll(".msg-user").length >= 2 && document.querySelectorAll(".action-chip").length >= 2,
    null,
    { timeout: 45000 },
  );
  r.turnsInOneCall = await page.locator(".msg-user").count();
  r.transcripts = (await page.locator(".msg-user .msg-bubble").allInnerTexts()).map((t) => t.trim());
  r.actions = (await page.locator(".action-chip").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
  r.callStillOpen = (await page.locator(".call-pill").count()) === 1 && (await page.locator(".end-call-btn").isVisible()) === true;
  const ordersBeforeEnd = await page.locator(".action-chip").count();
  await page.screenshot({ path: resolve(shots, "call-02-multiturn.png") });

  // End the call mid-reply — everything stops and no further turns happen.
  await page.locator(".end-call-btn").click();
  await page.waitForFunction(() => !document.querySelector(".call-pill") && !document.querySelector(".end-call-btn"), null, { timeout: 5000 });
  r.endedCleanly = {
    callUiGone: true,
    phaseIdle: await page.locator(".stage.phase-idle").count() === 1,
    orbLabel: await page.locator(".orb").getAttribute("aria-label"),
    noErrorBanner: (await page.locator(".error-banner").count()) === 0,
    ordersAtEnd: ordersBeforeEnd,
  };
  await page.waitForTimeout(2600);
  r.noTurnsAfterEnd = {
    ordersUnchanged: (await page.locator(".action-chip").count()) === ordersBeforeEnd,
    lastPhaseIdle: (await page.locator(".stage.phase-idle").count()) === 1,
  };
  await page.screenshot({ path: resolve(shots, "call-03-ended.png") });
}

// ---------------------------------------------------------------------------
// B) Quiet pause / resume / typed message / barge-in with a silent mic
// ---------------------------------------------------------------------------
async function runQuietPause(page) {
  const r = report.quietPause;
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForSelector(".stage.phase-idle", { timeout: 20000 });

  // Start call and stay silent → the mic closes after ~7s, call stays open, no error.
  await page.locator(".orb").click();
  await page.waitForSelector(".stage.phase-listening", { timeout: 8000 });
  await page.waitForSelector(".stage.phase-idle", { timeout: 15000 });
  r.pausedQuietly = {
    callOpen: (await page.locator(".end-call-btn").isVisible()) === true,
    callPillShown: (await page.locator(".call-pill").count()) === 1,
    noErrorBanner: (await page.locator(".error-banner").count()) === 0,
    noMessages: (await page.locator(".msg-user").count()) === 0,
    orbLabel: await page.locator(".orb").getAttribute("aria-label"),
    stageTitle: (await page.locator(".stage-title").innerText()).trim(),
  };
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(shots, "call-04-paused.png") });

  // Tap resumes; a quick second tap (still silent) pauses quietly again.
  await page.locator(".orb").click();
  await page.waitForSelector(".stage.phase-listening", { timeout: 5000 });
  r.resumedFromPaused = true;
  await page.waitForTimeout(600);
  await page.locator(".orb").click();
  await page.waitForSelector(".stage.phase-idle", { timeout: 5000 });
  r.quietManualStop = (await page.locator(".end-call-btn").isVisible()) === true && (await page.locator(".error-banner").count()) === 0;

  // Typed message on the call → Atithi speaks → tap the orb mid-reply → barge-in to listening.
  await page.locator(".ask-bar input").fill("What's the WiFi password?");
  await page.locator(".ask-bar input").press("Enter");
  await page.waitForSelector(".stage.phase-speaking", { timeout: 30000 });
  r.typedReplyOnCall = (await page.locator(".msg-assistant .msg-bubble").last().innerText()).trim();
  await page.waitForTimeout(450);
  await page.locator(".orb").click();
  await page.waitForSelector(".stage.phase-listening", { timeout: 5000 });
  r.bargeInToListening = true;
  r.callStillOpenAfterBargeIn = (await page.locator(".call-pill").count()) === 1;

  // End call while listening → clean stop.
  await page.locator(".end-call-btn").click();
  await page.waitForFunction(() => !document.querySelector(".call-pill") && !document.querySelector(".end-call-btn"), null, { timeout: 5000 });
  r.endedCleanly = {
    phaseIdle: (await page.locator(".stage.phase-idle").count()) === 1,
    noErrorBanner: (await page.locator(".error-banner").count()) === 0,
    userTurns: await page.locator(".msg-user").count(),
    orbLabel: await page.locator(".orb").getAttribute("aria-label"),
  };
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(shots, "call-05-ended.png") });
}

// Two separate browsers are needed because the fake-audio file is a launch flag.
for (const [wav, runner] of [
  [guestWav, runMultiTurn],
  [silentWav, runQuietPause],
]) {
  const b = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${wav}`,
      "--autoplay-policy=no-user-gesture-required",
    ],
  });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 950 }, permissions: ["microphone"] });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => report.errors.push(`pageerror(${wav.includes("silence") ? "B" : "A"}): ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") report.errors.push(`console(${wav.includes("silence") ? "B" : "A"}): ${m.text().slice(0, 200)}`);
  });
  // eslint-disable-next-line no-await-in-loop
  await runner(page);
  // eslint-disable-next-line no-await-in-loop
  await ctx.close();
  // eslint-disable-next-line no-await-in-loop
  await b.close();
}

await ctxA.close();
await browser.close();
console.log(JSON.stringify(report, null, 2));
