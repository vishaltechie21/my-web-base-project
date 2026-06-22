import { useEffect, useMemo, useState } from 'react'
import { AuthContext } from './auth-context'
import type { AuthContextValue } from './auth-context'
import { requestNotificationPermission, removeFcmToken } from '../../notifications/firebase'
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
  session_id?: string | null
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

            // Handle session revoked (403) or other auth errors
            if (response.status === 403) {
              localStorage.removeItem('user_session')
              if (isMounted) setSession(null)
              return
            }

            if (response.ok) {
              const data = await response.json()
              if (data.success) {
                const validSession: UnifiedSession = {
                  ...data.user,
                  token: parsed.token,
                  session_id: parsed.session_id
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

  // Background "Cron Job" for session validation
  useEffect(() => {
    if (!session?.token) return

    // Check every 30 seconds
    const intervalId = setInterval(async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/session`, {
          headers: {
            'Authorization': `Bearer ${session.token}`
          }
        })

        if (response.status === 403 || response.status === 401) {
          setSession(null)
          localStorage.removeItem('user_session')
          window.dispatchEvent(new CustomEvent('sessionUpdated'))
        }
      } catch (_e) {
        // Silent fail on network errors during background check
      }
    }, 30000)

    return () => clearInterval(intervalId)
  }, [session?.token])

  // Track user activity and update last_activity_at
  // CRITICAL: Only genuine user interactions should update last_activity_at
  // Background API calls, polling, heartbeats must NOT update activity
  useEffect(() => {
    if (!session?.token) return

    let activityTimer: ReturnType<typeof setTimeout>
    let lastActivityUpdate = 0
    const ACTIVITY_THROTTLE = 60000 // Update backend max once every 60 seconds (1 minute)
    const INACTIVITY_TIMEOUT = 60 * 60 * 1000 // 60 minutes (must match server setting)

    const updateActivity = async () => {
      const now = Date.now()
      // Throttle: prevent rapid-fire updates
      if (now - lastActivityUpdate < ACTIVITY_THROTTLE) {
        return
      }
      
      lastActivityUpdate = now
      
      try {
        await fetch(`${API_BASE_URL}/api/auth/activity`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.token}`,
            'Content-Type': 'application/json'
          }
        })
      } catch (err) {
        console.error('Failed to update activity:', err)
      }
    }

    const handleActivity = () => {
      clearTimeout(activityTimer)
      // Update immediately on activity, but throttled
      activityTimer = setTimeout(updateActivity, 100)
    }

    // Listen to ONLY genuine INTENTIONAL user interaction events
    // NOTE: We removed 'scroll' because it can be triggered by:
    // - Console logs auto-scrolling
    // - Page content updating
    // - Dev tools interactions
    // Only mouse clicks, key presses, and touch are considered genuine activity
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

  // Listen for session revocation events from the backend
  useEffect(() => {
    const handleAuthError = (event: Event) => {
      const customEvent = event as CustomEvent
      const { status, message } = customEvent.detail || {}
      if (status === 403 || message?.includes('revoked')) {
        setSession(null)
        localStorage.removeItem('user_session')
        window.dispatchEvent(new CustomEvent('sessionUpdated'))
      }
    }

    window.addEventListener('authError', handleAuthError)
    return () => window.removeEventListener('authError', handleAuthError)
  }, [])

  // Global fetch interceptor to catch 403 errors
  useEffect(() => {
    const originalFetch = window.fetch
    window.fetch = async function (...args) {
      try {
        const response = await originalFetch.apply(this, args)
        // If it's a 403 with "revoked" message, trigger logout
        if (response.status === 403) {
          const clone = response.clone()
          try {
            const data = await clone.json()
            if (data.error?.includes('revoked')) {
              console.log('🔴 Session revoked via API, logging out...')
              setSession(null)
              localStorage.removeItem('user_session')
              window.dispatchEvent(new CustomEvent('sessionUpdated'))
            }
          } catch (_e) {
            // Ignore JSON parse errors
          }
        }
        return response
      } catch (_error) {
        return originalFetch.apply(this, args)
      }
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
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        try {
          // Attempt to get public IPv4 and geo info for better session tracking
          let clientIp = null;
          let clientCity = null;
          let clientCountry = null;
          
          try {
            // Force IPv4 specifically (more recognizable and better for geo-mapping)
            const ipResponse = await fetch('https://api4.ipify.org?format=json');
            if (ipResponse.ok) {
              const ipData = await ipResponse.json();
              clientIp = ipData.ip;
              
              // Use that IPv4 to get accurate geo info
              const geoResponse = await fetch(`https://ipapi.co/${clientIp}/json/`);
              if (geoResponse.ok) {
                const geoData = await geoResponse.json();
                clientCity = geoData.city;
                clientCountry = geoData.country_name || geoData.country;
              }
            } else {
              // Fallback to general ipify if api4 is blocked
              const fallbackIpResponse = await fetch('https://api.ipify.org?format=json');
              if (fallbackIpResponse.ok) {
                const fallbackIpData = await fallbackIpResponse.json();
                clientIp = fallbackIpData.ip;
                
                const geoResponse = await fetch(`https://ipapi.co/${clientIp}/json/`);
                if (geoResponse.ok) {
                  const geoData = await geoResponse.json();
                  clientCity = geoData.city;
                  clientCountry = geoData.country_name || geoData.country;
                }
              }
            }
          } catch (e) {
            console.log('IPv4 detection failed, falling back to default geo lookup:', e);
            try {
              const geoResponse = await fetch('https://ipapi.co/json/');
              if (geoResponse.ok) {
                const geoData = await geoResponse.json();
                clientIp = geoData.ip;
                clientCity = geoData.city;
                clientCountry = geoData.country_name || geoData.country;
              }
            } catch (innerE) {
              console.log('All IP detection services failed:', innerE);
            }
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
        if (session?.user_id) {
          try {
            await removeFcmToken(session.user_id);
          } catch (e) {
            console.error('Failed to remove FCM token on logout:', e);
          }
        }
        if (session?.session_id && session?.token) {
          try {
            await fetch(`${API_BASE_URL}/api/auth/logout`, {
              method: 'POST',
              headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${session.token}` 
              },
              body: JSON.stringify({ sessionId: session.session_id })
            })
          } catch (e) {
            console.error('Failed to notify backend of logout:', e)
          }
        }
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
