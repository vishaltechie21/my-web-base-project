/**
 * Custom hook for managing dynamic filter options
 * Fetches filter options from the database and provides them to filter components
 */

import { useState, useEffect, useCallback } from 'react'
import { FilterOptionsService, type FilterOptions, type UserContext } from '../services/filterOptionsService'

// Cache for filter options to avoid refetching
const optionsCache = new Map<string, { data: FilterOptions; timestamp: number }>()
const CACHE_DURATION = 5 * 60 * 1000 // 5 minutes

export function useDynamicFilterOptions(userContext: UserContext) {
  const [filterOptions, setFilterOptions] = useState<FilterOptions>({
    lead_sources: [],
    statuses: [],
    priorities: [],
    organizations: [],
    users: []
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchFilterOptions = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      
      // Create cache key based on user context
      const cacheKey = `${userContext.userRole}-${userContext.userId}-${userContext.organizationId || 'no-org'}`
      
      // Check cache first
      const cached = optionsCache.get(cacheKey)
      if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
        setFilterOptions(cached.data)
        setLoading(false)
        return
      }
      
      const options = await FilterOptionsService.getAllFilterOptions(userContext)
      
      // Cache the results
      optionsCache.set(cacheKey, { data: options, timestamp: Date.now() })
      
      setFilterOptions(options)
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch filter options'
      setError(errorMessage)
      console.error('Error fetching filter options:', err)
    } finally {
      setLoading(false)
    }
  }, [userContext])

  useEffect(() => {
    fetchFilterOptions()
  }, [fetchFilterOptions])

  const refreshOptions = useCallback(() => {
    // Clear cache and refetch
    const cacheKey = `${userContext.userRole}-${userContext.userId}-${userContext.organizationId || 'no-org'}`
    optionsCache.delete(cacheKey)
    fetchFilterOptions()
  }, [fetchFilterOptions, userContext])

  return {
    filterOptions,
    loading,
    error,
    refreshOptions
  }
}
