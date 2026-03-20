import { supabase } from '../../../supabase/lib/supabase'

/**
 * Lead status categories for organizational purposes
 */
export type LeadStatusCategory =
  | 'initial'
  | 'contact_attempt'
  | 'qualification'
  | 'engagement'
  | 'sales_process'
  | 'outcome'
  | 'exclusion'

/**
 * Status metadata including category, icon, and color
 */
export interface LeadStatusMetadata {
  status: string
  category: LeadStatusCategory
  icon: string
  color: string
}

/**
 * Service for managing organization-specific lead statuses
 * Lead statuses are separate from deal stages (Qualified, Site Visit, Quotation, Negotiation, Closed Won, Closed Lost)
 */
export class OrganizationLeadStatusService {
  /**
   * Default statuses that are always included for all organizations
   */
  static readonly DEFAULT_STATUSES: string[] = [
    'Not Contacted',
    'Attempted to Contact',
    'Contacted',
    'Dealer',
    // 'Associate Disposition'
  ]

  /**
   * All available lead status options with their metadata
   * NOTE: Excludes deal stage values (Qualified, Site Visit, Quotation, Negotiation, Closed Won, Closed Lost)
   */
  static readonly AVAILABLE_STATUSES: LeadStatusMetadata[] = [
    // Initial statuses (defaults)
    { status: 'Not Contacted', category: 'initial', icon: 'fa-user-clock', color: 'bg-neutral-50 text-neutral-700 border-neutral-200' },
    { status: 'Contacted', category: 'initial', icon: 'fa-phone', color: 'bg-primary-100 text-primary-dark border-primary-100' },

    // Contact attempt statuses
    { status: 'Attempted to Contact', category: 'contact_attempt', icon: 'fa-clock', color: 'bg-warning-light text-warning-dark border-warning-light' },
    { status: 'No Response', category: 'contact_attempt', icon: 'fa-phone-slash', color: 'bg-warning-light text-warning-dark border-warning-light' },
    { status: 'Wrong Number', category: 'contact_attempt', icon: 'fa-phone-alt', color: 'bg-error-light text-error-dark border-error-light' },
    { status: 'Callback Requested', category: 'contact_attempt', icon: 'fa-phone-volume', color: 'bg-info-light text-info-dark border-info-light' },

    // Qualification statuses (NOTE: "Qualified" is NOT included as it's a deal stage)
    { status: 'Unqualified', category: 'qualification', icon: 'fa-times-circle', color: 'bg-error-light text-error-dark border-error-light' },
    { status: 'Cold Lead', category: 'qualification', icon: 'fa-snowflake', color: 'bg-neutral-100 text-neutral-600 border-neutral-200' },
    { status: 'Warm Lead', category: 'qualification', icon: 'fa-sun', color: 'bg-warning-light text-warning-dark border-warning-light' },
    { status: 'Hot Lead', category: 'qualification', icon: 'fa-fire', color: 'bg-neutral-50 text-neutral-700 border-neutral-200' },
    { status: 'Low Budget', category: 'qualification', icon: 'fa-wallet', color: 'bg-neutral-100 text-neutral-600 border-neutral-200' },
    { status: 'Dealer', category: 'qualification', icon: 'fa-handshake', color: 'bg-purple-100 text-purple-700 border-purple-200' },
    { status: 'Associate Disposition', category: 'qualification', icon: 'fa-user-tag', color: 'bg-primary-100 text-primary-dark border-primary-100' },
    { status: 'Pending Review', category: 'qualification', icon: 'fa-hourglass-half', color: 'bg-info-light text-info-dark border-info-light' },
    { status: 'Location Issue', category: 'exclusion', icon: 'fa-map-marker-alt', color: 'bg-error-light text-error-dark border-error-light' },

    // Engagement statuses
    { status: 'Interested', category: 'engagement', icon: 'fa-thumbs-up', color: 'bg-success-light text-success-dark border-success-light' },
    { status: 'Not Interested', category: 'engagement', icon: 'fa-thumbs-down', color: 'bg-error-light text-error-dark border-error-light' },
    { status: 'Follow Up Required', category: 'engagement', icon: 'fa-redo', color: 'bg-warning-light text-warning-dark border-warning-light' },
    { status: 'Follow Up', category: 'engagement', icon: 'fa-history', color: 'bg-info-light text-info-dark border-info-light' },
    { status: 'On Hold', category: 'engagement', icon: 'fa-pause-circle', color: 'bg-neutral-100 text-neutral-600 border-neutral-200' },

    // Sales process statuses (NOTE: "Negotiating" and "Quotation" are NOT included as they are deal stages)
    { status: 'Meeting Scheduled', category: 'sales_process', icon: 'fa-calendar-check', color: 'bg-primary-100 text-primary-dark border-primary-100' },
    { status: 'Meeting Completed', category: 'sales_process', icon: 'fa-calendar-check', color: 'bg-success-light text-success-dark border-success-light' },
    { status: 'Proposal Sent', category: 'sales_process', icon: 'fa-file-alt', color: 'bg-info-light text-info-dark border-info-light' },
    { status: 'Requires Approval', category: 'sales_process', icon: 'fa-user-check', color: 'bg-warning-light text-warning-dark border-warning-light' },

    // Outcome statuses (NOTE: "Lost Lead", "Closed Won", "Closed Lost" are NOT included as they conflict with deal stages)
    { status: 'Converted', category: 'outcome', icon: 'fa-check-circle', color: 'bg-success text-white border-success' },
    { status: 'Rejected', category: 'outcome', icon: 'fa-times-circle', color: 'bg-error-light text-error-dark border-error-light' },

    // Exclusion statuses
    { status: 'Junk Lead', category: 'exclusion', icon: 'fa-ban', color: 'bg-error-light text-error-dark border-error-light' },
    { status: 'Do Not Contact', category: 'exclusion', icon: 'fa-ban', color: 'bg-error-light text-error-dark border-error-light' }
  ]

  /**
   * Hardcoded status list for existing organizations (fallback)
   * This is used when organization has empty lead_statuses array
   */
  static readonly LEGACY_STATUSES: string[] = [
    'Not Contacted',
    'Attempted to Contact',
    'Contacted',
    'Unqualified',
    'Junk Lead',
    'Dealer',
    'Associate Disposition'
  ]

  /**
   * Get all available status options (excluding defaults)
   * Used for selection in organization creation
   */
  static getAvailableStatusOptions(): LeadStatusMetadata[] {
    return this.AVAILABLE_STATUSES.filter(
      status => !this.DEFAULT_STATUSES.includes(status.status)
    )
  }

  /**
   * Get status metadata for a given status
   */
  static getStatusMetadata(status: string | null): LeadStatusMetadata | null {
    if (!status) return null
    return this.AVAILABLE_STATUSES.find(s => s.status === status) || null
  }

  /**
   * Get category for a given status
   */
  static getStatusCategory(status: string | null): LeadStatusCategory | null {
    const metadata = this.getStatusMetadata(status)
    return metadata?.category || null
  }

  /**
   * Get all statuses in a specific category
   */
  static getStatusesByCategory(category: LeadStatusCategory): LeadStatusMetadata[] {
    return this.AVAILABLE_STATUSES.filter(s => s.category === category)
  }

  /**
   * Get status icon class
   */
  static getStatusIcon(status: string | null): string {
    const metadata = this.getStatusMetadata(status)
    return metadata?.icon || 'fa-exclamation-triangle'
  }

  /**
   * Get status color class
   */
  static getStatusColor(status: string | null): string {
    const metadata = this.getStatusMetadata(status)
    return metadata?.color || 'bg-neutral-50 text-neutral-700 border-neutral-200'
  }

  /**
   * Get all allowed statuses for an organization
   * Returns organization-specific statuses if configured, otherwise returns legacy/default statuses
   */
  static async getOrganizationStatuses(organizationId: string): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('lead_statuses')
        .eq('id', organizationId)
        .eq('role', 'organization')
        .single()

      if (error) {
        console.error('Error fetching organization statuses:', error)
        return this.LEGACY_STATUSES
      }

      // If organization has configured statuses, return them (always includes defaults)
      if (data?.lead_statuses && Array.isArray(data.lead_statuses) && data.lead_statuses.length > 0) {
        // Ensure defaults are always included
        const statuses = [...new Set([...this.DEFAULT_STATUSES, ...data.lead_statuses])]
        return statuses
      }

      // Fallback to legacy statuses for existing organizations
      return this.LEGACY_STATUSES
    } catch (error) {
      console.error('Error in getOrganizationStatuses:', error)
      return this.LEGACY_STATUSES
    }
  }

  /**
   * Validate if a status is allowed for an organization
   */
  static async isStatusAllowed(organizationId: string, status: string): Promise<boolean> {
    const allowedStatuses = await this.getOrganizationStatuses(organizationId)
    return allowedStatuses.includes(status)
  }

  /**
   * Save organization statuses to database
   * Always includes default statuses
   */
  static async saveOrganizationStatuses(
    organizationId: string,
    selectedStatuses: string[]
  ): Promise<void> {
    try {
      // Always include default statuses
      const allStatuses = [...new Set([...this.DEFAULT_STATUSES, ...selectedStatuses])]

      const { error } = await supabase
        .from('users')
        .update({ lead_statuses: allStatuses })
        .eq('id', organizationId)
        .eq('role', 'organization')

      if (error) {
        console.error('Error saving organization statuses:', error)
        throw error
      }
    } catch (error) {
      console.error('Error in saveOrganizationStatuses:', error)
      throw error
    }
  }

  /**
   * Get all status metadata (for UI display)
   */
  static getStatusMetadataList(): LeadStatusMetadata[] {
    return this.AVAILABLE_STATUSES
  }

  /**
   * Get default statuses
   */
  static getDefaultStatuses(): string[] {
    return [...this.DEFAULT_STATUSES]
  }
}

