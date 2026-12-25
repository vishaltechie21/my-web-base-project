import { afterEach, describe, expect, it } from 'vitest'
import {
  AUTH_DETACHED_KEY,
  clearActiveTabSession,
  clearStoredSession,
  getStoredSession,
  persistSession,
  USER_SESSION_KEY,
} from '../sessionPersistence'

type MockStorage = {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

function createMockStorage(seed: Record<string, string> = {}): MockStorage {
  const store = new Map(Object.entries(seed))
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value)
    },
    removeItem: (key) => {
      store.delete(key)
    },
  }
}

const originalWindow = globalThis.window

function mockStorages(
  localSeed: Record<string, string> = {},
  sessionSeed: Record<string, string> = {},
) {
  const localStorage = createMockStorage(localSeed)
  const sessionStorage = createMockStorage(sessionSeed)
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage, sessionStorage },
    configurable: true,
    writable: true,
  })
  return { localStorage, sessionStorage }
}

afterEach(() => {
  Object.defineProperty(globalThis, 'window', {
    value: originalWindow,
    configurable: true,
    writable: true,
  })
})

describe('sessionPersistence', () => {
  it('stores session in localStorage when rememberMe is true', () => {
    const { localStorage, sessionStorage } = mockStorages()

    const storageType = persistSession({ token: 'abc', user_id: 'u1' }, true)

    expect(storageType).toBe('local')
    expect(localStorage.getItem(USER_SESSION_KEY)).toBe(JSON.stringify({ token: 'abc', user_id: 'u1' }))
    expect(sessionStorage.getItem(USER_SESSION_KEY)).toBeNull()
  })

  it('stores session in sessionStorage when rememberMe is false', () => {
    const { localStorage, sessionStorage } = mockStorages()

    const storageType = persistSession({ token: 'def', user_id: 'u1' }, false)

    expect(storageType).toBe('session')
    expect(sessionStorage.getItem(USER_SESSION_KEY)).toBe(JSON.stringify({ token: 'def', user_id: 'u1' }))
    expect(localStorage.getItem(USER_SESSION_KEY)).toBeNull()
  })

  it('prefers sessionStorage over localStorage for per-tab isolation', () => {
    mockStorages(
      { [USER_SESSION_KEY]: JSON.stringify({ token: 'local-token', user_id: 'u1' }) },
      { [USER_SESSION_KEY]: JSON.stringify({ token: 'session-token', user_id: 'u2' }) },
    )

    const restored = getStoredSession<{ token: string; user_id: string }>()

    expect(restored).toEqual({
      session: { token: 'session-token', user_id: 'u2' },
      storageType: 'session',
    })
  })

  it('does not fall back to localStorage when auth_detached is 1', () => {
    mockStorages(
      { [USER_SESSION_KEY]: JSON.stringify({ token: 'local-token', user_id: 'u1' }) },
      { [AUTH_DETACHED_KEY]: '1' },
    )

    expect(getStoredSession()).toBeNull()
  })

  it('falls back to localStorage when sessionStorage is empty and not detached', () => {
    mockStorages(
      { [USER_SESSION_KEY]: JSON.stringify({ token: 'local-token', user_id: 'u1' }) },
      {},
    )

    expect(getStoredSession<{ token: string; user_id: string }>()).toEqual({
      session: { token: 'local-token', user_id: 'u1' },
      storageType: 'local',
    })
  })

  it('clears malformed sessionStorage data and falls back to localStorage when not detached', () => {
    const { sessionStorage } = mockStorages(
      { [USER_SESSION_KEY]: JSON.stringify({ token: 'local-token' }) },
      { [USER_SESSION_KEY]: '{bad json' },
    )

    const restored = getStoredSession<{ token: string }>()

    expect(sessionStorage.getItem(USER_SESSION_KEY)).toBeNull()
    expect(restored).toEqual({
      session: { token: 'local-token' },
      storageType: 'local',
    })
  })

  it('isolates session to sessionStorage without clearing localStorage when isolateTab is true', () => {
    const { localStorage, sessionStorage } = mockStorages(
      { [USER_SESSION_KEY]: JSON.stringify({ token: 'u1-token', user_id: 'u1' }) },
      { [AUTH_DETACHED_KEY]: '1' },
    )

    const storageType = persistSession({ token: 'u2-token', user_id: 'u2' }, true, { isolateTab: true })

    expect(storageType).toBe('session')
    expect(sessionStorage.getItem(USER_SESSION_KEY)).toBe(JSON.stringify({ token: 'u2-token', user_id: 'u2' }))
    expect(sessionStorage.getItem(AUTH_DETACHED_KEY)).toBeNull()
    expect(localStorage.getItem(USER_SESSION_KEY)).toBe(JSON.stringify({ token: 'u1-token', user_id: 'u1' }))
  })

  it('auto-isolates to sessionStorage when localStorage holds a different user_id', () => {
    const { localStorage, sessionStorage } = mockStorages(
      { [USER_SESSION_KEY]: JSON.stringify({ token: 'u1-token', user_id: 'u1' }) },
      { [AUTH_DETACHED_KEY]: '1' },
    )

    const storageType = persistSession({ token: 'u2-token', user_id: 'u2' }, true)

    expect(storageType).toBe('session')
    expect(sessionStorage.getItem(USER_SESSION_KEY)).toBe(JSON.stringify({ token: 'u2-token', user_id: 'u2' }))
    expect(sessionStorage.getItem(AUTH_DETACHED_KEY)).toBeNull()
    expect(localStorage.getItem(USER_SESSION_KEY)).toBe(JSON.stringify({ token: 'u1-token', user_id: 'u1' }))
  })

  it('clearActiveTabSession(session) removes only sessionStorage and sets auth_detached=1', () => {
    const { localStorage, sessionStorage } = mockStorages(
      { [USER_SESSION_KEY]: JSON.stringify({ token: 'local-token', user_id: 'u1' }) },
      { [USER_SESSION_KEY]: JSON.stringify({ token: 'session-token', user_id: 'u2' }) },
    )

    clearActiveTabSession('session')

    expect(sessionStorage.getItem(USER_SESSION_KEY)).toBeNull()
    expect(sessionStorage.getItem(AUTH_DETACHED_KEY)).toBe('1')
    expect(localStorage.getItem(USER_SESSION_KEY)).toBe(JSON.stringify({ token: 'local-token', user_id: 'u1' }))
  })

  it('clearActiveTabSession(local) removes localStorage user_session', () => {
    const { localStorage, sessionStorage } = mockStorages(
      { [USER_SESSION_KEY]: JSON.stringify({ token: 'local-token', user_id: 'u1' }) },
      { [USER_SESSION_KEY]: JSON.stringify({ token: 'session-token', user_id: 'u2' }) },
    )

    clearActiveTabSession('local')

    expect(localStorage.getItem(USER_SESSION_KEY)).toBeNull()
    expect(sessionStorage.getItem(USER_SESSION_KEY)).toBe(JSON.stringify({ token: 'session-token', user_id: 'u2' }))
  })

  it('clears user_session from both storages and auth_detached', () => {
    const { localStorage, sessionStorage } = mockStorages(
      { [USER_SESSION_KEY]: JSON.stringify({ token: 'local-token' }) },
      { [USER_SESSION_KEY]: JSON.stringify({ token: 'session-token' }), [AUTH_DETACHED_KEY]: '1' },
    )

    clearStoredSession()

    expect(localStorage.getItem(USER_SESSION_KEY)).toBeNull()
    expect(sessionStorage.getItem(USER_SESSION_KEY)).toBeNull()
    expect(sessionStorage.getItem(AUTH_DETACHED_KEY)).toBeNull()
  })
})
