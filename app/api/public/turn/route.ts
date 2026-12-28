// POST /api/public/turn — the guest concierge turn for a specific hotel room.
// Pipeline: Saaras v4 (STT) → Sarvam-105B agent with DB-backed tools → Bulbul v4 Flash (TTS).
// The server is the source of truth: state lives in Postgres, never in the browser.

import { NextResponse } from "next/server";
import { runAgentTurn } from "@/lib/agent";
import { detectLanguageFromText, normalizeSpeechLang } from "@/lib/language";
import { buildPublicRoomPayload, listMenu, resolveGuestRoom, toMenuItems } from "@/lib/repo";
import { SarvamError, speechToText, textToSpeech } from "@/lib/sarvam";
import type { ChatTurn } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_AUDIO_BYTES = 12 * 1024 * 1024;

function parseHistory(raw: unknown): ChatTurn[] {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  const turns: ChatTurn[] = [];
  for (const item of value.slice(-12)) {
    if (typeof item !== "object" || item === null) continue;
    const m = item as Record<string, unknown>;
    if ((m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim()) {
      turns.push({ role: m.role, content: m.content.slice(0, 2000) });
    }
  }
  return turns.slice(-10);
}

function extensionFor(blob: Blob, given: string): string {
  const type = (blob.type || "").toLowerCase();
  let ext = "webm";
  if (type.includes("mp4") || type.includes("m4a") || type.includes("aac")) ext = "m4a";
  else if (type.includes("ogg")) ext = "ogg";
  else if (type.includes("wav")) ext = "wav";
  else if (type.includes("mpeg") || type.includes("mp3")) ext = "mp3";
  else if (type.includes("webm")) ext = "webm";

  const safeGiven = given.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 48);
  if (safeGiven && /\.[a-z0-9]{2,4}$/i.test(safeGiven)) return safeGiven;
  return `clip.${ext}`;
}

function friendlyError(err: SarvamError): string {
  if (err.status === 402) return "The Sarvam account has run out of credits (402). Top up the balance and try again.";
  if (err.status === 403 || err.status === 401) return "Sarvam rejected the API key. Check SARVAM_API_KEY in the environment and redeploy.";
  if (err.status === 429) return "Sarvam rate limit reached. Please wait a few seconds and try again.";
  if (err.stage === "config") return err.message;
  return err.message || "Sarvam request failed. Please try again.";
}

export async function POST(req: Request) {
  const startedAt = Date.now();

  try {
    const contentType = req.headers.get("content-type") || "";
    let audio: Blob | null = null;
    let audioName = "clip.webm";
    let text = "";
    let history: ChatTurn[] = [];
    let slug = "";
    let roomNumber = "";
    let key = "";

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("audio");
      if (file && typeof file === "object" && "arrayBuffer" in file) {
        audio = file as Blob;
        audioName = extensionFor(audio, String(form.get("filename") || ""));
      }
      text = String(form.get("text") || "").trim();
      history = parseHistory(form.get("history"));
      slug = String(form.get("slug") || "").trim();
      roomNumber = String(form.get("room") || "").trim();
      key = String(form.get("key") || "").trim();
    } else {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      text = typeof body.text === "string" ? body.text.trim() : "";
      history = parseHistory(body.history);
      slug = typeof body.slug === "string" ? body.slug.trim() : "";
      roomNumber = typeof body.room === "string" ? body.room.trim() : "";
      key = typeof body.key === "string" ? body.key.trim() : "";
    }

    if (audio && audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ ok: false, error: "That recording is too long. Keep it under 30 seconds.", stage: "input" }, { status: 413 });
    }
    if (!slug || !roomNumber) {
      return NextResponse.json({ ok: false, error: "Missing room link details. Please scan the room QR code again.", stage: "link" }, { status: 400 });
    }

    const resolved = await resolveGuestRoom(slug, roomNumber, key);
    if (resolved.status === "invalid") {
      return NextResponse.json(
        { ok: false, error: "This room link is invalid. Please scan the QR code in your room or ask the front desk for help.", stage: "link" },
        { status: 403 },
      );
    }
    if (resolved.status === "vacant") {
      return NextResponse.json(
        { ok: false, error: "This room isn't checked in yet. Please contact the front desk to check in first.", stage: "room" },
        { status: 409 },
      );
    }
    const { property, room } = resolved;

    let langCode = "";
    let sttMs = 0;
    if (audio && audio.size > 0) {
      const t0 = Date.now();
      const stt = await speechToText(audio, audioName);
      sttMs = Date.now() - t0;
      text = stt.transcript;
      langCode = normalizeSpeechLang(stt.languageCode);
    } else if (text) {
      langCode = normalizeSpeechLang(detectLanguageFromText(text));
    }

    if (!text) {
      return NextResponse.json({ ok: false, error: "Say or type a request first — for example, ask for a masala chai.", stage: "input" }, { status: 400 });
    }

    const menuRecords = await listMenu(property.id, { availableOnly: true });
    const menu = toMenuItems(menuRecords);

    const llmStart = Date.now();
    const result = await runAgentTurn({ property, room, menu, history, userText: text.slice(0, 1200), langCode });
    const llmMs = Date.now() - llmStart;

    let audioDataUrl: string | null = null;
    let ttsError: string | undefined;
    let ttsMs = 0;
    const ttsStart = Date.now();
    try {
      const replyLang = detectLanguageFromText(result.reply);
      const tts = await textToSpeech({ text: result.reply, languageCode: replyLang || langCode });
      audioDataUrl = `data:${tts.mime};base64,${tts.audioBase64}`;
      ttsMs = Date.now() - ttsStart;
    } catch (err) {
      ttsError = err instanceof Error ? err.message : "Text to speech failed";
      console.error("[turn] TTS failed:", ttsError);
    }

    // Re-read the room + build the fresh snapshot (checkout may have changed status).
    const fresh = await resolveGuestRoom(slug, roomNumber, key);
    const freshRoom = fresh.status === "invalid" ? room : fresh.room;
    const payload = await buildPublicRoomPayload(property, freshRoom);

    return NextResponse.json({
      ok: true,
      transcript: text,
      languageCode: langCode,
      reply: result.reply,
      audio: audioDataUrl,
      ttsError,
      state: payload.state,
      roomStatus: payload.roomStatus,
      stay: payload.stay,
      actions: result.actions,
      meta: {
        sttMs,
        llmMs,
        ttsMs,
        totalMs: Date.now() - startedAt,
        tools: result.toolsUsed,
        model: result.model,
      },
    });
  } catch (err) {
    if (err instanceof SarvamError) {
      console.error(`[turn] Sarvam error stage=${err.stage} status=${err.status} requestId=${err.requestId ?? "-"}: ${err.detail ?? err.message}`);
      const status = err.status === 429 || err.status === 402 ? err.status : err.stage === "config" ? 500 : err.status === 422 || err.status === 400 ? 422 : 502;
      return NextResponse.json({ ok: false, error: friendlyError(err), stage: err.stage, requestId: err.requestId }, { status });
    }
    console.error("[turn] unexpected error:", err);
    return NextResponse.json({ ok: false, error: "Something went wrong on the server. Please try again.", stage: "server" }, { status: 500 });
  }
}
