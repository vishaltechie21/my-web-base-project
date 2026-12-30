import { useState, useEffect } from 'react'
import { useProfile } from './useProfile'
import { SessionContextApi } from '@core/auth/sessionContextService'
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
            loadedOrg = await SessionContextApi.getOrganizationProfile(savedOrgId).catch(() => null)
            if (!loadedOrg) {
              localStorage.removeItem('hrms_selected_organization_id')
            }
          }

          // If no organization is loaded from saved session, try to auto-select the first one
          if (!loadedOrg) {
            const [first] = await SessionContextApi.listOrganizationsSummary()
            if (first) {
              loadedOrg = await SessionContextApi.getOrganizationProfile(first.id)
              localStorage.setItem('hrms_selected_organization_id', first.id)
            }
          }

          setSelectedOrg(loadedOrg)
        } else if (profile.role === 'organization') {
          // Organization users use their own profile
          setSelectedOrg(profile)
        } else if (profile.organization_id) {
          // Other roles use their organization_id
          setSelectedOrg(await SessionContextApi.getOrganizationProfile(profile.organization_id))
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


