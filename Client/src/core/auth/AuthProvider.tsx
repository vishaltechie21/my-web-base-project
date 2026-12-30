import { useEffect, useMemo, useRef, useState } from 'react'
import { AuthContext } from './auth-context'
import type { AuthContextValue } from './auth-context'
import { API_BASE_URL, fetchWithTimeout } from '@core/http/api'
import { invalidateAuthorizationBundleCache } from './authorizationService'
import { getClientIp } from './clientIp'
import { useVisibleInterval } from '@shared/hooks/useVisibleInterval'
import { clearActiveTabSession, getStoredSession, isStoredTokenExpired, persistSession, type SessionStorageType } from './sessionPersistence'

/**
 * Only an idle page depends on this check: any API call made with a revoked
 * session is already answered with a 403 that signs the user out.
 */
const SESSION_CHECK_MS = 2 * 60 * 1000

const SESSION_INVALID_PATTERN = /revoked|invalid or expired|token expired|jwt expired|account is|account_frozen/i

async function isDefinitiveSessionRejection(response: Response): Promise<boolean> {
  if (response.status === 401) return true
  if (response.status !== 403) return false
  try {
    const data = await response.clone().json()
    const message = `${data?.error ?? ''} ${data?.message ?? ''}`
    return SESSION_INVALID_PATTERN.test(message)
  } catch {
    return false
  }
}

function getRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  return input.url
}

// Unified session type for all users
type UnifiedSession = {
  user_id: string
  email: string
  role: string
  name: string
  status: string
  permissions?: string[]
  token?: string
  session_id?: string | null
}

function getInitialSession(): UnifiedSession | null {
  return getStoredSession<UnifiedSession>()?.session ?? null
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<UnifiedSession | null>(getInitialSession)
  const [loading, setLoading] = useState<boolean>(() => !getInitialSession())
  const storageTypeRef = useRef<SessionStorageType | null>(
    getStoredSession<UnifiedSession>()?.storageType ?? null,
  )

  useEffect(() => {
    let isMounted = true

    async function init() {
      try {
        const storedSession = getStoredSession<UnifiedSession>()
        const savedSession = storedSession?.session
        storageTypeRef.current = storedSession?.storageType ?? null

        if (savedSession?.token) {
          try {
            const response = await fetchWithTimeout(`${API_BASE_URL}/api/auth/session`, {
              headers: {
                'Authorization': 'Bearer ' + savedSession.token
              }
            }, 6000)

            if (await isDefinitiveSessionRejection(response)) {
              clearActiveTabSession(storageTypeRef.current)
              storageTypeRef.current = null
              if (isMounted) setSession(null)
              return
            }

            if (response.ok) {
              const data = await response.json()
              if (data.success) {
                const validSession: UnifiedSession = {
                  ...data.user,
                  token: savedSession.token,
                  session_id: savedSession.session_id
                }
                if (isMounted) {
                  setSession(validSession)
                  const currentStorage = storageTypeRef.current
                  storageTypeRef.current = persistSession(
                    validSession,
                    currentStorage === 'local',
                    { isolateTab: currentStorage === 'session' },
                  )
                }
              } else if (isStoredTokenExpired()) {
                clearActiveTabSession(storageTypeRef.current)
                storageTypeRef.current = null
                if (isMounted) setSession(null)
              } else if (isMounted) {
                setSession(savedSession)
              }
            } else {
              // Any other status — a 5xx, a proxy's 502, an API that is
              // restarting — means we could not VERIFY the session, not that
              // it is invalid. Keep it. The 401/403 branch above is the only
              // definitive answer that it is dead, and the periodic check
              // further down re-checks every two minutes.
              //
              // Clearing here was the real auto-logout: any API hiccup during
              // a page load silently deleted a perfectly good session.
              if (isMounted) setSession(savedSession)
            }
          } catch (_e) {
            void _e
            // Network error: the API is down, restarting, or the machine is
            // offline. Same reasoning — being unable to ask is not an answer.
            if (isMounted) setSession(savedSession)
          }
        }
      } catch (_e) {
        void _e
        clearActiveTabSession(storageTypeRef.current)
        storageTypeRef.current = null
        if (isMounted) setSession(null)
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    init()

    return () => {
      isMounted = false
    }
  }, [])

  // Periodic session validation
  const checkSession = async () => {
    if (!session?.token) return
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/session`, {
        headers: {
          'Authorization': 'Bearer ' + session.token
        }
      })

      if (await isDefinitiveSessionRejection(response)) {
        setSession(null)
        clearActiveTabSession(storageTypeRef.current)
        storageTypeRef.current = null
        window.dispatchEvent(new CustomEvent('sessionUpdated'))
      }
    } catch (_e) {
      void _e
    }
  }
  useVisibleInterval(() => void checkSession(), SESSION_CHECK_MS, Boolean(session?.token))

  // Activity tracking
  useEffect(() => {
    if (!session?.token) return

    let activityTimer: ReturnType<typeof setTimeout>
    let lastActivityUpdate = 0
    const ACTIVITY_THROTTLE = 60000

    const updateActivity = async () => {
      const now = Date.now()
      if (now - lastActivityUpdate < ACTIVITY_THROTTLE) {
        return
      }

      lastActivityUpdate = now

      try {
        await fetch(`${API_BASE_URL}/api/auth/activity`, {
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ' + session.token,
            'Content-Type': 'application/json'
          }
        })
      } catch (_err) {
        void _err
      }
    }

    const handleActivity = () => {
      clearTimeout(activityTimer)
      activityTimer = setTimeout(updateActivity, 100)
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleActivity()
      }
    }

    const events = ['mousedown', 'keydown', 'touchstart'] as const
    events.forEach(event => {
      window.addEventListener(event, handleActivity as EventListener, { passive: true })
    })
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      clearTimeout(activityTimer)
      events.forEach(event => {
        window.removeEventListener(event, handleActivity as EventListener)
      })
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [session?.token])

  useEffect(() => {
    const handleAuthError = (event: Event) => {
      const customEvent = event as CustomEvent
      const { status, message } = customEvent.detail || {}
      const isSessionFailure =
        status === 401 ||
        (typeof message === 'string' && /revoked|invalid or expired|token expired|jwt expired/i.test(message))
      if (isSessionFailure) {
        setSession(null)
        clearActiveTabSession(storageTypeRef.current)
        storageTypeRef.current = null
        window.dispatchEvent(new CustomEvent('sessionUpdated'))
      }
    }

    window.addEventListener('authError', handleAuthError)
    return () => window.removeEventListener('authError', handleAuthError)
  }, [])

  // Detect revoked or expired sessions on backend 403 responses (ignore generic permission 403s)
  useEffect(() => {
    const originalFetch = window.fetch
    window.fetch = async function (...args) {
      // FIX: errors are no longer swallowed + request is no longer re-sent
      const response = await originalFetch.apply(this, args)
      if (response.status === 403) {
        const requestUrl = args[0] ? getRequestUrl(args[0]) : ''
        const isBackendRequest =
          requestUrl.startsWith(API_BASE_URL) || requestUrl.startsWith('/api/')
        if (isBackendRequest) {
          const clone = response.clone()
          try {
            const data = await clone.json()
            const errText = `${data?.error ?? ''} ${data?.message ?? ''}`
            if (/revoked|invalid or expired token/i.test(errText)) {
              setSession(null)
              clearActiveTabSession(storageTypeRef.current)
              storageTypeRef.current = null
              window.dispatchEvent(new CustomEvent('sessionUpdated'))
            }
          } catch (_e) {
            void _e
          }
        }
      }
      return response
    }

    return () => {
      window.fetch = originalFetch
    }
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    const isAuthenticated = !!session
    const currentRole = session?.role ?? null

    const userValue = session ? {
      id: session.user_id,
      email: session.email,
      sessionId: session.session_id,
      user_metadata: {
        name: session.name,
        role: session.role
      }
    } : null

    return {
      session: userValue ? { user: userValue } : null,
      user: userValue,
      loading,
      isAuthenticated,
      currentRole,
      async signInWithPassword({ email, password, rememberMe, isolateTab }: { email: string; password: string; rememberMe: boolean; isolateTab?: boolean }) {
        try {
          const clientCity: string | null = null;
          const clientCountry: string | null = null;

          const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email,
              password,
              clientIp: getClientIp(),
              clientCity,
              clientCountry
            })
          })

          const data = await response.json()

          if (!response.ok || !data.success) {
            return { error: data.error || 'Login failed' }
          }

          const newSession: UnifiedSession = {
            ...data.user,
            token: data.token,
            session_id: data.sessionId
          }

          // What the last user of this tab was allowed to do says nothing about this one.
          invalidateAuthorizationBundleCache()
          setSession(newSession)
          storageTypeRef.current = persistSession(newSession, rememberMe, { isolateTab })

          // Notify components of session update
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent('sessionUpdated'))
          }, 0)

          return { role: data.user.role }
        } catch (_err) {
          void _err
          return { error: 'Login failed. Please try again.' }
        }
      },
      async signOut() {
        if (session?.session_id && session?.token) {
          try {
            await fetch(`${API_BASE_URL}/api/auth/logout`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + session.token
              },
              body: JSON.stringify({ sessionId: session.session_id })
            })
          } catch (_e) {
            void _e
          }
        }
        setSession(null)
        clearActiveTabSession(storageTypeRef.current)
        storageTypeRef.current = null
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('sessionUpdated'))
        }, 0)
      },
    }
  }, [session, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}