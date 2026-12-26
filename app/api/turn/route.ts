// POST /api/turn — the single endpoint behind the concierge.
// Accepts multipart/form-data with either an `audio` recording or `text`,
// plus `history` (JSON) and `state` (JSON snapshot).
// Pipeline: Saaras v4 (STT) → Sarvam-105B (tools) → Bulbul v4 Flash (TTS).

import { NextResponse } from "next/server";
import { runAgentTurn } from "@/lib/agent";
import { detectLanguageFromText, normalizeSpeechLang } from "@/lib/language";
import { SarvamError, speechToText, textToSpeech } from "@/lib/sarvam";
import { normalizeState } from "@/lib/state";
import type { ChatTurn, TurnResponse } from "@/lib/types";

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

function parseState(raw: unknown): unknown {
  if (typeof raw !== "string") return raw ?? null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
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
  if (err.status === 403 || err.status === 401) return "Sarvam rejected the API key. Check SARVAM_API_KEY in .env and restart the server.";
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
    let stateRaw: unknown = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("audio");
      if (file && typeof file === "object" && "arrayBuffer" in file) {
        audio = file as Blob;
        audioName = extensionFor(audio, String(form.get("filename") || ""));
      }
      text = String(form.get("text") || "").trim();
      history = parseHistory(form.get("history"));
      stateRaw = parseState(form.get("state"));
    } else {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      text = typeof body.text === "string" ? body.text.trim() : "";
      history = parseHistory(body.history);
      stateRaw = body.state ?? null;
    }

    if (audio && audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { ok: false, error: "That recording is too long. Keep it under 30 seconds.", stage: "input" },
        { status: 413 },
      );
    }

    const state = normalizeState(stateRaw);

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
      return NextResponse.json(
        { ok: false, error: "Say or type a request first — for example, ask for a masala chai.", stage: "input" },
        { status: 400 },
      );
    }

    const llmStart = Date.now();
    const result = await runAgentTurn({ history, userText: text.slice(0, 1200), langCode, state });
    const llmMs = Date.now() - llmStart;

    // Speak the reply. TTS language follows the script of the reply itself, so a
    // Hindi reply gets a Hindi voice and a Roman Hinglish reply gets the Hindi-
    // English persona voice.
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

    const payload: TurnResponse = {
      ok: true,
      transcript: text,
      languageCode: langCode,
      reply: result.reply,
      audio: audioDataUrl,
      ttsError,
      state: result.state,
      actions: result.actions,
      meta: {
        sttMs,
        llmMs,
        ttsMs,
        totalMs: Date.now() - startedAt,
        tools: result.toolsUsed,
        model: result.model,
      },
    };
    return NextResponse.json(payload);
  } catch (err) {
    if (err instanceof SarvamError) {
      console.error(
        `[turn] Sarvam error stage=${err.stage} status=${err.status} requestId=${err.requestId ?? "-"}: ${err.detail ?? err.message}`,
      );
      const status =
        err.status === 429 || err.status === 402
          ? err.status
          : err.stage === "config"
            ? 500
            : err.status === 422 || err.status === 400
              ? 422
              : 502;
      return NextResponse.json(
        {
          ok: false,
          error: friendlyError(err),
          stage: err.stage,
          requestId: err.requestId,
        },
        { status },
      );
    }
    console.error("[turn] unexpected error:", err);
    return NextResponse.json(
      { ok: false, error: "Something went wrong on the server. Please try again.", stage: "server" },
      { status: 500 },
    );
  }
}
