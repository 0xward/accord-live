import { NextResponse } from "next/server";
import {
  COMPILER_MODEL,
  DECISION_MODEL,
  FAST_COMPILER_MODEL,
  TRANSLATE_MODEL,
  TTS_MODEL,
} from "@/lib/gemini";

export const runtime = "nodejs";

export async function GET() {
  const serverKeyConfigured = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length >= 16,
  );
  return NextResponse.json({
    status: "ok",
    serverKeyConfigured,
    models: {
      liveTranslate: TRANSLATE_MODEL,
      accordCompiler: FAST_COMPILER_MODEL,
      multimodalGrounding: COMPILER_MODEL,
      decisionGuard: DECISION_MODEL,
      voiceSynthesis: TTS_MODEL,
    },
  });
}
