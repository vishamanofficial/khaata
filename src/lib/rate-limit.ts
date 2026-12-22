import { NextRequest } from 'next/server';
import { RateLimitError } from './errors';

interface BucketEntry {
  timestamps: number[];
}

const g = globalThis as unknown as { __khaataRateLimitStore?: Map<string, BucketEntry> };
const store = g.__khaataRateLimitStore || new Map<string, BucketEntry>();
g.__khaataRateLimitStore = store;

export function getClientIp(req: NextRequest | Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'local';
}

export function enforceRateLimit(
  req: NextRequest | Request,
  bucket: string,
  maxRequests: number,
  windowMs: number
): void {
  const ip = getClientIp(req);
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const cutoff = now - windowMs;

  const entry = store.get(key) || { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

  if (entry.timestamps.length >= maxRequests) {
    const oldest = entry.timestamps[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    throw new RateLimitError(retryAfterSeconds);
  }

  entry.timestamps.push(now);
  store.set(key, entry);

  // Light opportunistic cleanup to bound memory
  if (store.size > 5000) {
    for (const [k, v] of store.entries()) {
      const kept = v.timestamps.filter((t) => t > cutoff);
      if (kept.length === 0) store.delete(k);
      else v.timestamps = kept;
    }
  }
}
