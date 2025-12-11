import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import type { ProjectWithPlots, Plot } from '../types/project'
import type { CrmUserProfile } from '../types/user'
import { ProjectService } from '../services/projectService'
import type { QuotationHoldMetadata } from '../constants/inventory'

type QuotationHoldInfo = {
  holdTill?: string
  holdDate?: string
}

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
      const relevantPlotIds = new Set(project.plots.map(plot => plot.id))
      const today = new Date()

      const { data, error } = await supabase
        .from('timeline_events')
        .select(`
          id,
          event_date,
          metadata,
          lead_id,
          leads!inner (
            id,
            deal_stage,
            is_deal
          )
        `)
        .eq('title', 'Deal Stage Changed to Quotation')
        .eq('leads.is_deal', true)
        .eq('leads.deal_stage', 'Quotation')

      if (error || !data) {
        console.error('Failed to load quotation hold expiries:', error)
        setQuotationHoldInfoMap({})
        return
      }

      const nextMap: Record<string, QuotationHoldInfo> = {}

      data.forEach(event => {
        const metadata = (event.metadata ?? null) as QuotationHoldMetadata | null
        const expiryDate = metadata?.expiry_date
        const holdDateString = event.event_date ? event.event_date.slice(0, 10) : undefined

        let holdTillValue: string | undefined
        if (expiryDate) {
          const expiry = new Date(expiryDate)
          if (!Number.isNaN(expiry.getTime()) && expiry >= today) {
            holdTillValue = expiryDate
          }
        }

        const unitsOnHold = metadata?.units_on_hold ?? []

        if (unitsOnHold.length > 0) {
          unitsOnHold.forEach(unit => {
            if (unit.id && relevantPlotIds.has(unit.id)) {
              nextMap[unit.id] = {
                holdTill: holdTillValue,
                holdDate: holdDateString
              }
            }
          })
          return
        }

        if (Array.isArray(metadata?.selected_unit_ids)) {
          metadata.selected_unit_ids.forEach(unitId => {
            if (unitId && relevantPlotIds.has(unitId)) {
              nextMap[unitId] = {
                holdTill: holdTillValue,
                holdDate: holdDateString
              }
            }
          })
        }
      })

      setQuotationHoldInfoMap(nextMap)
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
      const holdInfo = quotationHoldInfoMap[plot.id]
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

