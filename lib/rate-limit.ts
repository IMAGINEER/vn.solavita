/**
 * Minimal in-memory rate limiter for public form endpoints.
 *
 * This is defence-in-depth, not a distributed quota: on serverless each
 * warm instance keeps its own Map, and a cold start resets it. It still
 * stops the common case (one client hammering one instance) and is
 * privacy-safe — the key is the client IP from the proxy header and it
 * is never written to the database or logs.
 *
 * If abuse becomes sustained, replace the Map with a shared store
 * (e.g. Upstash Redis) behind the same `rateLimit()` signature.
 *
 * IPs are used only as an in-memory bucket key. No IP is persisted.
 */

interface Bucket {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

/** Keep the Map from growing without bound on a long-lived instance. */
function prune(now: number) {
  if (buckets.size < 5000) return
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key)
  }
}

export interface RateLimitResult {
  ok: boolean
  remaining: number
  /** Seconds until the window resets; 0 when the request is allowed. */
  retryAfter: number
}

export function rateLimit(
  key: string,
  limit = 10,
  windowMs = 10 * 60 * 1000,
): RateLimitResult {
  const now = Date.now()
  prune(now)

  const bucket = buckets.get(key)
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { ok: true, remaining: limit - 1, retryAfter: 0 }
  }

  if (bucket.count >= limit) {
    return {
      ok: false,
      remaining: 0,
      retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    }
  }

  bucket.count += 1
  return { ok: true, remaining: limit - bucket.count, retryAfter: 0 }
}

/**
 * Best-effort client IP. Netlify sets `x-forwarded-for`; `x-real-ip` is
 * a fallback for other proxies. `unknown` buckets all header-less
 * requests together, which is acceptable for a coarse abuse guard.
 */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0]?.trim() || 'unknown'
  return req.headers.get('x-real-ip')?.trim() || 'unknown'
}