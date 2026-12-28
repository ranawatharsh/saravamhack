import { NextResponse } from "next/server";
import { hasDatabase, ensureDb } from "@/lib/db";
import { SARVAM_MODELS } from "@/lib/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const key = process.env.SARVAM_API_KEY?.trim() ?? "";
  const keyConfigured = key.length > 0 && key !== "sk_your_key_here";

  let database = "not_configured";
  let dbError: string | null = null;
  if (hasDatabase()) {
    try {
      await ensureDb();
      database = "connected";
    } catch (err) {
      database = "error";
      dbError = err instanceof Error ? err.message : "Database connection failed";
    }
  }

  return NextResponse.json({
    ok: database === "connected" && keyConfigured,
    app: "Atithi — AI voice concierge for hotels",
    version: "2.0.0",
    keyConfigured,
    database,
    dbError,
    models: {
      speechToText: SARVAM_MODELS.stt,
      agent: process.env.SARVAM_CHAT_MODEL?.trim() || SARVAM_MODELS.chatConversational,
      textToSpeech: SARVAM_MODELS.tts,
      translation: SARVAM_MODELS.translate,
    },
  });
}
