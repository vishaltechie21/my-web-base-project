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
      // Try to load custom session first
      const savedSession = localStorage.getItem('user_session')
      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession) as CustomSession
          setCustomSession(parsed)
          setLoading(false)
          return
        } catch (e) {
          localStorage.removeItem('user_session')
        }
      }

      // Fall back to Supabase session
      const { data } = await supabase.auth.getSession()
      if (!isMounted) return
      setSession(data.session)
      setUser(data.session?.user ?? null)
      setLoading(false)
    }

    init()

    // Listen for Supabase auth changes (for admin users)
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
      setUser(newSession?.user ?? null)
      // Clear custom session if it exists
      if (!newSession) {
        setCustomSession(null)
      }
    })

    return () => {
      isMounted = false
      listener.subscription.unsubscribe()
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

          // For administrator, use Supabase auth
          if (userData.role === 'administrator') {
            const { error } = await supabase.auth.signInWithPassword({ email, password })
            if (error) return { error: error.message }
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
        await supabase.auth.signOut()
      },
    }
  }, [session, user, loading, customSession])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

