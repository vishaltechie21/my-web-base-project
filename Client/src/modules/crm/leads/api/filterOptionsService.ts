import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

export interface FilterOptions {
  lead_sources: string[]
  statuses: string[]
  priorities: string[]
  organizations: Array<{ id: string; name: string }>
  users: Array<{ id: string; name: string; email: string; role: string }>
}

export interface UserContext {
  userId: string
  userRole: string
  organizationId?: string
}

function emptyOptions(): FilterOptions {
  return {
    lead_sources: [],
    statuses: [],
    priorities: [],
    organizations: [],
    users: []
  }
}

export class FilterOptionsService {
  private static async fetchFromApi(): Promise<FilterOptions> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/filter-options`, { headers: getAuthHeaders() })
      const body = (await res.json()) as { success?: boolean; data?: FilterOptions; error?: string }
      if (!res.ok || !body.success || !body.data) {
        console.error('Error fetching filter options:', body.error)
        return emptyOptions()
      }
      return body.data
    } catch (error) {
      console.error('Error fetching filter options:', error)
      return emptyOptions()
    }
  }

  static async getLeadSources(): Promise<string[]> {
    const data = await this.fetchFromApi()
    return data.lead_sources
  }

  static async getStatuses(): Promise<string[]> {
    const data = await this.fetchFromApi()
    return data.statuses
  }

  static async getPriorities(): Promise<string[]> {
    const data = await this.fetchFromApi()
    return data.priorities
  }

  static async getOrganizations(): Promise<Array<{ id: string; name: string }>> {
    const data = await this.fetchFromApi()
    return data.organizations
  }

  static async getUsers(_userContext: UserContext): Promise<Array<{ id: string; name: string; email: string; role: string }>> {
    const data = await this.fetchFromApi()
    return data.users
  }

  /**
   * Fetch all filter options at once (authorization and scoping enforced on the server via JWT).
   */
  static async getAllFilterOptions(_userContext: UserContext): Promise<FilterOptions> {
    return this.fetchFromApi()
  }
}
