import { supabase } from '../config/database.js'

export const DEFAULT_STATUSES: string[] = [
  'Not Contacted',
  'Attempted to Contact',
  'Contacted',
  'Dealer'
]

export const LEGACY_STATUSES: string[] = [
  'Not Contacted',
  'Attempted to Contact',
  'Contacted',
  'Unqualified',
  'Junk Lead',
  'Dealer',
  'Associate Disposition'
]

export class OrganizationLeadStatusBackendService {
  static async assertCanReadOrganizationStatuses(
    organizationId: string,
    userRole: string,
    userId: string,
    jwtOrganizationId?: string | null
  ): Promise<void> {
    if (userRole === 'administrator') return
    if (userRole === 'organization' && organizationId === userId) return
    if (
      (userRole === 'manager' ||
        userRole === 'agent' ||
        userRole === 'independent_agent' ||
        userRole === 'channel_partner') &&
      jwtOrganizationId === organizationId
    ) {
      return
    }
    throw new Error('Unauthorized')
  }

  static async assertCanSaveOrganizationStatuses(
    organizationId: string,
    userRole: string,
    userId: string
  ): Promise<void> {
    if (userRole === 'administrator') return
    if (userRole === 'organization' && organizationId === userId) return
    throw new Error('Unauthorized')
  }

  static async getOrganizationStatuses(organizationId: string): Promise<string[]> {
    const { data, error } = await supabase
      .from('users')
      .select('lead_statuses')
      .eq('id', organizationId)
      .eq('role', 'organization')
      .single()

    if (error) {
      console.error('Error fetching organization statuses:', error)
      return LEGACY_STATUSES
    }

    if (data?.lead_statuses && Array.isArray(data.lead_statuses) && data.lead_statuses.length > 0) {
      const statuses = [...new Set([...DEFAULT_STATUSES, ...(data.lead_statuses as string[])])]
      return statuses
    }

    return LEGACY_STATUSES
  }

  static async saveOrganizationStatuses(organizationId: string, selectedStatuses: string[]): Promise<void> {
    const allStatuses = [...new Set([...DEFAULT_STATUSES, ...selectedStatuses])]

    const { error } = await supabase
      .from('users')
      .update({ lead_statuses: allStatuses })
      .eq('id', organizationId)
      .eq('role', 'organization')

    if (error) {
      console.error('Error saving organization statuses:', error)
      throw error
    }
  }
}
