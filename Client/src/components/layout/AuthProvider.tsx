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

    // Check every 30 seconds (matches server check interval)
    const intervalId = setInterval(async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/session`, {
          headers: {
            'Authorization': `Bearer ${session.token}`
          }
        })

        if (response.status === 403 || response.status === 401) {
          console.log('🔴 Background check: Session invalid or revoked. Logging out...')
          setSession(null)
          localStorage.removeItem('user_session')
          window.dispatchEvent(new CustomEvent('sessionUpdated'))
        }
      } catch (_e) {
        // Silent fail on network errors during background check
      }
    }, 30000) // Changed from 60000 to 30000 (30 seconds)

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

    // Log initial session start
    console.log('\n═══════════════════════════════════════════════════════')
    console.log('🔐 [Auto-Logout] SESSION STARTED - Activity tracking enabled')
    console.log(`⏱️  [Auto-Logout] Inactivity timeout: ${INACTIVITY_TIMEOUT / 1000} seconds (${INACTIVITY_TIMEOUT / 60000} minutes)`)
    console.log(`⚠️  [Auto-Logout] You will be logged out after ${INACTIVITY_TIMEOUT / 60000} minutes of NO mouse click/keyboard/touch activity`)
    console.log(`💡 [Auto-Logout] Timer will start on your FIRST interaction (click, type, or touch)`)
    console.log(`🔍 [Auto-Logout] NOTE: Scrolling and console interactions do NOT count as activity`)
    console.log('═══════════════════════════════════════════════════════\n')

    const updateActivity = async () => {
      const now = Date.now()
      // Throttle: prevent rapid-fire updates
      if (now - lastActivityUpdate < ACTIVITY_THROTTLE) {
        console.log('⚡ [Auto-Logout] Activity detected but throttled (too soon since last update)')
        return
      }
      
      lastActivityUpdate = now
      const timestamp = new Date(now).toLocaleTimeString()
      console.log(`\n✅ [Auto-Logout] 🎯 USER ACTIVITY DETECTED at ${timestamp}`)
      console.log(`   Event: User interacted (mouse click, keyboard, or touch)`)
      console.log(`   Action: Updating backend to keep session alive...`)
      
      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/activity`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.token}`,
            'Content-Type': 'application/json'
          }
        })
        if (response.ok) {
          console.log(`✅ [Auto-Logout] Activity timestamp updated successfully - Session refreshed!`)
          console.log(`   Next logout check: ${new Date(now + INACTIVITY_TIMEOUT).toLocaleTimeString()}`)
        } else {
          console.error(`❌ [Auto-Logout] Failed to update activity - Server responded with ${response.status}`)
        }
      } catch (err) {
        console.error('❌ [Auto-Logout] Failed to update activity:', err)
      }
    }

    const handleActivity = (event: Event) => {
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

    // Real-time countdown display (updates every 5 seconds)
    const countdownInterval = setInterval(() => {
      if (lastActivityUpdate === 0) {
        // No activity since session started
        console.log(`⏰ [Auto-Logout] WAITING FOR FIRST ACTIVITY - Timer hasn't started yet`)
        console.log(`   💡 Click anywhere, type, or touch screen to start the timer`)
        return
      }

      const now = Date.now()
      const timeSinceLastActivity = now - lastActivityUpdate
      const timeRemaining = INACTIVITY_TIMEOUT - timeSinceLastActivity
      
      if (timeRemaining > 0) {
        const minutesRemaining = Math.floor(timeRemaining / 60000)
        const secondsRemaining = Math.floor((timeRemaining % 60000) / 1000)
        const lastActivityTime = new Date(lastActivityUpdate).toLocaleTimeString()
        
        console.log(`\n⏱️  [Auto-Logout] ⏰ COUNTDOWN UPDATE`)
        console.log(`   Last Activity: ${lastActivityTime}`)
        console.log(`   Time Since Activity: ${Math.floor(timeSinceLastActivity / 60000)}m ${Math.floor((timeSinceLastActivity % 60000) / 1000)}s`)
        console.log(`   ⏳ Time Remaining: ${minutesRemaining}m ${secondsRemaining}s`)
        console.log(`   🚨 Will AUTO-LOGOUT at: ${new Date(lastActivityUpdate + INACTIVITY_TIMEOUT).toLocaleTimeString()}`)
        console.log(`   💡 Click, type, or touch to stay logged in (scrolling doesn't count)\n`)
      } else {
        const overdueSeconds = Math.floor(Math.abs(timeRemaining) / 1000)
        console.log(`\n🚨🚨🚨 [Auto-Logout] ⏰ SESSION EXPIRED! 🚨🚨🚨`)
        console.log(`   Overdue by: ${overdueSeconds}s`)
        console.log(`   Status: Waiting for server to detect and revoke session...`)
        console.log(`   Expected: Server checks every 30 seconds`)
        console.log(`   If not logged out soon, check server logs!\n`)
      }
    }, 5000) // Update every 5 seconds for real-time monitoring

    return () => {
      clearTimeout(activityTimer)
      clearInterval(countdownInterval)
      events.forEach(event => {
        window.removeEventListener(event, handleActivity as EventListener)
      })
      console.log('🔓 [Auto-Logout] Activity tracking stopped')
    }
  }, [session?.token])

  // Listen for session revocation events from the backend
  useEffect(() => {
    const handleAuthError = (event: Event) => {
      const customEvent = event as CustomEvent
      const { status, message } = customEvent.detail || {}
      if (status === 403 || message?.includes('revoked')) {
        console.log('🔴 Session revoked, logging out...')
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
