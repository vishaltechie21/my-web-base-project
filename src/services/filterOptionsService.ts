/**
 * Service for fetching dynamic filter options from the database
 * This ensures filter options are always up-to-date with actual data
 */

import { supabase } from '../../supabase/lib/supabase'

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

export class FilterOptionsService {
  /**
   * Fetch all unique lead sources from the leads table
   */
  static async getLeadSources(): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('leads')
        .select('lead_source')
        .not('lead_source', 'is', null)
        .not('lead_source', 'eq', '')

      if (error) {
        console.error('Error fetching lead sources:', error)
        return []
      }

      // Extract unique lead sources and sort them
      const uniqueSources = Array.from(
        new Set(data?.map(item => item.lead_source).filter(Boolean))
      ).sort()

      return uniqueSources
    } catch (error) {
      console.error('Error fetching lead sources:', error)
      return []
    }
  }

  /**
   * Fetch all unique statuses from the leads table
   */
  static async getStatuses(): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('leads')
        .select('status')
        .not('status', 'is', null)
        .not('status', 'eq', '')

      if (error) {
        console.error('Error fetching statuses:', error)
        return []
      }

      // Extract unique statuses and sort them
      const uniqueStatuses = Array.from(
        new Set(data?.map(item => item.status).filter(Boolean))
      ).sort()

      return uniqueStatuses
    } catch (error) {
      console.error('Error fetching statuses:', error)
      return []
    }
  }

  /**
   * Fetch all unique priorities from the leads table
   */
  static async getPriorities(): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('leads')
        .select('priority')
        .not('priority', 'is', null)
        .not('priority', 'eq', '')

      if (error) {
        console.error('Error fetching priorities:', error)
        return []
      }

      // Extract unique priorities and sort them
      const uniquePriorities = Array.from(
        new Set(data?.map(item => item.priority).filter(Boolean))
      ).sort()

      return uniquePriorities
    } catch (error) {
      console.error('Error fetching priorities:', error)
      return []
    }
  }

  /**
   * Fetch all organizations for filtering
   */
  static async getOrganizations(): Promise<Array<{ id: string; name: string }>> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, name')
        .eq('role', 'organization')
        .order('name')

      if (error) {
        console.error('Error fetching organizations:', error)
        return []
      }

      return data || []
    } catch (error) {
      console.error('Error fetching organizations:', error)
      return []
    }
  }

  /**
   * Fetch users for assignment filtering based on user role and context
   */
  static async getUsers(userContext: UserContext): Promise<Array<{ id: string; name: string; email: string; role: string }>> {
    try {
      let query = supabase
        .from('users')
        .select('id, name, email, role')
        .eq('status', 'active')

      // Filter users based on role hierarchy
      switch (userContext.userRole) {
        case 'administrator':
          // Administrators can see all users
          query = query.in('role', ['organization', 'manager', 'agent'])
          break
          
        case 'organization':
          // Organizations can only see their own managers and agents
          query = query
            .in('role', ['manager', 'agent'])
            .eq('organization_id', userContext.organizationId)
          break
          
        case 'manager':
          // Managers can only see their own agents
          query = query
            .eq('role', 'agent')
            .eq('parent_id', userContext.userId)
          break
          
        case 'agent':
          // Agents shouldn't see any users for assignment (they can't assign leads)
          return []
          
        default:
          return []
      }

      const { data, error } = await query.order('name')

      if (error) {
        console.error('Error fetching users:', error)
        return []
      }

      return data || []
    } catch (error) {
      console.error('Error fetching users:', error)
      return []
    }
  }

  /**
   * Fetch all filter options at once
   */
  static async getAllFilterOptions(userContext: UserContext): Promise<FilterOptions> {
    try {
      const [lead_sources, statuses, priorities, organizations, users] = await Promise.all([
        this.getLeadSources(),
        this.getStatuses(),
        this.getPriorities(),
        this.getOrganizations(),
        this.getUsers(userContext)
      ])

      return {
        lead_sources,
        statuses,
        priorities,
        organizations,
        users
      }
    } catch (error) {
      console.error('Error fetching all filter options:', error)
      return {
        lead_sources: [],
        statuses: [],
        priorities: [],
        organizations: [],
        users: []
      }
    }
  }
}
