import { afterEach, describe, expect, it } from 'vitest'
import {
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

afterEach(() => {
  Object.defineProperty(globalThis, 'window', {
    value: originalWindow,
    configurable: true,
    writable: true,
  })
})

describe('sessionPersistence', () => {
  it('stores session in localStorage when rememberMe is true', () => {
    const localStorage = createMockStorage()
    const sessionStorage = createMockStorage()
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage, sessionStorage },
      configurable: true,
      writable: true,
    })

    persistSession({ token: 'abc' }, true)

    expect(localStorage.getItem(USER_SESSION_KEY)).toBe(JSON.stringify({ token: 'abc' }))
    expect(sessionStorage.getItem(USER_SESSION_KEY)).toBeNull()
  })

  it('stores session in sessionStorage when rememberMe is false', () => {
    const localStorage = createMockStorage()
    const sessionStorage = createMockStorage()
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage, sessionStorage },
      configurable: true,
      writable: true,
    })

    persistSession({ token: 'def' }, false)

    expect(sessionStorage.getItem(USER_SESSION_KEY)).toBe(JSON.stringify({ token: 'def' }))
    expect(localStorage.getItem(USER_SESSION_KEY)).toBeNull()
  })

  it('restores localStorage session first for backward compatibility', () => {
    const localStorage = createMockStorage({
      [USER_SESSION_KEY]: JSON.stringify({ token: 'local-token' }),
    })
    const sessionStorage = createMockStorage({
      [USER_SESSION_KEY]: JSON.stringify({ token: 'session-token' }),
    })
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage, sessionStorage },
      configurable: true,
      writable: true,
    })

    const restored = getStoredSession<{ token: string }>()

    expect(restored).toEqual({
      session: { token: 'local-token' },
      storageType: 'local',
    })
  })

  it('falls back to sessionStorage and clears malformed localStorage data', () => {
    const localStorage = createMockStorage({
      [USER_SESSION_KEY]: '{bad json',
    })
    const sessionStorage = createMockStorage({
      [USER_SESSION_KEY]: JSON.stringify({ token: 'session-token' }),
    })
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage, sessionStorage },
      configurable: true,
      writable: true,
    })

    const restored = getStoredSession<{ token: string }>()

    expect(localStorage.getItem(USER_SESSION_KEY)).toBeNull()
    expect(restored).toEqual({
      session: { token: 'session-token' },
      storageType: 'session',
    })
  })

  it('clears user_session from both storages', () => {
    const localStorage = createMockStorage({
      [USER_SESSION_KEY]: JSON.stringify({ token: 'local-token' }),
    })
    const sessionStorage = createMockStorage({
      [USER_SESSION_KEY]: JSON.stringify({ token: 'session-token' }),
    })
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage, sessionStorage },
      configurable: true,
      writable: true,
    })

    clearStoredSession()

    expect(localStorage.getItem(USER_SESSION_KEY)).toBeNull()
    expect(sessionStorage.getItem(USER_SESSION_KEY)).toBeNull()
  })
})
