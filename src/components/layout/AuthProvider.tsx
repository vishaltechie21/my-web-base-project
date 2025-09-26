import { useEffect, useMemo, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../../../supabase/lib/supabase'
import { AuthContext } from './auth-context.tsx'
import type { AuthContextValue } from './auth-context.tsx'
import { verifyPassword } from '../../utils/hash'

// Type for our custom session
type CustomSession = {
  user_id: string
  email: string
  role: string
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [customSession, setCustomSession] = useState<CustomSession | null>(null)
  const [loading, setLoading] = useState(true)

  // Load initial auth state
  useEffect(() => {
    let isMounted = true

    async function init() {
      try {
        // First try to get the Supabase session
        const { data: { session: supabaseSession }, error: sessionError } = await supabase.auth.getSession()
        
        if (sessionError) {
          console.error('Session error:', sessionError)
          // Clear any corrupted session data
          localStorage.removeItem('admin_session')
          localStorage.removeItem('user_session')
        }
        
        if (supabaseSession) {
          // We have a valid Supabase session
          if (isMounted) {
            try {
              // Verify if this is an admin user
              const { data: userData, error: userError } = await supabase
                .from('users')
                .select('role')
                .eq('id', supabaseSession.user.id)
                .single()
              
              if (userError || !userData) {
                // Session exists but user not found in database - clear session
                console.warn('User not found in database, clearing session')
                await supabase.auth.signOut()
                localStorage.removeItem('admin_session')
                localStorage.removeItem('user_session')
                return
              }
              
              setSession(supabaseSession)
              setUser(supabaseSession.user)
              
              if (userData.role === 'administrator') {
                // Store admin session as backup
                const adminSession = {
                  user_id: supabaseSession.user.id,
                  email: supabaseSession.user.email,
                  role: 'administrator'
                }
                localStorage.setItem('admin_session', JSON.stringify(adminSession))
              }
            } catch (error) {
              console.error('Error verifying user session:', error)
              // Clear invalid session
              await supabase.auth.signOut()
              localStorage.removeItem('admin_session')
              localStorage.removeItem('user_session')
            }
          }
        } else {
          // No Supabase session, try custom session
          const savedSession = localStorage.getItem('user_session')
          if (savedSession) {
            try {
              const parsed = JSON.parse(savedSession) as CustomSession
              if (isMounted) {
                setCustomSession(parsed)
              }
            } catch (e) {
              localStorage.removeItem('user_session')
            }
          }
        }
      } catch (e) {
        console.error('Error initializing auth:', e)
        // Clear any corrupted data on error
        localStorage.removeItem('admin_session')
        localStorage.removeItem('user_session')
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    init()

    // Listen for Supabase auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (event === 'SIGNED_IN') {
        setSession(newSession)
        setUser(newSession?.user ?? null)
        
        // If this is an admin, store backup session
        if (newSession?.user) {
          const { data: userData } = await supabase
            .from('users')
            .select('role')
            .eq('id', newSession.user.id)
            .single()
          
          if (userData?.role === 'administrator') {
            const adminSession = {
              user_id: newSession.user.id,
              email: newSession.user.email,
              role: 'administrator'
            }
            localStorage.setItem('admin_session', JSON.stringify(adminSession))
          }
        }
      } else if (event === 'SIGNED_OUT') {
        setSession(null)
        setUser(null)
        setCustomSession(null)
        localStorage.removeItem('user_session')
        localStorage.removeItem('admin_session')
      }
    })

    return () => {
      subscription.unsubscribe()
      isMounted = false
    }
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    // Determine auth state and role
    const isAuthenticated = !!(session || customSession)
    const currentRole = session?.user ? 'administrator' : customSession?.role ?? null

    return {
      session,
      user,
      loading,
      isAuthenticated,
      currentRole,
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        try {
          // First check if user exists in users table
          const { data: userData, error: userError } = await supabase
            .from('users')
            .select('id, email, password_hash, role')
            .eq('email', email)
            .single()
          
          if (userError || !userData) {
            return { error: 'User not found' }
          }

          // For administrator, use Supabase auth with session persistence
          if (userData.role === 'administrator') {
            const { error } = await supabase.auth.signInWithPassword({
              email,
              password
            })
            if (error) return { error: error.message }
            
            // Store admin data in localStorage as backup
            const adminSession = {
              user_id: userData.id,
              email: userData.email,
              role: userData.role
            }
            localStorage.setItem('admin_session', JSON.stringify(adminSession))
            
            return { role: 'administrator' }
          }

          // For other roles, verify password using our hash utility
          const isValid = await verifyPassword(password, userData.password_hash)
          
          if (!isValid) {
            return { error: 'Invalid password' }
          }

          // Create a custom session for non-admin users
          const newCustomSession = {
            user_id: userData.id,
            email: userData.email,
            role: userData.role
          }
          
          // Update state and store in localStorage
          setCustomSession(newCustomSession)
          localStorage.setItem('user_session', JSON.stringify(newCustomSession))
          
          return { role: userData.role }
        } catch (err) {
          return { error: 'Login failed. Please try again.' }
        }
      },
      async signOut() {
        setCustomSession(null)
        localStorage.removeItem('user_session')
        localStorage.removeItem('admin_session')
        await supabase.auth.signOut()
      },
    }
  }, [session, user, loading, customSession])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

