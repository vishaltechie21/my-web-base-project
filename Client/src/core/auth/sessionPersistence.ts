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
