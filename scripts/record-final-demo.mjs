// Records the ~2-minute final demo on the LIVE production app with a fake
// microphone, then mixes voiceover (Bulbul narration) + guest audio + Atithi's
// real reply + burned-in captions into public/demo-full.mp4 + poster.
//
// Prereqs: `node scripts/make-final-narration.mjs` (scripts/.tmp/narr/*.mp3 + manifest.json)
//          scripts/.tmp/guest-order.wav (npm run demo:audio)
// Usage:   node scripts/record-final-demo.mjs

import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = resolve(root, "scripts/.tmp");
const narrDir = resolve(tmp, "narr");
const shots = resolve(tmp, "shots");
mkdirSync(shots, { recursive: true });
const BASE = process.env.BASE_URL || "https://atithi-voice-concierge.vercel.app";
const guestWav = resolve(tmp, "guest-order.wav");
const manifestPath = resolve(narrDir, "manifest.json");
if (!existsSync(manifestPath) || !existsSync(guestWav)) {
  console.error("Missing narration manifest or guest-order.wav. Run make-final-narration + demo:audio first.");
  process.exit(1);
}
const NARR = JSON.parse(readFileSync(manifestPath, "utf8"));
const N = Object.fromEntries(NARR.map((s) => [s.id, s]));
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));

function probe(file) {
  return parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file]).toString());
}

// --- launch browser with fake mic ------------------------------------------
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
const videoDir = resolve(tmp, "video-final");
rmSync(videoDir, { recursive: true, force: true });
mkdirSync(videoDir, { recursive: true });
const context = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  permissions: ["microphone"],
  recordVideo: { dir: videoDir, size: { width: 1920, height: 1080 } },
});
const page = await context.newPage();

// Cursor overlay (Playwright's video does not capture the OS cursor).
await page.addInitScript(() => {
  const boot = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML =
      '<svg width="28" height="28" viewBox="0 0 24 24"><path d="M5 3l14 8-6.2 1.6L10.3 19z" fill="#ffffff" stroke="#0B3A30" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    c.style.cssText =
      "position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);filter:drop-shadow(0 3px 6px rgba(0,0,0,.35));";
    document.documentElement.appendChild(c);
    window.__demoPos = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.62 };
    window.__demoMove = (x, y, ms = 420) =>
      new Promise((res) => {
        const start = performance.now();
        const from = window.__demoPos;
        const step = (now) => {
          const t = Math.min(1, (now - start) / ms);
          const e = 1 - Math.pow(1 - t, 3);
          const nx = from.x + (x - from.x) * e;
          const ny = from.y + (y - from.y) * e;
          window.__demoPos = { x: nx, y: ny };
          c.style.transform = `translate(${nx - 4}px, ${ny - 2}px)`;
          if (t < 1) requestAnimationFrame(step);
          else res();
        };
        requestAnimationFrame(step);
      });
    window.__demoClick = (x, y) => {
      const ring = document.createElement("div");
      ring.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;border:2.5px solid rgba(201,138,43,.95);z-index:2147483646;pointer-events:none;`;
      document.documentElement.appendChild(ring);
      const anim = ring.animate(
        [
          { transform: "scale(1)", opacity: 0.95 },
          { transform: "scale(4.4)", opacity: 0 },
        ],
        { duration: 520, easing: "ease-out" },
      );
      anim.onfinish = () => ring.remove();
      const raw = document.elementFromPoint(x, y);
      const el = raw && raw.closest ? raw.closest('button, a, [role="tab"], [role="button"], input') || raw : raw;
      if (!el) return;
      if (typeof el.click === "function") el.click();
      else el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
    };
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
});

const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console: ${m.text().slice(0, 200)}`);
});
let reply = null;
page.on("response", async (res) => {
  try {
    if (res.url().includes("/api/public/turn") && res.request().method() === "POST") {
      const json = await res.json();
      if (json?.audio) reply = { reply: json.reply, transcript: json.transcript, audioBase64: json.audio.split(",")[1] };
    }
  } catch {
    /* ignore */
  }
});

const marks = {};
function cue(id) {
  marks[id] = Date.now();
}

async function moveTo(locator, ms = 460) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("Element has no bounding box");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.evaluate(({ x, y, ms }) => window.__demoMove(x, y, ms), { x, y, ms });
  return { x, y };
}

async function clickAt(locator, moveMs = 460, settle = 130) {
  const { x, y } = await moveTo(locator, moveMs);
  await page.waitForTimeout(settle);
  await page.evaluate(({ x, y }) => window.__demoClick(x, y), { x, y });
}

async function scrollToSelector(selector, block = "center") {
  await page.evaluate(
    ({ selector, block }) => {
      const el = document.querySelector(selector);
      if (el) el.scrollIntoView({ behavior: "smooth", block });
    },
    { selector, block },
  );
}

let flowError = null;
let rawVideoPath = resolve(tmp, "_final_raw.webm");
let tEnd = 0;

try {
  // =========================================================================
  // Scene 1 — landing: problem (N1) → product (N2)
  // =========================================================================
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForSelector(".landing-hero", { timeout: 30000 });
  await page.waitForTimeout(900);

  cue("N1");
  await page.waitForTimeout(900);
  await scrollToSelector(".problem-grid", "center");
  await sleep(N.N1.duration * 1000 + 350 - 900);
  await scrollToSelector("#product", "start");
  await page.waitForTimeout(750);

  cue("N2");
  await sleep(N.N2.duration * 1000 * 0.42);
  await scrollToSelector("#how", "start");
  await sleep(N.N2.duration * 1000 * 0.58 + 350);

  // =========================================================================
  // Scene 2 — guest portal: one tap → call → order
  // =========================================================================
  await clickAt(page.locator(".landing-nav-cta a.btn-primary"), 460, 140);
  await page.waitForSelector(".stage", { timeout: 25000 });
  await page.waitForSelector(".onboard-strip", { timeout: 8000 });
  await page.waitForTimeout(950);

  cue("N3");
  await moveTo(page.locator(".orb"), 600);
  await sleep(N.N3.duration * 1000 + 200 - 600);
  await clickAt(page.locator(".orb"), 60, 60);

  await page.waitForSelector(".stage.phase-listening", { timeout: 8000 });
  marks.tListen = Date.now();
  await page.waitForTimeout(600);
  await page.screenshot({ path: resolve(shots, "final-listening.png") });

  await page.waitForSelector(".stage.phase-speaking", { timeout: 30000 });
  marks.tSpeak = Date.now();
  await page.waitForTimeout(750);
  await page.screenshot({ path: resolve(shots, "final-speaking.png") });

  const overflow = await page.evaluate(() => {
    const el = document.querySelector(".action-chip");
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.round(r.bottom - (window.innerHeight - 135)));
  });
  if (overflow > 0) {
    await page.evaluate((dy) => window.scrollBy({ top: dy, behavior: "smooth" }), overflow);
    await page.waitForTimeout(650);
  }
  if (reply) await moveTo(page.locator(".action-chip").last(), 420).catch(() => {});
  await page.waitForSelector(".stage.phase-listening", { timeout: 25000 }); // reply finished, mic reopened
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(shots, "final-order-note.png") });

  // End the call
  await clickAt(page.locator(".end-call-btn"), 380, 120);
  await page.waitForFunction(() => !document.querySelector(".end-call-btn") && !document.querySelector(".call-pill"), null, { timeout: 6000 });
  await page.waitForTimeout(450);

  cue("N4");
  await page.waitForTimeout(Math.round(N.N4.duration * 1000) + 350);

  // =========================================================================
  // Scene 3 — login → demo front desk → live queue (N5)
  // =========================================================================
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.waitForSelector(".auth-card", { timeout: 20000 });
  await page.waitForTimeout(800);
  await clickAt(page.getByRole("button", { name: /Enter the demo front desk/i }), 520, 150);
  await page.waitForURL("**/desk", { timeout: 25000 });
  await page.waitForSelector(".queue-list .queue-item", { timeout: 20000 });
  await page.waitForTimeout(1000);

  cue("N5");
  await page.waitForTimeout(2200);
  const firstItem = page.locator(".queue-list .queue-item").first();
  await clickAt(firstItem.getByRole("button", { name: "Preparing", exact: true }), 520, 150);
  await page.waitForTimeout(1300);
  await page.screenshot({ path: resolve(shots, "final-desk-preparing.png") });
  await clickAt(firstItem.getByRole("button", { name: "On the way", exact: true }), 420, 120);
  await page.waitForTimeout(1000);
  await clickAt(firstItem.getByRole("button", { name: "Delivered", exact: true }), 420, 120);
  await page.waitForTimeout(700);
  await sleep(N.N5.duration * 1000 + 250 - (Date.now() - marks.N5));

  // =========================================================================
  // Scene 4 — admin: rooms & QR (N6)
  // =========================================================================
  await page.goto(`${BASE}/admin/rooms`, { waitUntil: "networkidle" });
  await page.waitForSelector(".rooms-grid .room-card", { timeout: 20000 });
  await page.waitForTimeout(1100);
  cue("N6");
  await page.waitForTimeout(600);
  await moveTo(page.locator(".room-qr").first(), 520).catch(() => {});
  await sleep(N.N6.duration * 1000 + 350 - 600 - 520);

  // =========================================================================
  // Scene 5 — admin: menu (N7a) → hotel facts (N7b)
  // =========================================================================
  await page.goto(`${BASE}/admin/menu`, { waitUntil: "networkidle" });
  await page.waitForSelector(".menu-row", { timeout: 20000 });
  await page.waitForTimeout(750);
  cue("N7a");
  await sleep(N.N7a.duration * 1000 + 300);

  await page.goto(`${BASE}/admin/info`, { waitUntil: "networkidle" });
  await page.waitForSelector("textarea", { timeout: 20000 });
  await page.waitForTimeout(650);
  cue("N7b");
  await page.waitForTimeout(500);
  await scrollToSelector("textarea", "center");
  await sleep(N.N7b.duration * 1000 + 350 - 500 - 550);

  // =========================================================================
  // Scene 6 — admin: integrations / PMS API (N8)
  // =========================================================================
  await page.goto(`${BASE}/admin/integrations`, { waitUntil: "networkidle" });
  await page.waitForSelector(".endpoint-card", { timeout: 20000 });
  await page.waitForTimeout(800);
  cue("N8");
  await page.waitForTimeout(700);
  await scrollToSelector(".endpoint-grid", "start");
  await sleep(N.N8.duration * 1000 + 350 - 700 - 550);

  // =========================================================================
  // Scene 7 — back to landing CTA for the closing (N9)
  // =========================================================================
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForSelector(".landing-hero", { timeout: 25000 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(900);
  cue("N9");
  await sleep(N.N9.duration * 1000 * 0.42);
  await scrollToSelector(".landing-cta", "center");
  await sleep(N.N9.duration * 1000 * 0.58 + 950);
} catch (err) {
  flowError = err;
  console.error("FLOW ERROR:", err instanceof Error ? err.message : err);
} finally {
  tEnd = Date.now();
  const video = page.video();
  await context.close();
  let saved = false;
  if (video) {
    try {
      const p = await video.path();
      if (p && existsSync(p)) {
        copyFileSync(p, rawVideoPath);
        saved = true;
      }
    } catch {
      /* ignore */
    }
    if (!saved) {
      try {
        await video.saveAs(rawVideoPath);
        saved = existsSync(rawVideoPath);
      } catch (e) {
        console.error("video save failed:", e instanceof Error ? e.message : e);
      }
    }
  }
  await browser.close();
  if (!saved || !reply) {
    console.error("Missing video or reply audio — aborting.", { saved, reply: Boolean(reply), errors });
    process.exit(1);
  }

  // =========================================================================
  // Mix: narration + guest wav + live reply + captions → public/demo-full.mp4
  // =========================================================================
  writeFileSync(resolve(tmp, "final-reply.mp3"), Buffer.from(reply.audioBase64, "base64"));
  const videoDur = probe(rawVideoPath);
  const at = (ms) => Math.max(0, videoDur - (tEnd - ms) / 1000);

  const guestDur = probe(guestWav);
  const replyDur = probe(resolve(tmp, "final-reply.mp3"));
  const tListen = at(marks.tListen);
  const tSpeak = at(marks.tSpeak);
  const guestStart = Math.max(0, tListen - 0.12);
  const guestSpeechStart = guestStart + 0.45;
  const guestSpeechEnd = guestSpeechStart + Math.max(0.5, guestDur - 0.45 - 2.0);
  const replyStart = tSpeak + 0.06;
  const replyEnd = Math.min(videoDur - 0.1, replyStart + replyDur);

  const esc = (s) => s.replace(/[{}]/g, "").replace(/\r?\n/g, " ").trim();
  const ts = (sec) => {
    const v = Math.max(0, sec);
    const h = Math.floor(v / 3600);
    const m = Math.floor((v % 3600) / 60);
    const s = v % 60;
    return `${h}:${String(m).padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}`;
  };

  const dialogues = [];
  for (const seg of NARR) {
    if (marks[seg.id] === undefined) continue;
    const start = at(marks[seg.id]);
    const end = Math.min(videoDur - 0.05, start + seg.duration + 0.12);
    dialogues.push(`Dialogue: 0,${ts(start)},${ts(end)},Cap,,0,0,0,,${esc(seg.text)}`);
  }
  dialogues.push(
    `Dialogue: 0,${ts(guestSpeechStart)},${ts(Math.max(guestSpeechStart + 0.5, guestSpeechEnd + 0.2))},Cap,,0,0,0,,{\\c&H5FB7E7&\\b1}GUEST{\\r}   ${esc(reply.transcript)}`,
  );
  dialogues.push(
    `Dialogue: 0,${ts(replyStart)},${ts(Math.max(replyStart + 0.6, replyEnd + 0.12))},Cap,,0,0,0,,{\\c&H8FD9B5&\\b1}ATITHI{\\r}   ${esc(reply.reply)}`,
  );
  const ass = `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Segoe UI,30,&H00F8FDFF,&H000000FF,&H40140E08,&H00000000,0,0,0,0,100,100,0,0,3,15,0,2,80,80,44,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${dialogues.join("\n")}
`;
  writeFileSync(resolve(tmp, "final-subs.ass"), ass, "utf8");

  // Audio graph: 1..N narration, then guest wav, then reply mp3
  const inputs = ["-i", "_final_raw.webm"];
  const filterParts = [];
  let idx = 1;
  for (const seg of NARR) {
    inputs.push("-i", `narr/${seg.id}.mp3`);
    const delay = marks[seg.id] !== undefined ? Math.round(at(marks[seg.id]) * 1000) : 9_999_999;
    filterParts.push(`[${idx}:a]aresample=48000,adelay=${delay}:all=1[n${idx}]`);
    idx++;
  }
  inputs.push("-i", "guest-order.wav");
  filterParts.push(`[${idx}:a]aresample=48000,adelay=${Math.round(guestStart * 1000)}:all=1,volume=1.15[g]`);
  idx++;
  inputs.push("-i", "final-reply.mp3");
  filterParts.push(
    `[${idx}:a]aresample=48000,adelay=${Math.round(replyStart * 1000)}:all=1,afade=t=out:st=${Math.max(0, replyEnd - 0.15).toFixed(2)}:d=0.15[r]`,
  );
  const mixLabels = [...NARR.map((_, i) => `[n${i + 1}]`), "[g]", "[r]"].join("");
  filterParts.push(`${mixLabels}amix=inputs=${NARR.length + 2}:normalize=0:duration=longest[mix]`);
  filterParts.push(`[mix]alimiter=limit=0.95,apad[aout]`);
  filterParts.push(`[0:v]subtitles=final-subs.ass[vout]`);
  const filter = filterParts.join(";");

  const outPath = resolve(root, "public", "demo-full.mp4");
  execFileSync(
    "ffmpeg",
    [
      "-y",
      ...inputs,
      "-filter_complex",
      filter,
      "-map",
      "[vout]",
      "-map",
      "[aout]",
      "-t",
      videoDur.toFixed(2),
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "21",
      "-pix_fmt",
      "yuv420p",
      "-r",
      "25",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      outPath,
    ],
    { cwd: tmp, stdio: ["ignore", "ignore", "pipe"] },
  );

  // Poster from the live voice reply moment
  execFileSync(
    "ffmpeg",
    ["-y", "-ss", Math.max(0, replyStart + 0.9).toFixed(2), "-i", outPath, "-frames:v", "1", "-q:v", "3", resolve(root, "public", "demo-full-poster.jpg")],
    { stdio: "ignore" },
  );

  const summary = {
    flowError: flowError ? String(flowError) : null,
    videoDur: Number(videoDur.toFixed(2)),
    guestStart: Number(guestStart.toFixed(2)),
    replyStart: Number(replyStart.toFixed(2)),
    replyDur: Number(replyDur.toFixed(2)),
    transcript: reply.transcript,
    reply: reply.reply,
    narrationSegments: NARR.map((s) => ({ id: s.id, dur: s.duration, at: marks[s.id] !== undefined ? Number(at(marks[s.id]).toFixed(2)) : null })),
    mp4Bytes: readFileSync(outPath).length,
    errors,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (flowError) process.exitCode = 1;
}
