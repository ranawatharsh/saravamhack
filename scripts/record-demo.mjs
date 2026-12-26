// Records the ~15s demo video: real UI flow with a fake microphone playing a
// Sarvam-generated guest request, real /api/turn responses, cursor overlay,
// then muxes the two audio tracks + burned-in captions with ffmpeg into
// public/demo.mp4 (H.264 + AAC) and public/demo-poster.jpg.
//
// Usage: node scripts/record-demo.mjs
// Requires: production server running at BASE_URL (default http://localhost:3000)
// and scripts/.tmp/guest-order.wav (run scripts/make-guest-audio.mjs first).

import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = resolve(root, "scripts/.tmp");
const shots = resolve(tmp, "shots");
const rawDir = resolve(tmp, "video-raw");
mkdirSync(shots, { recursive: true });
rmSync(rawDir, { recursive: true, force: true });
mkdirSync(rawDir, { recursive: true });

const BASE = process.env.BASE_URL || "http://localhost:3000";
const guestWav = resolve(tmp, "guest-order.wav");
if (!existsSync(guestWav)) {
  console.error("Missing guest-order.wav — run `node scripts/make-guest-audio.mjs` first.");
  process.exit(1);
}

function ffprobeDuration(file) {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file]).toString().trim();
  return parseFloat(out) || 0;
}

// ---------------------------------------------------------------------------
// 1. Launch Chrome with a fake microphone
// ---------------------------------------------------------------------------
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-audio-capture=${guestWav}%noloop`,
    "--autoplay-policy=no-user-gesture-required",
    "--hide-scrollbars",
  ],
});

const context = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  permissions: ["microphone"],
  recordVideo: { dir: rawDir, size: { width: 1920, height: 1080 } },
});

const page = await context.newPage();

// Cursor overlay (Playwright's video does not capture the OS cursor).
await page.addInitScript(() => {
  const boot = () => {
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML =
      '<svg width="28" height="28" viewBox="0 0 24 24"><path d="M5 3l14 8-6.2 1.6L10.3 19z" fill="#ffffff" stroke="#0B3A30" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    c.style.cssText =
      "position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);filter:drop-shadow(0 3px 6px rgba(0,0,0,.35));";
    document.documentElement.appendChild(c);
    window.__demoPos = { x: window.innerWidth * 0.55, y: window.innerHeight * 0.72 };
    window.__demoMove = (x, y, ms = 380) =>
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

let replyAudio = null;
page.on("response", async (res) => {
  try {
    if (res.url().includes("/api/turn") && res.request().method() === "POST") {
      const json = await res.json();
      if (json?.audio) {
        replyAudio = {
          base64: json.audio.split(",")[1],
          reply: json.reply,
          transcript: json.transcript,
          meta: json.meta,
        };
      }
    }
  } catch {
    /* ignore */
  }
});

async function clickAt(locator, moveMs = 420, settleMs = 130) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("Element has no bounding box");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.evaluate(({ x, y, moveMs }) => window.__demoMove(x, y, moveMs), { x, y, moveMs });
  await page.waitForTimeout(settleMs);
  await page.evaluate(({ x, y }) => window.__demoClick(x, y), { x, y });
  return { x, y };
}

const marks = {};

let flowError = null;
try {
  // -------------------------------------------------------------------------
  // 2. Guest view — tap the orb, speak, get the reply
  // -------------------------------------------------------------------------
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForSelector(".stage.phase-idle", { timeout: 20000 });
  await page.waitForTimeout(700); // let the viewer take in the page

  // Move the cursor into view near the orb (telegraphs the click)
  const orbBox = await page.locator(".orb").boundingBox();
  if (!orbBox) throw new Error("Orb not found");
  await page.evaluate(
    ({ x, y }) => window.__demoMove(x, y, 420),
    { x: orbBox.x + orbBox.width / 2, y: orbBox.y + orbBox.height / 2 },
  );
  await page.waitForTimeout(180);

  await clickAt(page.locator(".orb"), 40, 30);
  await page.waitForSelector(".stage.phase-listening", { timeout: 8000 });
  marks.tListening = Date.now();

  // Listening… capture a frame mid-listen for the README
  await page.waitForTimeout(1500);
  await page.screenshot({ path: resolve(shots, "demo-listening.png") });

  // Auto-stop after silence → thinking → speaking
  await page.waitForSelector(".stage.phase-speaking", { timeout: 40000 });
  marks.tSpeaking = Date.now();

  // Give React a beat to paint the reply, then screenshot this hero frame.
  await page.waitForTimeout(650);
  await page.screenshot({ path: resolve(shots, "demo-reply.png") });

  // Make sure the order card in the conversation is on screen for the viewer,
  // scrolling only as much as needed so the voice stage stays visible.
  const overflow = await page.evaluate(() => {
    const el = document.querySelector(".action-chip");
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.round(r.bottom - (window.innerHeight - 125)));
  });
  if (overflow > 0) {
    await page.evaluate((dy) => window.scrollBy({ top: dy, behavior: "smooth" }), overflow);
    await page.waitForTimeout(560);
  }

  // Let the viewer read the reply and see the order chip, then switch to the
  // front desk while Atithi is still finishing the sentence (audio continues).
  await page.waitForTimeout(1400);

  // -------------------------------------------------------------------------
  // 3. Front desk — the order has already landed in the live queue
  // -------------------------------------------------------------------------
  await page.getByRole("tab", { name: /Front Desk/i }).click();
  await page.waitForSelector(".staff-view", { timeout: 10000 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(360);
  marks.tStaff = Date.now();

  // Move cursor over the new order and mark it "Preparing".
  const preparingBtn = page.locator(".queue-list .queue-item").first().getByRole("button", { name: "Preparing", exact: true });
  await clickAt(preparingBtn, 460, 140);
  await page.waitForTimeout(980);

  await page.screenshot({ path: resolve(shots, "demo-staff.png") });
} catch (err) {
  flowError = err;
  console.error("FLOW ERROR:", err instanceof Error ? err.message : err);
} finally {
  const tEnd = Date.now();
  const video = page.video();
  await context.close();
  let rawVideoPath = resolve(tmp, "_raw-demo.webm");
  let saved = false;
  if (video) {
    try {
      const produced = await video.path();
      if (produced && existsSync(produced)) {
        copyFileSync(produced, rawVideoPath);
        saved = true;
      }
    } catch {
      saved = false;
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
  if (!saved) {
    console.error("No video file was produced — aborting.");
    process.exit(1);
  }

  // -------------------------------------------------------------------------
  // 4. Mux video + voice tracks + captions with ffmpeg
  // -------------------------------------------------------------------------
  if (!replyAudio) {
    console.error("No reply audio captured — aborting mux.");
    console.error("Page errors:", JSON.stringify(errors));
    // Save a debug screenshot if the page is somehow still around is not possible here;
    // the raw video is available at: " + rawVideoPath
    console.error("Raw video:", rawVideoPath);
    process.exit(1);
  }

  writeFileSync(resolve(tmp, "reply.mp3"), Buffer.from(replyAudio.base64, "base64"));
  const videoDur = ffprobeDuration(rawVideoPath);
  const guestDur = ffprobeDuration(guestWav);
  const replyDur = ffprobeDuration(resolve(tmp, "reply.mp3"));

  // Anchor timeline to the END of the recording: the video ends when the
  // context closes, so position = videoDur - (tEnd - t).
  const at = (ms) => Math.max(0, videoDur - (tEnd - ms) / 1000);

  const tListen = at(marks.tListening);
  const tSpeaking = at(marks.tSpeaking);
  const tStaff = at(marks.tStaff || tEnd);

  // Fake-mic audio starts playing when the mic stream opens (≈ when the UI
  // shows "Listening…"). The WAV already contains 0.45s of lead-in silence.
  const guestStart = Math.max(0, tListen - 0.12) + 0.45; // speech onset
  const guestEnd = guestStart + Math.max(0.5, guestDur - 0.45 - 2.0);
  const tThinking = guestEnd + 0.85; // silence detector stops 0.85s after the last word (approx)
  const replyStart = tSpeaking + 0.06;
  // If the spoken reply would outlast the video, gently speed it up (max 1.3x)
  // so the full sentence always fits inside the clip.
  const availableForReply = Math.max(2.5, videoDur - 0.3 - replyStart);
  const tempo = replyDur > availableForReply ? Math.min(1.35, replyDur / availableForReply) : 1.0;
  const replyPlayDur = replyDur / tempo;
  const replyEnd = Math.min(videoDur - 0.05, replyStart + replyPlayDur);

  const esc = (s) => s.replace(/[{}]/g, "").replace(/\r?\n/g, " ").trim();
  const ts = (sec) => {
    const v = Math.max(0, sec);
    const h = Math.floor(v / 3600);
    const m = Math.floor((v % 3600) / 60);
    const s = v % 60;
    return `${h}:${String(m).padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}`;
  };
  const ass = `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Segoe UI,31,&H00F8FDFF,&H000000FF,&H40140E08,&H00000000,0,0,0,0,100,100,0,0,3,15,0,2,70,70,46,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,${ts(guestStart)},${ts(Math.max(guestStart + 0.4, tThinking + 0.5))},Cap,,0,0,0,,{\\c&H5FB7E7&\\b1}GUEST{\\r}   ${esc(replyAudio.transcript)}
Dialogue: 0,${ts(replyStart)},${ts(Math.max(replyStart + 0.6, replyEnd + 0.15))},Cap,,0,0,0,,{\\c&H8FD9B5&\\b1}ATITHI{\\r}   ${esc(replyAudio.reply)}
`;
  writeFileSync(resolve(tmp, "demo-subs.ass"), ass, "utf8");

  const guestDelayMs = Math.round(Math.max(0, tListen - 0.12) * 1000);
  const replyDelayMs = Math.round(replyStart * 1000);
  const outDir = resolve(root, "public");
  mkdirSync(outDir, { recursive: true });

  const filter = [
    `[1:a]aresample=48000,adelay=${guestDelayMs}:all=1[g]`,
    `[2:a]aresample=48000,atempo=${tempo.toFixed(3)},adelay=${replyDelayMs}:all=1,afade=t=out:st=${Math.max(0, replyEnd - 0.15).toFixed(2)}:d=0.15[r]`,
    `[g][r]amix=inputs=2:normalize=0:duration=longest[mix]`,
    `[mix]apad[aout]`,
    `[0:v]subtitles=demo-subs.ass[vout]`,
  ].join(";");

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      "_raw-demo.webm",
      "-i",
      "guest-order.wav",
      "-i",
      "reply.mp3",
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
      "slow",
      "-crf",
      "20",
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
      resolve(outDir, "demo.mp4"),
    ],
    { cwd: tmp, stdio: "inherit" },
  );

  // Poster frame from the reply moment.
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-ss",
      Math.max(0, replyStart + 1.2).toFixed(2),
      "-i",
      resolve(outDir, "demo.mp4"),
      "-frames:v",
      "1",
      "-q:v",
      "3",
      resolve(outDir, "demo-poster.jpg"),
    ],
    { cwd: tmp, stdio: "ignore" },
  );

  const summary = {
    videoDur: Number(videoDur.toFixed(2)),
    guestStart: Number(guestStart.toFixed(2)),
    guestEnd: Number(guestEnd.toFixed(2)),
    replyStart: Number(replyStart.toFixed(2)),
    replyDur: Number(replyDur.toFixed(2)),
    replyTempo: Number(tempo.toFixed(3)),
    replyEnd: Number(replyEnd.toFixed(2)),
    tStaff: Number(tStaff.toFixed(2)),
    transcript: replyAudio.transcript,
    reply: replyAudio.reply,
    meta: replyAudio.meta,
    errors,
    mp4Bytes: readFileSync(resolve(outDir, "demo.mp4")).length,
  };
  console.log(JSON.stringify(summary, null, 2));
}
