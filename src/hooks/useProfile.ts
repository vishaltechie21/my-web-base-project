import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'

export function useProfile() {
  const [data, setData] = useState<CrmUserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadProfile = useCallback(async () => {
    try {
      setLoading(true)

      // Get user ID from unified session
      const savedSession = localStorage.getItem('user_session')
      let userId: string | null = null

      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession)
          userId = parsed.user_id
        } catch (e) {
          console.error('Error parsing session:', e)
          localStorage.removeItem('user_session')
        }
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

      if (qErr) {
        console.error('Database error:', qErr)
        throw qErr
      }

      const profile = (rows?.[0] as unknown as CrmUserProfile) ?? null

      // If user doesn't have organization_token but has organization_id, fetch it from organization
      if (profile && !profile.organization_token && profile.organization_id) {
        console.log('🔍 User has no organization_token, fetching from organization...');
        const { data: orgData, error: orgErr } = await supabase
          .from('users')
          .select('organization_token')
          .eq('id', profile.organization_id)
          .eq('role', 'organization')
          .single();

        if (!orgErr && orgData?.organization_token) {
          console.log('✅ Found organization token:', orgData.organization_token);
          profile.organization_token_inherited = orgData.organization_token;
        } else {
          console.log('❌ Could not fetch organization token:', orgErr);
        }
      }

      console.log('Current user profile:', profile) // Debug log
      setData(profile)
    } catch (e) {
      console.error('Profile loading error:', e)
      setError(e instanceof Error ? e.message : 'Failed to load profile')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let mounted = true

    // Load profile on mount
    loadProfile()

    // Listen for session changes via custom event
    const handleSessionChange = () => {
      if (mounted) {
        loadProfile()
      }
    }

    // Listen for localStorage changes (cross-tab)
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'user_session' && mounted) {
        loadProfile()
      }
    }

    // Listen for custom session update event
    window.addEventListener('sessionUpdated', handleSessionChange)
    window.addEventListener('storage', handleStorageChange)

    return () => {
      mounted = false
      window.removeEventListener('sessionUpdated', handleSessionChange)
      window.removeEventListener('storage', handleStorageChange)
    }
  }, [loadProfile])

  return { data, loading, error }
}