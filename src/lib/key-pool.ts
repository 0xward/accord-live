/**
 * Server-side multi-key pool with automatic failover and 60s rate-limit cooldown.
 * Keeps public hackathon deployments resilient when concurrent judges hit Free Tier / Tier 1 RPM/RPD caps.
 */

const DEFAULT_COOLDOWN_MS = 60_000;

const globalCooldownStore = globalThis as unknown as {
  __accordKeyCooldowns?: Map<string, number>;
};

const keyCooldownUntil =
  globalCooldownStore.__accordKeyCooldowns ?? new Map<string, number>();
globalCooldownStore.__accordKeyCooldowns = keyCooldownUntil;

export function clearKeyCooldownsForTest() {
  keyCooldownUntil.clear();
}

export function getServerApiKeys(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const candidates: string[] = [];
  const pushValid = (raw?: string | null) => {
    const trimmed = raw?.trim();
    if (trimmed && trimmed.length >= 16 && !candidates.includes(trimmed)) {
      candidates.push(trimmed);
    }
  };

  pushValid(env.GEMINI_API_KEY);
  pushValid(env.GEMINI_API_KEY_FALLBACK);
  pushValid(env.GEMINI_API_KEY_FALLBACK_2);

  if (env.GEMINI_API_KEYS) {
    for (const part of env.GEMINI_API_KEYS.split(",")) {
      pushValid(part);
    }
  }

  return candidates;
}

export function resolveApiKeyPool(
  requestHeaderKey?: string | null,
  env: Record<string, string | undefined> = process.env,
): string[] {
  const header = requestHeaderKey?.trim();
  if (header && header.length >= 16) {
    return [header];
  }
  return getServerApiKeys(env);
}

export function isRetryableKeyError(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as { status?: number; code?: number | string; message?: string };
  const status = Number(anyErr.status ?? anyErr.code ?? 0);
  if (status === 429 || status === 503 || status === 500 || status === 403 || status === 401) {
    return true;
  }
  const msg = (
    err instanceof Error ? err.message : typeof err === "string" ? err : JSON.stringify(err)
  ).toLowerCase();

  return (
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("too_many_requests") ||
    msg.includes("rate limit") ||
    msg.includes("quota") ||
    msg.includes("503") ||
    msg.includes("unavailable") ||
    msg.includes("overloaded") ||
    msg.includes("api_key_invalid") ||
    msg.includes("permission_denied")
  );
}

function orderByHealth(keys: string[], now: number): string[] {
  const healthy: string[] = [];
  const cooling: string[] = [];
  for (const key of keys) {
    const until = keyCooldownUntil.get(key) ?? 0;
    if (until > now) {
      cooling.push(key);
    } else {
      healthy.push(key);
    }
  }
  return [...healthy, ...cooling];
}

/**
 * Executes a Gemini SDK operation with automatic failover across configured server keys.
 * If `apiKeyOrPool` is a custom BYOK header key (not in server env), it runs only that key.
 */
export async function withKeyFailover<T>(
  apiKeyOrPool: string | string[],
  run: (apiKey: string) => Promise<T>,
  options?: {
    env?: Record<string, string | undefined>;
    cooldownMs?: number;
    nowFn?: () => number;
  },
): Promise<T> {
  const now = options?.nowFn ? options.nowFn() : Date.now();
  const cooldownMs = options?.cooldownMs ?? DEFAULT_COOLDOWN_MS;
  const env = options?.env ?? process.env;

  let pool: string[];
  if (Array.isArray(apiKeyOrPool)) {
    pool = apiKeyOrPool.filter((k) => k && k.trim().length >= 16);
  } else {
    const serverKeys = getServerApiKeys(env);
    pool = serverKeys.includes(apiKeyOrPool) ? serverKeys : [apiKeyOrPool];
  }

  if (pool.length === 0) {
    throw new Error("No Gemini API key is configured.");
  }

  const ordered = orderByHealth(pool, now);
  let lastError: unknown;

  for (let i = 0; i < ordered.length; i++) {
    const key = ordered[i];
    try {
      const result = await run(key);
      // Clear any previous cooldown on success
      keyCooldownUntil.delete(key);
      return result;
    } catch (err) {
      lastError = err;
      const hasMore = i < ordered.length - 1;
      if (hasMore && isRetryableKeyError(err)) {
        keyCooldownUntil.set(key, now + cooldownMs);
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

