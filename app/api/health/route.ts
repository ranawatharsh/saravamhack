import { NextResponse } from "next/server";
import { SARVAM_MODELS } from "@/lib/sarvam";

export const runtime = "nodejs";

export async function GET() {
  const key = process.env.SARVAM_API_KEY?.trim() ?? "";
  const keyConfigured = key.length > 0 && key !== "sk_your_key_here";
  return NextResponse.json({
    ok: true,
    app: "Atithi — AI voice concierge",
    keyConfigured,
    models: {
      speechToText: SARVAM_MODELS.stt,
      agent: process.env.SARVAM_CHAT_MODEL?.trim() || SARVAM_MODELS.chatConversational,
      textToSpeech: SARVAM_MODELS.tts,
      translation: SARVAM_MODELS.translate,
    },
  });
}
