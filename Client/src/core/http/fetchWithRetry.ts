/** Waits between tries when the server cannot be reached, about 15 seconds in all. */
const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000];

/** Nobody answered, so nobody knows if it was saved. Only safe to send again when the server can tell it is the same. */
export class NoReplyError extends Error {}

/** fetch throws a TypeError when no reply arrived, and a TimeoutError when the caller set a time limit. */
const isNoReply = (error: unknown) => error instanceof TypeError || (error instanceof DOMException && error.name === 'TimeoutError');

/**
 * `fetch` that rides out a short server restart.
 *
 * Only reads are repeated. A payment or voucher whose reply was lost may
 * already have been saved, so sending it again could enter it twice.
 */
export async function fetchWithRetry(url: string, init: RequestInit = {}): Promise<Response> {
  const isRead = (init.method ?? 'GET') === 'GET';
  for (const delay of [...(isRead ? RETRY_DELAYS_MS : []), null]) {
    try {
      return await fetch(url, init);
    } catch (error) {
      if (!isNoReply(error)) throw error;
      if (delay !== null) await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw new NoReplyError(
    isRead
      ? 'Could not reach the server. Check your connection and try again.'
      : 'No reply from the server. Check the list before saving again, it may already be saved.'
  );
}
