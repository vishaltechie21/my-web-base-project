import { useState, useEffect } from 'react'
import { useProfile } from './useProfile'
import { supabase } from '@core/supabase/client'
import type { CrmUserProfile } from '@shared/types/user'

/**
 * Hook to get the effective organization for HRMS views
 * For administrators, returns the selected organization from localStorage
 * For others, returns their organization_id
 */
export function useHRMSOrganization() {
  const { data: profile } = useProfile()
  const [selectedOrg, setSelectedOrg] = useState<CrmUserProfile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!profile) {
      setLoading(false)
      return
    }

    const loadOrganization = async () => {
      setLoading(true)
      try {
        if (profile.role === 'administrator') {
          // For administrators, check localStorage for selected organization
          const savedOrgId = localStorage.getItem('hrms_selected_organization_id')
          let loadedOrg: CrmUserProfile | null = null

          if (savedOrgId) {
            const { data: orgData, error } = await supabase
              .from('users')
              .select('*')
              .eq('id', savedOrgId)
              .eq('role', 'organization')
              .maybeSingle()
            
            if (!error && orgData) {
              loadedOrg = orgData as unknown as CrmUserProfile
            } else {
              localStorage.removeItem('hrms_selected_organization_id')
            }
          }

          // If no organization is loaded from saved session, try to auto-select the first one
          if (!loadedOrg) {
            const { data: orgs, error } = await supabase
              .from('users')
              .select('*')
              .eq('role', 'organization')
              .order('created_at', { ascending: true })

            if (!error && orgs && orgs.length > 0) {
              loadedOrg = orgs[0] as unknown as CrmUserProfile
              localStorage.setItem('hrms_selected_organization_id', loadedOrg.id)
            }
          }

          setSelectedOrg(loadedOrg)
        } else if (profile.role === 'organization') {
          // Organization users use their own profile
          setSelectedOrg(profile)
        } else if (profile.organization_id) {
          // Other roles use their organization_id
          const { data: orgData, error } = await supabase
            .from('users')
            .select('*')
            .eq('id', profile.organization_id)
            .eq('role', 'organization')
            .single()
          
          if (!error && orgData) {
            setSelectedOrg(orgData as unknown as CrmUserProfile)
          } else {
            setSelectedOrg(null)
          }
        } else {
          setSelectedOrg(null)
        }
      } catch (error) {
        console.error('Error loading HRMS organization:', error)
        setSelectedOrg(null)
      } finally {
        setLoading(false)
      }
    }

    loadOrganization()

    const handleOrgChange = () => {
      void loadOrganization()
    }

    window.addEventListener('hrmsOrgChanged', handleOrgChange)
    return () => {
      window.removeEventListener('hrmsOrgChanged', handleOrgChange)
    }
  }, [profile])

  // Get effective organization ID
  const organizationId = selectedOrg?.id || (profile?.role !== 'administrator' ? profile?.organization_id || profile?.id : null) || null

  return {
    organization: selectedOrg,
    organizationId,
    loading
  }
}


