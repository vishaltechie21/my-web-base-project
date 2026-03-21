import { supabase } from '../config/database.js'
import { ProjectsService } from './projectsService.js'

type QuotationHoldMetadata = {
  expiry_date?: string
  units_on_hold?: Array<{ id?: string }>
  selected_unit_ids?: string[]
} & Record<string, unknown>

export class QuotationHoldMapService {
  /**
   * Same aggregation as Client useQuotationHolds, scoped to the project's plots and caller's org access.
   */
  static async getHoldInfoMapForProject(
    projectId: string,
    plotIds: string[],
    userId: string,
    userRole: string,
    organizationId: string | null | undefined
  ): Promise<Record<string, { holdTill?: string; holdDate?: string }>> {
    await ProjectsService.getProject(projectId, organizationId ?? null, userRole)

    if (!plotIds.length) {
      return {}
    }

    const relevantPlotIds = new Set(plotIds)
    const today = new Date()

    const effectiveOrgId = userRole === 'organization' ? userId : organizationId ?? null

    let query = supabase
      .from('timeline_events')
      .select(
        `
        id,
        event_date,
        metadata,
        lead_id,
        leads!inner (
          id,
          deal_stage,
          is_deal,
          organization_id
        )
      `
      )
      .eq('title', 'Deal Stage Changed to Quotation')
      .eq('leads.is_deal', true)
      .eq('leads.deal_stage', 'Quotation')

    if (userRole !== 'administrator' && effectiveOrgId) {
      query = query.eq('leads.organization_id', effectiveOrgId)
    }

    const { data, error } = await query

    if (error || !data) {
      if (error) console.error('quotation hold map query:', error)
      return {}
    }

    const nextMap: Record<string, { holdTill?: string; holdDate?: string }> = {}

    for (const event of data as Record<string, unknown>[]) {
      const metadata = (event.metadata ?? null) as QuotationHoldMetadata | null
      const expiryDate = metadata?.expiry_date
      const holdDateString = event.event_date ? String(event.event_date).slice(0, 10) : undefined

      let holdTillValue: string | undefined
      if (expiryDate) {
        const expiry = new Date(expiryDate)
        if (!Number.isNaN(expiry.getTime()) && expiry >= today) {
          holdTillValue = expiryDate
        }
      }

      const unitsOnHold = metadata?.units_on_hold ?? []

      if (unitsOnHold.length > 0) {
        for (const unit of unitsOnHold) {
          if (unit.id && relevantPlotIds.has(unit.id)) {
            const entry: { holdTill?: string; holdDate?: string } = {}
            if (holdTillValue) entry.holdTill = holdTillValue
            if (holdDateString) entry.holdDate = holdDateString
            nextMap[unit.id] = entry
          }
        }
        continue
      }

      if (Array.isArray(metadata?.selected_unit_ids)) {
        for (const unitId of metadata.selected_unit_ids) {
          if (unitId && relevantPlotIds.has(unitId)) {
            const entry: { holdTill?: string; holdDate?: string } = {}
            if (holdTillValue) entry.holdTill = holdTillValue
            if (holdDateString) entry.holdDate = holdDateString
            nextMap[unitId] = entry
          }
        }
      }
    }

    return nextMap
  }
}
