/**
 * Compliant single-key transient retry (exponential backoff) and client error sanitization
 * for Gemini API calls (per official Gemini API rate-limit guidance: wait and retry briefly
 * on transient 429 bursts or 503 overload responses).
 */

const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_BASE_DELAY_MS = 900;

export function isTransientGeminiError(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as { status?: number; code?: number | string; message?: string };
  const status = Number(anyErr.status ?? anyErr.code ?? 0);
  if (status === 429 || status === 503 || status === 500) {
    return true;
  }
  const msg = (
    err instanceof Error ? err.message : typeof err === "string" ? err : JSON.stringify(err)
  ).toLowerCase();

  return (
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("too_many_requests") ||
    msg.includes("503") ||
    msg.includes("unavailable") ||
    msg.includes("overloaded")
  );
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function withTransientRetry<T>(
  run: () => Promise<T>,
  options?: {
    maxRetries?: number;
    baseDelayMs?: number;
    sleepFn?: (ms: number) => Promise<void>;
  },
): Promise<T> {
  const maxRetries = options?.maxRetries ?? DEFAULT_MAX_RETRIES;
  const baseDelayMs = options?.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const sleep = options?.sleepFn ?? defaultSleep;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await run();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isTransientGeminiError(err)) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        await sleep(delay);
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

/**
 * Strips any accidental API key material or noisy raw payloads from upstream errors
 * before returning an HTTP error message to the browser.
 */
export function sanitizeClientError(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  let cleaned = err.message
    .replace(/\bAQ\.[A-Za-z0-9._-]{12,}/g, "[REDACTED_KEY]")
    .replace(/\bAIza[A-Za-z0-9_-]{12,}/g, "[REDACTED_KEY]")
    .replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return fallback;
  if (cleaned.length > 260) {
    cleaned = `${cleaned.slice(0, 257)}...`;
  }
  return cleaned;
}
