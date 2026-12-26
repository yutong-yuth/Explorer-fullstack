/**
 * Minimal in-memory rate limiter for auth endpoints.
 *
 * This is sufficient for a single Node process during development. In
 * production, swap this for a shared store (e.g. Upstash Redis / @upstash/ratelimit)
 * so limits are enforced consistently across serverless instances.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit = 5, windowMs = 60_000) {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { success: true, remaining: limit - 1 };
  }

  if (existing.count >= limit) {
    return { success: false, remaining: 0, retryAfterMs: existing.resetAt - now };
  }

  existing.count += 1;
  return { success: true, remaining: limit - existing.count };
}

/*
 * Failure counters: only failed attempts count, so someone who types their password
 * right is never blocked by their own earlier logins. Used against password guessing.
 */
const failures = new Map<string, Bucket>();

export function tooManyFailures(key: string, limit: number) {
  const bucket = failures.get(key);
  if (!bucket) return false;
  if (bucket.resetAt < Date.now()) {
    failures.delete(key);
    return false;
  }
  return bucket.count >= limit;
}

export function recordFailure(key: string, windowMs: number) {
  const now = Date.now();
  const bucket = failures.get(key);
  if (!bucket || bucket.resetAt < now) failures.set(key, { count: 1, resetAt: now + windowMs });
  else bucket.count += 1;
  // Keep memory bounded if someone sprays many different keys.
  if (failures.size > 50_000) {
    for (const [k, b] of failures) if (b.resetAt < now) failures.delete(k);
  }
}

export function clearFailures(key: string) {
  failures.delete(key);
}

/** The caller's IP as reported by the proxy in front of the site (best effort). */
export function clientIp(headers: Headers | Record<string, string | string[] | undefined> | undefined) {
  const read = (name: string) => {
    if (!headers) return undefined;
    if (headers instanceof Headers) return headers.get(name) ?? undefined;
    const value = headers[name];
    return Array.isArray(value) ? value[0] : value;
  };
  return read("x-real-ip") ?? read("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
