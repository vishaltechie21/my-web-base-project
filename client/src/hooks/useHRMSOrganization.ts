import { useState, useEffect } from 'react'
import { useProfile } from './useProfile'
import { supabase } from '../../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'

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
          if (savedOrgId) {
            const { data: orgData, error } = await supabase
              .from('users')
              .select('*')
              .eq('id', savedOrgId)
              .eq('role', 'organization')
              .single()
            
            if (!error && orgData) {
              setSelectedOrg(orgData as unknown as CrmUserProfile)
            } else {
              localStorage.removeItem('hrms_selected_organization_id')
              setSelectedOrg(null)
            }
          } else {
            setSelectedOrg(null)
          }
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
  }, [profile])

  // Get effective organization ID
  const organizationId = selectedOrg?.id || profile?.organization_id || profile?.id || null

  return {
    organization: selectedOrg,
    organizationId,
    loading
  }
}

