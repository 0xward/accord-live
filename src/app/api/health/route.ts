import { NextResponse } from "next/server";
import {
  COMPILER_MODEL,
  DECISION_MODEL,
  FAST_COMPILER_MODEL,
  getServerKeyStatus,
  TRANSLATE_MODEL,
  TTS_MODEL,
} from "@/lib/gemini";

export const runtime = "nodejs";

export async function GET() {
  const keyStatus = getServerKeyStatus();
  return NextResponse.json({
    status: "ok",
    serverKeyConfigured: keyStatus.configured,
    serverKeyCount: keyStatus.count,
    failoverConfigured: keyStatus.failoverConfigured,
    models: {
      liveTranslate: TRANSLATE_MODEL,
      accordCompiler: FAST_COMPILER_MODEL,
      multimodalGrounding: COMPILER_MODEL,
      decisionGuard: DECISION_MODEL,
      voiceSynthesis: TTS_MODEL,
    },
  });
}
