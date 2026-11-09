import { useState, useEffect, useCallback } from 'react'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { ProjectWithPlots } from '@crm/projects/types'
import type { CrmUserProfile } from '@shared/types/user'
import { ProjectService } from '@crm/projects/api/projectService'
import type { QuotationHoldInfo } from '@crm/projects/constants/inventory'

/**
 * Hook for managing quotation hold information
 * Loads hold expiry data from timeline events and manages auto-release of expired holds
 */
export const useQuotationHolds = (
  project: ProjectWithPlots | null,
  profile: CrmUserProfile | null | undefined,
  onProjectRefresh: () => void
) => {
  const [quotationHoldInfoMap, setQuotationHoldInfoMap] = useState<Record<string, QuotationHoldInfo>>({})

  const loadQuotationHoldExpiries = useCallback(async () => {
    if (!project?.plots?.length) {
      setQuotationHoldInfoMap({})
      return
    }

    try {
      const res = await fetch(
        `${API_BASE_URL}/api/projects/${encodeURIComponent(project.id)}/quotation-hold-map`,
        { headers: getAuthHeaders() }
      )
      const body = (await res.json()) as {
        success?: boolean
        holdMap?: Record<string, QuotationHoldInfo>
        error?: string
      }
      if (!res.ok || body.error) {
        console.error('Failed to load quotation hold expiries:', body.error || res.statusText)
        setQuotationHoldInfoMap({})
        return
      }
      setQuotationHoldInfoMap(body.holdMap || {})
    } catch (err) {
      console.error('Unexpected error loading quotation holds:', err)
      setQuotationHoldInfoMap({})
    }
  }, [project])

  const releaseExpiredHoldUnits = useCallback(async () => {
    if (!project || !profile) {
      return
    }

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayStr = today.toISOString().slice(0, 10)

    const expiredPlots = project.plots.filter(plot => {
      if (!(plot.status === 'hold' || plot.status === 'strong_hold')) {
        return false
      }
      const holdInfo = quotationHoldInfoMap?.[plot.id]
      const holdSource = plot.hold_valid_till || holdInfo?.holdTill
      if (!holdSource) {
        return false
      }
      const holdDateStr =
        typeof holdSource === 'string'
          ? holdSource.slice(0, 10)
          : new Date(holdSource).toISOString().slice(0, 10)
      return holdDateStr < todayStr
    })

    if (!expiredPlots.length) {
      return
    }

    try {
      await Promise.all(
        expiredPlots.map(plot =>
          ProjectService.updatePlot(
            plot.id,
            {
              status: 'available',
              hold_by: null,
              hold_valid_till: null
            },
            profile
          )
        )
      )
      onProjectRefresh()
    } catch (err) {
      console.error('Failed to auto-release expired holds:', err)
    }
  }, [project, profile, quotationHoldInfoMap, onProjectRefresh])

  useEffect(() => {
    void loadQuotationHoldExpiries()
  }, [loadQuotationHoldExpiries])

  useEffect(() => {
    void releaseExpiredHoldUnits()
  }, [releaseExpiredHoldUnits])

  // Listen for quotation expiry events to refresh project data
  useEffect(() => {
    const handleQuotationExpired = () => {
      onProjectRefresh()
    }

    window.addEventListener('quotationExpired', handleQuotationExpired)
    return () => {
      window.removeEventListener('quotationExpired', handleQuotationExpired)
    }
  }, [onProjectRefresh])

  return {
    quotationHoldInfoMap
  }
}

