import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@core/auth/auth-context'
import { useProfile } from '@shared/hooks/useProfile'
import { supabase } from '@core/supabase/client'
import { clearActiveTabSession, getStoredSession } from '@core/auth/sessionPersistence'
import Loader from '@shared/components/Loader'

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuth()
  const { data: profile, loading: profileLoading } = useProfile()
  const [checkingOrg, setCheckingOrg] = useState(false)
  const [orgSuspended, setOrgSuspended] = useState(false)

  // Check organization status for managers and agents
  useEffect(() => {
    async function checkOrganizationStatus() {
      if (!profile || profileLoading) {
        return
      }

      // Only check for managers and agents
      if ((profile.role === 'manager' || profile.role === 'agent') && profile.organization_id) {
        setCheckingOrg(true)
        try {
          const { data: orgData, error: orgError } = await supabase
            .from('users')
            .select('status')
            .eq('id', profile.organization_id)
            .eq('role', 'organization')
            .single()

          if (!orgError && orgData && orgData.status === 'suspended') {
            setOrgSuspended(true)
            // Clear session and redirect to login
            clearActiveTabSession(getStoredSession()?.storageType ?? null)
            window.dispatchEvent(new CustomEvent('sessionUpdated'))
          }
        } catch (error) {
          console.error('Error checking organization status:', error)
        } finally {
          setCheckingOrg(false)
        }
      }
    }

    checkOrganizationStatus()
  }, [profile, profileLoading])

  if ((loading && !isAuthenticated) || (!profile && profileLoading)) {
    return <Loader label="Loading session..." fullScreen />
  }

  if (!isAuthenticated || orgSuspended) {
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}
