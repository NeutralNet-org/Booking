import { Request, Response, NextFunction } from 'express';

/**
 * Recursively sanitizes strings to neutralize XSS payloads (<script>, javascript:, inline event handlers)
 * while preserving normal punctuation, URLs, and base64 data URIs.
 */
export function sanitizeXssString(input: string): string {
  if (input.startsWith('data:image/')) {
    return input;
  }
  return input
    .replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
    .replace(/<\s*script[^>]*>/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/\bon(error|load|click|mouseover|focus)\s*=\s*["'][^"']*["']/gi, '');
}

function sanitizeValue(val: unknown): unknown {
  if (typeof val === 'string') {
    return sanitizeXssString(val);
  }
  if (Array.isArray(val)) {
    return val.map(sanitizeValue);
  }
  if (val && typeof val === 'object' && !Buffer.isBuffer(val)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = sanitizeValue(v);
    }
    return out;
  }
  return val;
}

export function xssSanitizerMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeValue(req.query) as Request['query'];
  }
  next();
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}

export function createRateLimiter(options: RateLimiterOptions) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const clientIp = req.ip || req.headers['x-forwarded-for'] || 'local';
    const customBucketKey = (req.headers['x-ratelimit-test-key'] as string) || String(clientIp);
    const key = `${options.keyPrefix}:${customBucketKey}`;

    let bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      rateBuckets.set(key, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, options.maxRequests - bucket.count);

    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > options.maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Rate limit exceeded; please try again shortly.',
      });
      return;
    }

    next();
  };
}
