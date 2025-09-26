import { useEffect, useState } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'

export function useProfile() {
  const [data, setData] = useState<CrmUserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        setLoading(true)
        
        // First try to get custom session for non-admin users
        const savedSession = localStorage.getItem('user_session')
        let userId: string | null = null
        
        if (savedSession) {
          try {
            const parsed = JSON.parse(savedSession)
            userId = parsed.user_id
          } catch (e) {
            localStorage.removeItem('user_session')
          }
        }

        // If no custom session, try Supabase auth
        if (!userId) {
          const { data: auth } = await supabase.auth.getUser()
          userId = auth.user?.id
        }

        if (!userId) {
          setData(null)
          setLoading(false)
          return
        }

        // Get user profile from database
        const { data: rows, error: qErr } = await supabase
          .from('users')
          .select('*')
          .eq('id', userId)
          .limit(1)
        if (qErr) throw qErr
        
        const profile = (rows?.[0] as unknown as CrmUserProfile) ?? null
        console.log('Current user profile:', profile) // Debug log
        setData(profile)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load profile')
      } finally {
        if (mounted) setLoading(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [])

  return { data, loading, error }
}


