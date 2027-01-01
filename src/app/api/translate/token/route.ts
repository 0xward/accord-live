import { NextResponse } from "next/server";
import { z } from "zod";
import { mintLiveTranslateToken, resolveApiKey } from "@/lib/gemini";
import { sanitizeClientError } from "@/lib/key-pool";
import { enforcePublicRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

const TokenRequestSchema = z.object({
  sourceLang: z.string().min(2).max(16),
  targetLang: z.string().min(2).max(16),
  glossaryContext: z.string().max(600).optional(),
});

export async function POST(request: Request) {
  const limited = enforcePublicRateLimit(request, 1);
  if (limited) return limited;

  const apiKey = resolveApiKey(request.headers.get("x-gemini-api-key"));
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "No Gemini API key is configured. Add GEMINI_API_KEY on the server or connect your key in API Settings.",
      },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = TokenRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid language parameters.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const result = await mintLiveTranslateToken({
      apiKey,
      sourceLang: parsed.data.sourceLang,
      targetLang: parsed.data.targetLang,
      glossaryContext: parsed.data.glossaryContext,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeClientError(err, "Failed to mint live translate token.") },
      { status: 502 },
    );
  }
}
