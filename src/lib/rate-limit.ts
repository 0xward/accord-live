import { NextResponse } from "next/server";

interface Bucket {
  minuteWindowStart: number;
  minuteCount: number;
  dayWindowStart: number;
  dayCount: number;
}

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * 60_000;

const PER_MINUTE_LIMIT = Number(process.env.RATE_LIMIT_PER_MINUTE || 18);
const PER_DAY_LIMIT = Number(process.env.RATE_LIMIT_PER_DAY || 120);
const GLOBAL_DAY_LIMIT = Number(process.env.RATE_LIMIT_GLOBAL_PER_DAY || 1000);

const globalStore = globalThis as unknown as {
  __accordRateBuckets?: Map<string, Bucket>;
  __accordGlobalDay?: { windowStart: number; count: number };
};

const buckets = globalStore.__accordRateBuckets ?? new Map<string, Bucket>();
globalStore.__accordRateBuckets = buckets;

const globalDay = globalStore.__accordGlobalDay ?? {
  windowStart: Date.now(),
  count: 0,
};
globalStore.__accordGlobalDay = globalDay;

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function pruneStaleBuckets(now: number) {
  if (buckets.size < 500) return;
  for (const [ip, bucket] of buckets.entries()) {
    if (now - bucket.dayWindowStart > DAY_MS) {
      buckets.delete(ip);
    }
  }
}

/**
 * Protects the server-configured GEMINI_API_KEY on public deployments.
 * Requests supplying their own x-gemini-api-key header bypass shared quota limits.
 */
export function enforcePublicRateLimit(
  request: Request,
  cost = 1,
): NextResponse | null {
  const customKey = request.headers.get("x-gemini-api-key")?.trim();
  if (customKey && customKey.length >= 16) {
    return null;
  }

  const now = Date.now();
  pruneStaleBuckets(now);

  if (now - globalDay.windowStart >= DAY_MS) {
    globalDay.windowStart = now;
    globalDay.count = 0;
  }

  if (globalDay.count + cost > GLOBAL_DAY_LIMIT) {
    const retryAfterSec = Math.max(
      60,
      Math.ceil((globalDay.windowStart + DAY_MS - now) / 1000),
    );
    return NextResponse.json(
      {
        error:
          "Shared public demo daily quota reached. You may connect your own Gemini API key in Settings or try again later.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfterSec) },
      },
    );
  }

  const ip = getClientIp(request);
  const existing = buckets.get(ip);
  const bucket: Bucket = existing ?? {
    minuteWindowStart: now,
    minuteCount: 0,
    dayWindowStart: now,
    dayCount: 0,
  };

  if (now - bucket.minuteWindowStart >= MINUTE_MS) {
    bucket.minuteWindowStart = now;
    bucket.minuteCount = 0;
  }
  if (now - bucket.dayWindowStart >= DAY_MS) {
    bucket.dayWindowStart = now;
    bucket.dayCount = 0;
  }

  if (bucket.minuteCount + cost > PER_MINUTE_LIMIT) {
    const retryAfterSec = Math.max(
      5,
      Math.ceil((bucket.minuteWindowStart + MINUTE_MS - now) / 1000),
    );
    return NextResponse.json(
      {
        error: `Rate limit reached (${PER_MINUTE_LIMIT} requests/min). Please wait ${retryAfterSec}s before sending another turn.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfterSec) },
      },
    );
  }

  if (bucket.dayCount + cost > PER_DAY_LIMIT) {
    const retryAfterSec = Math.max(
      60,
      Math.ceil((bucket.dayWindowStart + DAY_MS - now) / 1000),
    );
    return NextResponse.json(
      {
        error:
          "Daily per-visitor demo quota reached. Connect your own Gemini API key in Settings to continue immediately.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfterSec) },
      },
    );
  }

  bucket.minuteCount += cost;
  bucket.dayCount += cost;
  globalDay.count += cost;
  buckets.set(ip, bucket);
  return null;
}
