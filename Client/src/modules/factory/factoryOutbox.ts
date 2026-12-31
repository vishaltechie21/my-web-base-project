/**
 * Work entered while there was no internet. It stays in this browser until the server
 * has it. Each entry keeps the key it was made with, so sending it twice saves it once.
 */

import { NoReplyError } from '@core/http/fetchWithRetry';
import { errorMessage } from '@shared/utils/errorMessage';

export interface WaitingEntry {
  /** The `request_key` of the paper. */
  id: string;
  /** What a person sees in the list, such as "WO-0001, Cutting, 40 good". */
  label: string;
  body: object;
  /** Why the server refused it. It then waits for a person. */
  problem?: string;
}

/** People can share a phone, and an entry must be sent by the person who made it. */
const keyOf = (userId: string) => `factory-outbox:${userId}`;
const NONE: WaitingEntry[] = [];
const listeners = new Set<() => void>();
let last: { raw: string | null; list: WaitingEntry[] } = { raw: null, list: NONE };

export function subscribeOutbox(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab changed it.
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** The same list each time until it changes, as React needs it. */
export function readOutbox(userId: string): WaitingEntry[] {
  const raw = localStorage.getItem(keyOf(userId));
  if (raw !== last.raw) {
    try {
      last = { raw, list: raw ? (JSON.parse(raw) as WaitingEntry[]) : NONE };
    } catch {
      last = { raw, list: NONE };
    }
  }
  return last.list;
}

function write(userId: string, list: WaitingEntry[]) {
  if (list.length > 0) localStorage.setItem(keyOf(userId), JSON.stringify(list));
  else localStorage.removeItem(keyOf(userId));
  listeners.forEach((listener) => listener());
}

/** Fails when the browser has no room or keeps nothing, so the form stays open. */
export const keepForLater = (userId: string, entry: WaitingEntry) => write(userId, [...readOutbox(userId).filter(({ id }) => id !== entry.id), entry]);
export const dropWaiting = (userId: string, id: string) => write(userId, readOutbox(userId).filter((entry) => entry.id !== id));
export const tryWaitingAgain = (userId: string, id: string) =>
  write(userId, readOutbox(userId).map((entry) => (entry.id === id ? { id, label: entry.label, body: entry.body } : entry)));

let isSending = false;

/** Sends what waits, oldest first, because work at one stage needs the stage before it. Says how many were saved. */
export async function sendWaiting(userId: string, send: (body: object) => Promise<unknown>): Promise<number> {
  if (isSending) return 0;
  isSending = true;
  let saved = 0;
  try {
    for (const { id, body } of readOutbox(userId).filter(({ problem }) => !problem)) {
      try {
        await send(body);
        dropWaiting(userId, id);
        saved += 1;
      } catch (error) {
        if (error instanceof NoReplyError) break;
        const problem = errorMessage(error);
        write(userId, readOutbox(userId).map((entry) => (entry.id === id ? { ...entry, problem } : entry)));
      }
    }
  } finally {
    isSending = false;
  }
  return saved;
}
