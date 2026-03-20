import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../../../supabase/lib/supabase'
import { AuthContext } from './auth-context.tsx'
import type { AuthContextValue } from './auth-context.tsx'
import { verifyPassword } from '../../utils/hash'
import { requestNotificationPermission } from '../../notifications/firebase'

// Unified session type for all users
type UnifiedSession = {
  user_id: string
  email: string
  role: string
  name: string
  status: string
  permissions?: string[]
}

// Helper function to check if organization is suspended
async function isOrganizationSuspended(organizationId: string | null): Promise<boolean> {
  if (!organizationId) {
    return false
  }

  try {
    const { data: orgData, error: orgError } = await supabase
      .from('users')
      .select('status')
      .eq('id', organizationId)
      .eq('role', 'organization')
      .single()

    if (orgError || !orgData) {
      return false
    }

    return orgData.status === 'suspended'
  } catch (error) {
    console.error('Error checking organization status:', error)
    return false
  }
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

            // Validate session by checking if user still exists in database
            const { data: userData, error: userError } = await supabase
              .from('users')
              .select('id, email, name, role, status, permissions, organization_id')
              .eq('id', parsed.user_id)
              .eq('email', parsed.email)
              .single()

            if (userError || !userData) {
              // User not found or invalid - clear session
              console.warn('User not found in database, clearing session')
              localStorage.removeItem('user_session')
              if (isMounted) {
                setSession(null)
              }
            } else if (userData.status !== 'active') {
              // User is inactive - clear session
              console.warn('User is inactive, clearing session')
              localStorage.removeItem('user_session')
              if (isMounted) {
                setSession(null)
              }
            } else {
              // Check if organization is suspended for managers and agents
              if ((userData.role === 'manager' || userData.role === 'agent') && userData.organization_id) {
                const orgSuspended = await isOrganizationSuspended(userData.organization_id)
                if (orgSuspended) {
                  // Organization is suspended - clear session
                  console.warn('Organization is suspended, clearing session')
                  localStorage.removeItem('user_session')
                  if (isMounted) {
                    setSession(null)
                  }
                  return
                }
              }

              // Valid session - update with fresh data
              const validSession: UnifiedSession = {
                user_id: userData.id,
                email: userData.email,
                role: userData.role,
                name: userData.name,
                status: userData.status,
                permissions: userData.permissions || []
              }

              if (isMounted) {
                setSession(validSession)
                // Update localStorage with fresh data
                localStorage.setItem('user_session', JSON.stringify(validSession))
                // Dispatch custom event to notify components of session update
                setTimeout(() => {
                  window.dispatchEvent(new CustomEvent('sessionUpdated'))
                }, 0)
              }
            }
          } catch (e) {
            console.error('Error parsing saved session:', e)
            localStorage.removeItem('user_session')
            if (isMounted) {
              setSession(null)
            }
          }
        }
      } catch (e) {
        console.error('Error initializing auth:', e)
        localStorage.removeItem('user_session')
        if (isMounted) {
          setSession(null)
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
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
          console.log('🔔 Initializing notifications for user:', session.user_id)
          await requestNotificationPermission(session.user_id as string)
        } catch (error) {
          console.error('❌ Failed to initialize notifications:', error)
        }
      }
    }

    initializeNotifications()
  }, [session?.user_id, loading])

  const value = useMemo<AuthContextValue>(() => {
    // Determine auth state and role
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
          // Get user from users table
          const { data: userData, error: userError } = await supabase
            .from('users')
            .select('id, email, name, password_hash, role, status, permissions, organization_id')
            .eq('email', email)
            .single()

          if (userError || !userData) {
            return { error: 'User not found' }
          }

          // Check if user is active
          if (userData.status !== 'active') {
            if (userData.status === 'suspended') {
              return { error: 'Your account has been suspended. Please contact your administrator.' }
            }
            return { error: 'Account is inactive' }
          }

          // Check if organization is suspended for managers and agents
          if ((userData.role === 'manager' || userData.role === 'agent') && userData.organization_id) {
            const orgSuspended = await isOrganizationSuspended(userData.organization_id)
            if (orgSuspended) {
              return { error: 'Your organization has been suspended. Please contact your administrator.' }
            }
          }

          // Verify password using our hash utility
          const isValid = await verifyPassword(password, userData.password_hash)

          if (!isValid) {
            return { error: 'Invalid password' }
          }

          // Create unified session for all users
          const newSession: UnifiedSession = {
            user_id: userData.id,
            email: userData.email,
            role: userData.role,
            name: userData.name,
            status: userData.status,
            permissions: userData.permissions || []
          }

          // Update state and store in localStorage
          setSession(newSession)
          localStorage.setItem('user_session', JSON.stringify(newSession))

          // Dispatch custom event to notify components of session update
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent('sessionUpdated'))
          }, 0)

          return { role: userData.role }
        } catch (err) {
          console.error('Login error:', err)
          return { error: 'Login failed. Please try again.' }
        }
      },
      async signOut() {
        setSession(null)
        localStorage.removeItem('user_session')
        // Dispatch custom event to notify components of session update
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('sessionUpdated'))
        }, 0)
      },
    }
  }, [session, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}