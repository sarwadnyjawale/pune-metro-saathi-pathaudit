import type { NextFunction, Request, Response } from 'express';

interface Bucket {
  timestamps: number[];
}

// Note: Process-local best-effort rate limiting. On multi-instance Cloud Run this
// limits each instance independently rather than acting as a global distributed limiter.
export function createBestEffortRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  name: string;
}) {
  const buckets = new Map<string, Bucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const forwardedFor = req.headers['x-forwarded-for'];
    const clientIp =
      typeof forwardedFor === 'string'
        ? forwardedFor.split(',')[0].trim()
        : req.ip || 'unknown';
    const key = `${options.name}:${clientIp}`;

    const existing = buckets.get(key) ?? { timestamps: [] };
    existing.timestamps = existing.timestamps.filter((t) => now - t < options.windowMs);

    if (existing.timestamps.length >= options.maxRequests) {
      res.status(429).json({
        error: 'Too many requests in a short window. Please wait a moment and try again.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    existing.timestamps.push(now);
    buckets.set(key, existing);

    // Opportunistic cleanup to keep memory bounded
    if (buckets.size > 2000) {
      for (const [k, v] of buckets.entries()) {
        if (v.timestamps.length === 0 || now - v.timestamps[v.timestamps.length - 1] > options.windowMs) {
          buckets.delete(k);
        }
      }
    }

    next();
  };
}

// Conservative per-process Gemini call cap to protect hackathon API quota
let hourlyGeminiCount = 0;
let hourlyWindowStart = Date.now();
const MAX_HOURLY_GEMINI_CALLS = Number(process.env.GEMINI_HOURLY_CAP || 180);

export function enforceGeminiQuotaGuard(_req: Request, res: Response, next: NextFunction): void {
  const now = Date.now();
  if (now - hourlyWindowStart > 60 * 60 * 1000) {
    hourlyWindowStart = now;
    hourlyGeminiCount = 0;
  }
  if (hourlyGeminiCount >= MAX_HOURLY_GEMINI_CALLS) {
    res.status(429).json({
      error: 'Hourly prototype AI analysis budget reached. Please try again later.',
      code: 'QUOTA_CAP_REACHED',
    });
    return;
  }
  hourlyGeminiCount += 1;
  next();
}
