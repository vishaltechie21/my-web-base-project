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
        const { data: auth } = await supabase.auth.getUser()
        const userId = auth.user?.id
        if (!userId) {
          setData(null)
          setLoading(false)
          return
        }
        const { data: rows, error: qErr } = await supabase
          .from('users')
          .select('*')
          .eq('id', userId)
          .limit(1)
        if (qErr) throw qErr
        setData((rows?.[0] as unknown as CrmUserProfile) ?? null)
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


