import { useEffect, useMemo, useState } from 'react'
import { AuthContext } from './auth-context.tsx'
import type { AuthContextValue } from './auth-context.tsx'
import { requestNotificationPermission } from '../../notifications/firebase'
import { API_BASE_URL } from '../../api'

// Unified session type for all users
type UnifiedSession = {
  user_id: string
  email: string
  role: string
  name: string
  status: string
  permissions?: string[]
  token?: string
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<UnifiedSession | null>(null)
  const [loading, setLoading] = useState(true)

  // Load initial auth state
  useEffect(() => {
    let isMounted = true

    async function init() {
      try {
        // Check for saved session in localStorage
        const savedSession = localStorage.getItem('user_session')

        if (savedSession) {
          try {
            const parsed = JSON.parse(savedSession) as UnifiedSession
            
            if (!parsed.token) {
              localStorage.removeItem('user_session')
              if (isMounted) setSession(null)
              return
            }

            // Validate session via backend
            const response = await fetch(`${API_BASE_URL}/api/auth/session`, {
              headers: {
                'Authorization': `Bearer ${parsed.token}`
              }
            })

            if (response.ok) {
              const data = await response.json()
              if (data.success) {
                const validSession: UnifiedSession = {
                  ...data.user,
                  token: parsed.token
                }
                if (isMounted) {
                  setSession(validSession)
                  localStorage.setItem('user_session', JSON.stringify(validSession))
                }
              } else {
                localStorage.removeItem('user_session')
                if (isMounted) setSession(null)
              }
            } else {
              localStorage.removeItem('user_session')
              if (isMounted) setSession(null)
            }
          } catch (e) {
            console.error('Error parsing saved session:', e)
            localStorage.removeItem('user_session')
            if (isMounted) setSession(null)
          }
        }
      } catch (e) {
        console.error('Error initializing auth:', e)
        localStorage.removeItem('user_session')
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

  // Initialize notifications when user is validated
  useEffect(() => {
    const initializeNotifications = async () => {
      if (session?.user_id && !loading) {
        try {
          await requestNotificationPermission(session.user_id as string)
        } catch (error) {
          console.error('❌ Failed to initialize notifications:', error)
        }
      }
    }

    initializeNotifications()
  }, [session?.user_id, loading])

  const value = useMemo<AuthContextValue>(() => {
    const isAuthenticated = !!session
    const currentRole = session?.role ?? null

    const userValue = session ? {
      id: session.user_id,
      email: session.email,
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
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        try {
          const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
          })

          const data = await response.json()

          if (!response.ok || !data.success) {
            return { error: data.error || 'Login failed' }
          }

          const newSession: UnifiedSession = {
            ...data.user,
            token: data.token
          }

          setSession(newSession)
          localStorage.setItem('user_session', JSON.stringify(newSession))

          // Dispatch custom event to notify components of session update
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent('sessionUpdated'))
          }, 0)

          return { role: data.user.role }
        } catch (err) {
          console.error('Login error:', err)
          return { error: 'Login failed. Please try again.' }
        }
      },
      async signOut() {
        setSession(null)
        localStorage.removeItem('user_session')
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('sessionUpdated'))
        }, 0)
      },
    }
  }, [session, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

}