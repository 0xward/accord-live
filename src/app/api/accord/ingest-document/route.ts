import { NextResponse } from "next/server";
import { z } from "zod";
import { ingestReferenceDocument, resolveApiKey } from "@/lib/gemini";
import { sanitizeClientError } from "@/lib/key-pool";
import { enforcePublicRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
  "text/markdown",
  "text/csv",
]);

const IngestSchema = z.object({
  fileName: z.string().min(1).max(160),
  mimeType: z.string().min(3).max(80),
  base64Data: z.string().max(11_000_000).optional(),
  textContent: z.string().max(60_000).optional(),
});

export async function POST(request: Request) {
  const limited = enforcePublicRateLimit(request, 2);
  if (limited) return limited;

  const apiKey = resolveApiKey(request.headers.get("x-gemini-api-key"));
  if (!apiKey) {
    return NextResponse.json(
      { error: "Connect a Gemini API key to parse commercial documents." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = IngestSchema.safeParse(body);
  if (!parsed.success || (!parsed.data.base64Data && !parsed.data.textContent)) {
    return NextResponse.json(
      { error: "Provide a PDF, image, or text document to ingest." },
      { status: 400 },
    );
  }

  const normalizedMime = parsed.data.mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    return NextResponse.json(
      { error: "Unsupported document format. Use PDF, PNG, JPEG, WebP, TXT, MD, or CSV." },
      { status: 400 },
    );
  }

  try {
    const result = await ingestReferenceDocument({
      apiKey,
      fileName: parsed.data.fileName,
      mimeType: normalizedMime,
      base64Data: parsed.data.base64Data,
      textContent: parsed.data.textContent,
    });

    return NextResponse.json({
      document: result.document,
      telemetry: {
        id: `tel-doc-${Date.now()}`,
        timestamp: new Date().toISOString(),
        stage: "document-ingest",
        model: result.model,
        latencyMs: result.latencyMs,
        detail: `Parsed ${result.document.clauses.length} binding clauses from ${result.document.fileName}`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: sanitizeClientError(err, "Failed to parse document.") },
      { status: 502 },
    );
  }
}
