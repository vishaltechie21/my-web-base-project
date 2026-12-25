import { useEffect, useMemo, useState } from 'react'
import { AuthContext } from './auth-context'
import type { AuthContextValue } from './auth-context'
import { API_BASE_URL, fetchWithTimeout } from '@core/http/api'
import { clearStoredSession, getStoredSession, persistSession, type SessionStorageType } from './sessionPersistence'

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

  useEffect(() => {
    let isMounted = true
    let sessionStorageType: SessionStorageType | null = null

    async function init() {
      try {
        const storedSession = getStoredSession<UnifiedSession>()
        const savedSession = storedSession?.session
        sessionStorageType = storedSession?.storageType ?? null

        if (savedSession?.token) {
          try {
            const response = await fetchWithTimeout(`${API_BASE_URL}/api/auth/session`, {
              headers: {
                'Authorization': 'Bearer ' + savedSession.token
              }
            }, 6000)

            if (response.status === 403 || response.status === 401) {
              clearStoredSession()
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
                  persistSession(validSession, sessionStorageType === 'local')
                }
              } else {
                clearStoredSession()
                if (isMounted) setSession(null)
              }
            } else {
              // Any other status — a 5xx, a proxy's 502, an API that is
              // restarting — means we could not VERIFY the session, not that
              // it is invalid. Keep it. The 401/403 branch above is the only
              // definitive answer that it is dead, and the periodic check
              // further down re-checks every 30s.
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
        clearStoredSession()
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
  useEffect(() => {
    if (!session?.token) return

    const intervalId = setInterval(async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/session`, {
          headers: {
            'Authorization': 'Bearer ' + session.token
          }
        })

        if (response.status === 403 || response.status === 401) {
          setSession(null)
          clearStoredSession()
          window.dispatchEvent(new CustomEvent('sessionUpdated'))
        }
      } catch (_e) {
        void _e
      }
    }, 30000)

    return () => clearInterval(intervalId)
  }, [session?.token])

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

    const events = ['mousedown', 'keydown', 'touchstart'] as const
    events.forEach(event => {
      window.addEventListener(event, handleActivity as EventListener, { passive: true })
    })

    return () => {
      clearTimeout(activityTimer)
      events.forEach(event => {
        window.removeEventListener(event, handleActivity as EventListener)
      })
    }
  }, [session?.token])

  useEffect(() => {
    const handleAuthError = (event: Event) => {
      const customEvent = event as CustomEvent
      const { status, message } = customEvent.detail || {}
      if (status === 403 || message?.includes('revoked')) {
        setSession(null)
        clearStoredSession()
        window.dispatchEvent(new CustomEvent('sessionUpdated'))
      }
    }

    window.addEventListener('authError', handleAuthError)
    return () => window.removeEventListener('authError', handleAuthError)
  }, [])

  // Detect revoked sessions on any 403 response
  useEffect(() => {
    const originalFetch = window.fetch
    window.fetch = async function (...args) {
      // FIX: errors are no longer swallowed + request is no longer re-sent
      const response = await originalFetch.apply(this, args)
      if (response.status === 403) {
        const clone = response.clone()
        try {
          const data = await clone.json()
          if (data.error?.includes('revoked')) {
            setSession(null)
            clearStoredSession()
            window.dispatchEvent(new CustomEvent('sessionUpdated'))
          }
        } catch (_e) {
          void _e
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
      async signInWithPassword({ email, password, rememberMe }: { email: string; password: string; rememberMe: boolean }) {
        try {
          let clientIp: string | null = null;
          const clientCity: string | null = null;
          const clientCountry: string | null = null;

          // Fast non-blocking IP lookup with short timeout (server detects IP as fallback)
          try {
            const controller = new AbortController()
            const timer = setTimeout(() => controller.abort(), 400)
            const ipResponse = await fetch('https://api4.ipify.org?format=json', { signal: controller.signal })
            clearTimeout(timer)
            if (ipResponse.ok) {
              const ipData = await ipResponse.json()
              clientIp = ipData.ip
            }
          } catch {
            // Server fallback via getClientIp handles private/public detection
          }

          const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email,
              password,
              clientIp,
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

          setSession(newSession)
          persistSession(newSession, rememberMe)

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
        clearStoredSession()
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('sessionUpdated'))
        }, 0)
      },
    }
  }, [session, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}