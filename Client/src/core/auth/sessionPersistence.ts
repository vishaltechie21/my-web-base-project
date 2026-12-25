export const USER_SESSION_KEY = 'user_session'

export type SessionStorageType = 'local' | 'session'

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

type SessionWithToken = {
  token?: string
}

export function getBrowserStorage(type: SessionStorageType): StorageLike | null {
  if (typeof window === 'undefined') return null

  try {
    return type === 'local' ? window.localStorage : window.sessionStorage
  } catch {
    return null
  }
}

export function clearStoredSession() {
  getBrowserStorage('local')?.removeItem(USER_SESSION_KEY)
  getBrowserStorage('session')?.removeItem(USER_SESSION_KEY)
}

export function persistSession(session: unknown, rememberMe: boolean) {
  const storage = getBrowserStorage(rememberMe ? 'local' : 'session')
  if (!storage) return
  clearStoredSession()
  try {
    storage.setItem(USER_SESSION_KEY, JSON.stringify(session))
  } catch {
    // ignore write failures
  }
}

function readSessionFromStorage(storageType: SessionStorageType): SessionWithToken | null {
  const storage = getBrowserStorage(storageType)
  if (!storage) return null

  const saved = storage.getItem(USER_SESSION_KEY)
  if (!saved) return null

  try {
    const parsed = JSON.parse(saved) as SessionWithToken
    if (!parsed?.token) {
      storage.removeItem(USER_SESSION_KEY)
      return null
    }
    return parsed
  } catch {
    storage.removeItem(USER_SESSION_KEY)
    return null
  }
}

export function getStoredSession<T extends SessionWithToken>(): { session: T; storageType: SessionStorageType } | null {
  const localSession = readSessionFromStorage('local')
  if (localSession) return { session: localSession as T, storageType: 'local' }

  const sessionSession = readSessionFromStorage('session')
  if (sessionSession) return { session: sessionSession as T, storageType: 'session' }

  return null
}

/**
 * Decode a JWT payload without verifying it.
 *
 * Verifying is the server's job and needs the secret, which the browser does
 * not have. All this reads is the `exp` claim, and the only thing a forged
 * token buys is a session the server will reject on the next request anyway.
 */
function decodeJwtPayload(token: string): { exp?: unknown } | null {
  const segments = token.split('.')
  const payload = segments[1]
  if (!payload) return null

  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    return JSON.parse(atob(padded)) as { exp?: unknown }
  } catch {
    return null
  }
}

/**
 * Whether the stored token has genuinely expired, judged from its own `exp`.
 *
 * This exists so that a failed profile request is not mistaken for a dead
 * session. A slow server, a 500, or a dropped connection all leave the profile
 * unloaded, and treating that as "signed out" throws away a token that is
 * still good and makes the user sign in again for no reason.
 *
 * When the answer is not knowable — no token, or a payload that will not
 * decode — this returns false and the session is kept. That direction is
 * deliberate: the bug being fixed is logging people out too eagerly, and the
 * server still rejects a token that is actually invalid, so the cost of
 * guessing wrong here is one wasted request rather than a lost session.
 */
export function isStoredTokenExpired(skewSeconds = 30): boolean {
  const stored = getStoredSession<SessionWithToken>()
  const token = stored?.session?.token
  if (!token) return true

  const payload = decodeJwtPayload(token)
  if (!payload || typeof payload.exp !== 'number') return false

  return Date.now() >= (payload.exp - skewSeconds) * 1000
}
