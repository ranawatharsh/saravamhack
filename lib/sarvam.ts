// Server-only clients for the Sarvam AI APIs used by Atithi:
//   • Saaras v4      — speech to text        POST /speech-to-text
//   • Sarvam-105B    — chat + tool calling   POST /v2/chat/completions
//   • Bulbul v4 Flash— text to speech        POST /text-to-speech
//   • Mayura         — English translation   POST /translate
// All calls authenticate with the `api-subscription-key` header. The key is read
// from the SARVAM_API_KEY environment variable and never leaves the server.

import { detectLanguageFromText, normalizeSpeechLang } from "./language";

const SARVAM_BASE = "https://api.sarvam.ai";

export const SARVAM_MODELS = {
  stt: "saaras:v4",
  chat: "sarvam-105b",
  chatConversational: "sarvam-105b-conversations",
  tts: "bulbul:v4-flash",
  translate: "mayura:v1",
} as const;

export class SarvamError extends Error {
  status: number;
  stage: string;
  requestId?: string;
  detail?: string;

  constructor(message: string, status: number, stage: string, requestId?: string, detail?: string) {
    super(message);
    this.name = "SarvamError";
    this.status = status;
    this.stage = stage;
    this.requestId = requestId;
    this.detail = detail;
  }
}

function getKey(): string {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key || key === "sk_your_key_here") {
    throw new SarvamError(
      "SARVAM_API_KEY is not configured on the server. Add it to .env and restart the dev server.",
      500,
      "config",
    );
  }
  return key;
}

async function readBody(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    const parsed = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : { raw: text };
  } catch {
    return { raw: text.slice(0, 500) };
  }
}

function extractErrorMessage(body: Record<string, unknown>, fallback: string): string {
  const err = body.error;
  if (typeof err === "string") return err;
  if (typeof err === "object" && err !== null) {
    const msg = (err as Record<string, unknown>).message;
    if (typeof msg === "string") return msg;
  }
  if (typeof body.detail === "string") return body.detail;
  if (typeof body.message === "string") return body.message;
  if (typeof body.raw === "string" && body.raw.length > 0) return body.raw;
  return fallback;
}

function extractRequestId(body: Record<string, unknown>): string | undefined {
  if (typeof body.request_id === "string") return body.request_id;
  const err = body.error;
  if (typeof err === "object" && err !== null && typeof (err as Record<string, unknown>).request_id === "string") {
    return (err as Record<string, unknown>).request_id as string;
  }
  return undefined;
}

async function sarvamRequest(
  path: string,
  init: RequestInit,
  stage: string,
  timeoutMs = 30_000,
): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`${SARVAM_BASE}${path}`, {
      ...init,
      headers: {
        ...(init.headers ?? {}),
        "api-subscription-key": getKey(),
      },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : "network error";
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new SarvamError(`Sarvam ${stage} timed out. Please try again.`, 504, stage);
    }
    throw new SarvamError(`Could not reach Sarvam (${stage}): ${reason}`, 502, stage);
  }

  const body = await readBody(res);
  if (!res.ok) {
    throw new SarvamError(
      extractErrorMessage(body, `Sarvam ${stage} failed with HTTP ${res.status}`),
      res.status,
      stage,
      extractRequestId(body),
      JSON.stringify(body).slice(0, 600),
    );
  }
  return body;
}

// ---------------------------------------------------------------------------
// Speech to text — Saaras v4
// ---------------------------------------------------------------------------

export interface SttResult {
  transcript: string;
  languageCode: string;
}

export async function speechToText(audio: Blob, filename: string): Promise<SttResult> {
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", SARVAM_MODELS.stt);
  form.append("mode", "transcribe");

  // Do not set Content-Type manually: fetch adds the multipart boundary.
  const body = await sarvamRequest("/speech-to-text", { method: "POST", body: form }, "stt", 25_000);

  const transcript = typeof body.transcript === "string" ? body.transcript.trim() : "";
  if (!transcript) {
    throw new SarvamError("I couldn't hear any speech in that recording. Please try again.", 422, "stt");
  }
  const rawLang = typeof body.language_code === "string" && body.language_code ? body.language_code : "";
  return {
    transcript,
    languageCode: rawLang || detectLanguageFromText(transcript),
  };
}

// ---------------------------------------------------------------------------
// Chat completions — Sarvam-105B (OpenAI-compatible tools)
// ---------------------------------------------------------------------------

export interface ChatCompletionOptions {
  model: string;
  messages: Array<Record<string, unknown>>;
  tools?: Array<Record<string, unknown>>;
  toolChoice?: "auto" | "none" | "required";
  temperature?: number;
  maxTokens?: number;
  /** Only include when the caller needs to control hybrid thinking. */
  reasoningEffort?: "none" | null;
}

export interface ChatToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface ChatMessageResult {
  role: "assistant";
  content: string | null;
  tool_calls?: ChatToolCall[];
}

export async function chatCompletion(options: ChatCompletionOptions): Promise<ChatMessageResult> {
  const payload: Record<string, unknown> = {
    model: options.model,
    messages: options.messages,
    temperature: options.temperature ?? 0.35,
    max_tokens: options.maxTokens ?? 700,
  };
  if (options.tools && options.tools.length > 0) {
    payload.tools = options.tools;
    payload.tool_choice = options.toolChoice ?? "auto";
  }
  if (options.reasoningEffort !== undefined) {
    payload.reasoning_effort = options.reasoningEffort;
  }

  const body = await sarvamRequest(
    "/v2/chat/completions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    "chat",
    35_000,
  );

  const choices = body.choices as Array<{ message?: ChatMessageResult }> | undefined;
  const message = choices?.[0]?.message;
  if (!message) {
    throw new SarvamError("Sarvam chat returned an empty response.", 502, "chat");
  }
  return message;
}

// ---------------------------------------------------------------------------
// Text to speech — Bulbul v4 Flash
// ---------------------------------------------------------------------------

export interface TtsResult {
  audioBase64: string;
  mime: string;
  languageCode: string;
  speaker: string;
}

/** Turn model output into something a voice should actually read aloud. */
export function cleanTextForSpeech(text: string): string {
  let t = text;
  t = t.replace(/```[\s\S]*?```/g, " ");
  t = t.replace(/`([^`]*)`/g, "$1");
  t = t.replace(/\*\*([^*]+)\*\*/g, "$1");
  t = t.replace(/\*([^*]+)\*/g, "$1");
  t = t.replace(/^#+\s*/gm, "");
  t = t.replace(/₹\s?([\d,]+(?:\.\d+)?)/g, "$1 rupees");
  t = t.replace(/[•·|_~<>#^*]/g, " ");
  t = t.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "");
  t = t.replace(/\s+/g, " ").trim();
  if (t.length > 2400) {
    t = t.slice(0, 2400);
    const cut = Math.max(t.lastIndexOf("."), t.lastIndexOf("?"), t.lastIndexOf("!"));
    if (cut > 1200) t = t.slice(0, cut + 1);
  }
  return t;
}

const TTS_SPEAKER_CANDIDATES = ["simran_en_customer", "shubh_enhi_ads"];

export async function textToSpeech(input: { text: string; languageCode?: string }): Promise<TtsResult> {
  const text = cleanTextForSpeech(input.text);
  if (!text) throw new SarvamError("Nothing to speak.", 400, "tts");
  const languageCode = normalizeSpeechLang(input.languageCode);

  // The v4 persona voices are generally multilingual; if a speaker is rejected
  // for a language, fall back to the model's default persona.
  const candidates: Array<string | undefined> = [...TTS_SPEAKER_CANDIDATES, undefined];
  let lastError: SarvamError | null = null;

  for (const speaker of candidates) {
    const payload: Record<string, unknown> = {
      text,
      language_code: languageCode,
      model: SARVAM_MODELS.tts,
      output_audio_codec: "mp3",
      temperature: 0.5,
      pace: 1.1,
    };
    if (speaker) payload.speaker = speaker;

    try {
      const body = await sarvamRequest(
        "/text-to-speech",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        "tts",
        30_000,
      );
      const audios = body.audios as string[] | undefined;
      const audioBase64 = audios?.[0];
      if (!audioBase64) throw new SarvamError("Sarvam TTS returned no audio.", 502, "tts");
      return { audioBase64, mime: "audio/mpeg", languageCode, speaker: speaker ?? "default" };
    } catch (err) {
      if (err instanceof SarvamError && err.status === 400) {
        lastError = err;
        continue; // try the next speaker candidate
      }
      throw err;
    }
  }
  throw lastError ?? new SarvamError("Text to speech failed.", 502, "tts");
}

// ---------------------------------------------------------------------------
// Translation — Mayura (guest language → English for staff)
// ---------------------------------------------------------------------------

const MAYURA_SOURCES = new Set(["hi-IN", "bn-IN", "gu-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"]);

/** Returns null when the text is already English/Latin or translation fails (never throws). */
export async function translateToEnglish(text: string, sourceLanguageCode?: string): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return null;
  let source = normalizeSpeechLang(sourceLanguageCode);
  if (!MAYURA_SOURCES.has(source)) source = normalizeSpeechLang(detectLanguageFromText(clean));
  if (!MAYURA_SOURCES.has(source)) return null;

  try {
    const body = await sarvamRequest(
      "/translate",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: clean.slice(0, 900),
          source_language_code: source,
          target_language_code: "en-IN",
          model: SARVAM_MODELS.translate,
          mode: "modern-colloquial",
        }),
      },
      "translate",
      12_000,
    );
    const translated = typeof body.translated_text === "string" ? body.translated_text.trim() : "";
    return translated || null;
  } catch {
    return null;
  }
}
