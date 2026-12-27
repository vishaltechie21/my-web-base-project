import type { NextFunction, Request, Response } from 'express';

/** Forget idle callers once this many are being tracked. */
const MAX_TRACKED = 5000;

/**
 * The address our own host saw. `trust proxy` is on, so `req.ip` is the first
 * X-Forwarded-For entry, which a caller can invent; the last one is written by
 * the platform's front end.
 */
function callerAddress(req: Request): string {
  const header = req.headers['x-forwarded-for'];
  const chain = Array.isArray(header) ? header.join(',') : (header ?? '');
  const last = chain.split(',').pop()?.trim();
  // Azure appends the port to IPv4 addresses.
  return last?.replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, '$1') || req.socket.remoteAddress || 'unknown';
}

/**
 * A small per-address limit for unauthenticated writes. Counts are kept in this
 * process, so each server instance allows its own `max`.
 */
export function publicRateLimit(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    if (hits.size > MAX_TRACKED) {
      for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
    }

    const key = callerAddress(req);
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    entry.count += 1;
    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      res.status(429).json({
        success: false,
        error: 'Too many booking attempts. Please wait a few minutes or call the hospital.',
      });
      return;
    }
    next();
  };
}
