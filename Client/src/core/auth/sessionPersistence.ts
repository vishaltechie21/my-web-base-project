export const USER_SESSION_KEY = 'user_session'
export const AUTH_DETACHED_KEY = 'auth_detached'

export type SessionStorageType = 'local' | 'session'

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

type SessionWithToken = {
  token?: string
  user_id?: string
  id?: string
}

export type PersistSessionOptions = {
  isolateTab?: boolean
}

function getSessionUserId(session: unknown): string | null {
  if (!session || typeof session !== 'object') return null
  const record = session as { user_id?: unknown; id?: unknown }
  if (typeof record.user_id === 'string' && record.user_id.length > 0) return record.user_id
  if (typeof record.id === 'string' && record.id.length > 0) return record.id
  return null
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
  const sessionStorage = getBrowserStorage('session')
  sessionStorage?.removeItem(USER_SESSION_KEY)
  sessionStorage?.removeItem(AUTH_DETACHED_KEY)
}

export function clearActiveTabSession(storageType: SessionStorageType | null) {
  if (storageType === 'session') {
    const sessionStorage = getBrowserStorage('session')
    sessionStorage?.removeItem(USER_SESSION_KEY)
    try {
      sessionStorage?.setItem(AUTH_DETACHED_KEY, '1')
    } catch {
      // ignore write failures
    }
    return
  }

  if (storageType === 'local') {
    getBrowserStorage('local')?.removeItem(USER_SESSION_KEY)
    return
  }

  // Unknown storage type: avoid clearing localStorage belonging to another tab.
  getBrowserStorage('session')?.removeItem(USER_SESSION_KEY)
}

export function persistSession(
  session: unknown,
  rememberMe: boolean,
  options?: PersistSessionOptions,
): SessionStorageType | null {
  const existingLocal = readSessionFromStorage('local')
  const existingLocalUserId = getSessionUserId(existingLocal)
  const nextUserId = getSessionUserId(session)
  const hasDifferentLocalUser = Boolean(
    existingLocalUserId && nextUserId && existingLocalUserId !== nextUserId,
  )

  const shouldIsolate = Boolean(options?.isolateTab) || hasDifferentLocalUser
  const sessionStorage = getBrowserStorage('session')

  if (shouldIsolate) {
    if (!sessionStorage) return null
    try {
      sessionStorage.setItem(USER_SESSION_KEY, JSON.stringify(session))
      sessionStorage.removeItem(AUTH_DETACHED_KEY)
    } catch {
      // ignore write failures
    }
    return 'session'
  }

  const targetType: SessionStorageType = rememberMe ? 'local' : 'session'
  const storage = getBrowserStorage(targetType)
  if (!storage) return null
  clearStoredSession()
  try {
    storage.setItem(USER_SESSION_KEY, JSON.stringify(session))
  } catch {
    // ignore write failures
  }
  return targetType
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
  const sessionSession = readSessionFromStorage('session')
  if (sessionSession) return { session: sessionSession as T, storageType: 'session' }

  if (getBrowserStorage('session')?.getItem(AUTH_DETACHED_KEY) === '1') {
    return null
  }

  const localSession = readSessionFromStorage('local')
  if (localSession) return { session: localSession as T, storageType: 'local' }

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
