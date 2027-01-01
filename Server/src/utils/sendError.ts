/** The answer to a request that failed, in words for the person at the screen. */

import type { Response } from 'express';
import { isServiceError } from './serviceHelpers.js';

/** What the database says when a value has the wrong form or breaks one of its rules. */
const WRONG_VALUE = new Set(['22P02', '22003', '22007', '22008', '23502', '23503', '23514']);

/** The status an error asks for, when it is one of ours. */
function ownStatus(error: unknown): number | null {
  if (!(error instanceof Error)) return null;
  const { status, statusCode } = error as { status?: unknown; statusCode?: unknown };
  const asked = Number(status ?? statusCode);
  return asked >= 400 && asked <= 599 ? asked : null;
}

/**
 * Our own errors keep their status and text. A wrong value the database refused is
 * the fault of the entry. Anything else is ours: it is logged, and its text stays here.
 */
export function sendError(res: Response, error: unknown): void {
  const status = ownStatus(error);
  if (status !== null && status < 500) {
    const details = isServiceError(error) ? error.details : null;
    res.status(status).json({ success: false, error: (error as Error).message, ...(details ? { details } : {}) });
    return;
  }
  const code = String((error as { code?: unknown } | null)?.code ?? '');
  if (WRONG_VALUE.has(code)) {
    res.status(400).json({ success: false, error: 'One of the values is not valid. Please check the form.' });
    return;
  }
  if (code === '23505') {
    res.status(409).json({ success: false, error: 'This is already saved.' });
    return;
  }
  console.error('Request failed:', error);
  // A service that answers 503 says what is missing, for example a database update.
  const message = status !== null && status > 500 ? (error as Error).message : 'Something went wrong. Please try again.';
  res.status(status ?? 500).json({ success: false, error: message });
}
