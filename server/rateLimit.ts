import type { Request, RequestHandler, Response } from 'express';
import type { Identity } from './roles.ts';

export interface RateLimitOptions {
  windowMs: number; // length of one counting window, in milliseconds
  max: number; // maximum requests allowed per caller in one window
  now?: () => number; // clock function, replaceable in tests
  maxBuckets?: number; // cap stored callers so memory stays bounded
}

interface Bucket {
  count: number;
  resetAt: number;
}

function callerKey(req: Request, res: Response): string {
  const identity = res.locals.identity as Identity | undefined;
  if (identity) return `${identity.role}:${identity.id}`;
  return `ip:${req.ip || 'unknown'}`;
}

// Limits how often one caller can hit a Gemini-backed route.
// Returns HTTP 429 with a Retry-After header when the caller goes over the limit.
export function createRateLimiter({
  windowMs,
  max,
  now = Date.now,
  maxBuckets = 2_000,
}: RateLimitOptions): RequestHandler {
  const buckets = new Map<string, Bucket>();

  return (req, res, next) => {
    const current = now();
    const key = callerKey(req, res);
    const existing = buckets.get(key);

    if (!existing || current >= existing.resetAt) {
      // Remove expired or oldest buckets if the map grows too large.
      if (buckets.size >= maxBuckets) {
        for (const [entryKey, entry] of buckets) {
          if (current >= entry.resetAt) buckets.delete(entryKey);
        }
        if (buckets.size >= maxBuckets) {
          const oldest = buckets.keys().next().value;
          if (oldest !== undefined) buckets.delete(oldest);
        }
      }
      buckets.set(key, { count: 1, resetAt: current + windowMs });
      next();
      return;
    }

    if (existing.count >= max) {
      const retrySeconds = Math.max(1, Math.ceil((existing.resetAt - current) / 1000));
      res.set('Retry-After', String(retrySeconds));
      res.status(429).json({ error: 'Too many requests right now. Please wait a moment and try again.' });
      return;
    }

    existing.count += 1;
    next();
  };
}
