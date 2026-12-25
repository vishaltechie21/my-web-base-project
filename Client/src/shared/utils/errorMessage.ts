/**
 * Turn anything thrown into something worth showing a user.
 *
 * The API clients reject with a real `Error` carrying the server's own
 * message, which is almost always the most useful thing to say — the server
 * knows the slot was taken or the stock was short, and this page does not. So
 * prefer that message, and only fall back to a generic line when what we
 * caught has nothing readable on it.
 */
export function errorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  if (typeof error === 'string' && error.trim()) {
    return error;
  }
  if (error && typeof error === 'object') {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return fallback;
}

export default errorMessage;
