import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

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
    'Junk Lead',
    'Low Budget',
    'Follow Up',
    'Not Interested',
    'Callback Requested',
    'Location Issue',
    'Wrong Number'
  ]

  /**
   * All available lead status options with their metadata
   * NOTE: Excludes deal stage values (Qualified, Site Visit, Quotation, Negotiation, Closed Won, Closed Lost)
   */
  static readonly AVAILABLE_STATUSES: LeadStatusMetadata[] = [
    { status: 'Not Contacted', category: 'initial', icon: 'fa-user-clock', color: 'bg-neutral-50 text-neutral-700 border-neutral-200' },
    { status: 'Contacted', category: 'initial', icon: 'fa-phone', color: 'bg-primary-100 text-primary-dark border-primary-100' },
    { status: 'Attempted to Contact', category: 'contact_attempt', icon: 'fa-clock', color: 'bg-warning-light text-warning-dark border-warning-light' },
    { status: 'Wrong Number', category: 'contact_attempt', icon: 'fa-phone-alt', color: 'bg-error-light text-error-dark border-error-light' },
    { status: 'Callback Requested', category: 'contact_attempt', icon: 'fa-phone-volume', color: 'bg-info-light text-info-dark border-info-light' },
    { status: 'Low Budget', category: 'qualification', icon: 'fa-wallet', color: 'bg-neutral-100 text-neutral-600 border-neutral-200' },
    { status: 'Dealer', category: 'qualification', icon: 'fa-handshake', color: 'bg-purple-100 text-purple-700 border-purple-200' },
    { status: 'Location Issue', category: 'exclusion', icon: 'fa-map-marker-alt', color: 'bg-error-light text-error-dark border-error-light' },
    { status: 'Not Interested', category: 'engagement', icon: 'fa-thumbs-down', color: 'bg-error-light text-error-dark border-error-light' },
    { status: 'Follow Up', category: 'engagement', icon: 'fa-history', color: 'bg-info-light text-info-dark border-info-light' },
    { status: 'Junk Lead', category: 'exclusion', icon: 'fa-ban', color: 'bg-error-light text-error-dark border-error-light' }
  ]

  /**
   * Hardcoded status list for existing organizations (fallback)
   * This is used when organization has empty lead_statuses array
   */
  static readonly LEGACY_STATUSES: string[] = [
    'Not Contacted',
    'Attempted to Contact',
    'Contacted',
    'Dealer',
    'Junk Lead',
    'Low Budget',
    'Follow Up',
    'Not Interested',
    'Callback Requested',
    'Location Issue',
    'Wrong Number'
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
      const res = await fetch(
        `${API_BASE_URL}/api/organization-lead-statuses/${encodeURIComponent(organizationId)}`,
        { headers: getAuthHeaders() }
      )
      const body = (await res.json()) as { success?: boolean; statuses?: string[]; error?: string }
      if (!res.ok || !body.success || !Array.isArray(body.statuses)) {
        console.error('Error fetching organization statuses:', body.error)
        return this.LEGACY_STATUSES
      }
      return body.statuses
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
    const res = await fetch(
      `${API_BASE_URL}/api/organization-lead-statuses/${encodeURIComponent(organizationId)}`,
      {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ selectedStatuses })
      }
    )
    const body = (await res.json()) as { success?: boolean; error?: string }
    if (!res.ok || !body.success) {
      console.error('Error saving organization statuses:', body.error)
      throw new Error(body.error || 'Failed to save statuses')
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
