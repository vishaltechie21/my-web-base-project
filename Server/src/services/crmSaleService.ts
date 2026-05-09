import { supabase } from '../config/database.js'
import { LeadsService } from './leadsService.js'
import { ProjectsService } from './projectsService.js'
import type { UpdatePlotData } from '../types/project.js'

type CreateSaleItemInput = {
  plot_id: string
  sold_price: number
}

export type CreateSaleInput = {
  lead_id: string
  quotation_id?: string | null
  sale_date?: string
  items: CreateSaleItemInput[]
  sold_to?: string | null
  sold_by?: string | null
  notes?: string | null
  expected_registry_date?: string | null
  total_amount?: number
}

export type UpdateSaleInput = {
  sale_date?: string
  sold_to?: string | null
  sold_by?: string | null
  notes?: string | null
  expected_registry_date?: string | null
}

async function checkPendingReleaseRequests(plotIds: string[]): Promise<Map<string, { plot_number: string; reason: string }>> {
  if (!plotIds.length) return new Map()

  const { data, error } = await supabase
    .from('unit_release_requests')
    .select(
      'plot_id, reason, plot:plots(plot_number)'
    )
    .in('plot_id', plotIds)
    .eq('status', 'requested')

  if (error || !data) {
    if (error) console.error('checkPendingReleaseRequests:', error)
    return new Map()
  }

  const pendingMap = new Map<string, { plot_number: string; reason: string }>()
  for (const r of data as Record<string, unknown>[]) {
    const plot = r.plot as { plot_number?: string } | null
    pendingMap.set(r.plot_id as string, {
      plot_number: plot?.plot_number || (r.plot_id as string),
      reason: (r.reason as string) || 'No reason provided'
    })
  }
  return pendingMap
}

export class CrmSaleService {
  private static calculateTotalAmount(items: CreateSaleItemInput[]): number {
    return items.reduce((total, item) => total + item.sold_price, 0)
  }

  private static validateSaleInput(input: CreateSaleInput): void {
    if (!input.lead_id?.trim()) throw new Error('Lead ID is required')
    if (!input.items?.length) throw new Error('At least one sale item is required')
    input.items.forEach((item, index) => {
      if (!item.plot_id?.trim()) throw new Error(`Item ${index + 1}: Plot ID is required`)
      if (!item.sold_price || item.sold_price <= 0) {
        throw new Error(`Item ${index + 1}: Sold price must be greater than 0`)
      }
    })
  }

  static async createSale(
    input: CreateSaleInput,
    userId: string,
    userRole: string,
    organizationId: string | null | undefined
  ): Promise<Record<string, unknown>> {
    this.validateSaleInput(input)
    await LeadsService.getLeadById(input.lead_id, userRole, userId, organizationId ?? null)

    const plotIds = input.items.map((item) => item.plot_id)
    const pendingRequests = await checkPendingReleaseRequests(plotIds)
    if (pendingRequests.size > 0) {
      const affectedUnits = Array.from(pendingRequests.values())
        .map((req) => `${req.plot_number} (${req.reason})`)
        .join(', ')
      throw new Error(
        `Cannot create sale: The following units have pending release requests and cannot be sold: ${affectedUnits}. Please wait for the release request to be processed.`
      )
    }

    const totalAmount =
      input.total_amount !== undefined ? input.total_amount : this.calculateTotalAmount(input.items)
    const saleDate = input.sale_date || new Date().toISOString().split('T')[0]

    const { data: saleDataResult, error: saleError } = await supabase
      .from('sales')
      .insert({
        lead_id: input.lead_id,
        quotation_id: input.quotation_id || null,
        sale_date: saleDate,
        total_amount: totalAmount,
        sold_to: input.sold_to || null,
        sold_by: input.sold_by || null,
        notes: input.notes || null,
        expected_registry_date: input.expected_registry_date || null,
        created_by: userId,
        updated_at: new Date().toISOString()
      })
      .select()
      .single()

    if (saleError) throw new Error(`Failed to create sale: ${saleError.message}`)
    if (!saleDataResult) throw new Error('Failed to create sale')

    const saleData = saleDataResult as Record<string, unknown>
    const saleId = saleData.id as string
    const items: Record<string, unknown>[] = []

    try {
      for (let i = 0; i < input.items.length; i++) {
        const item = input.items[i]!

        const { data: itemData, error: itemError } = await supabase
          .from('sale_items')
          .insert({
            sale_id: saleId,
            plot_id: item.plot_id,
            sold_price: item.sold_price,
            item_order: i + 1,
            updated_at: new Date().toISOString()
          })
          .select()
          .single()

        if (itemError) {
          await supabase.from('sale_items').delete().eq('sale_id', saleId)
          await supabase.from('sales').delete().eq('id', saleId)
          throw new Error(`Failed to create sale item ${i + 1}: ${itemError.message}`)
        }

        if (itemData) {
          items.push(itemData as Record<string, unknown>)
          try {
            const plotPayload: UpdatePlotData = {
              status: 'sold',
              price: item.sold_price,
              sold_to: input.sold_to ?? null,
              sold_by: input.sold_by ?? null,
              hold_by: null,
              hold_valid_till: null,
              expected_registry_date: input.expected_registry_date ?? null,
              exclude_lead_id: input.lead_id
            }
            await ProjectsService.updatePlot(
              item.plot_id,
              plotPayload,
              organizationId ?? null,
              userRole,
              userId
            )
          } catch (plotError) {
            await supabase.from('sale_items').delete().eq('sale_id', saleId)
            await supabase.from('sales').delete().eq('id', saleId)
            const msg = plotError instanceof Error ? plotError.message : `Failed to update plot ${item.plot_id}`
            throw new Error(`Cannot complete sale: ${msg}`)
          }
        }
      }

      const { error: leadUpdateError } = await supabase
        .from('leads')
        .update({
          deal_value: totalAmount,
          updated_at: new Date().toISOString()
        })
        .eq('id', input.lead_id)

      if (leadUpdateError) {
        console.error('Error updating lead deal_value:', leadUpdateError)
      }

      return { ...saleData, items }
    } catch (e) {
      if (saleId) {
        try {
          await supabase.from('sale_items').delete().eq('sale_id', saleId)
          await supabase.from('sales').delete().eq('id', saleId)
        } catch (cleanupError) {
          console.error('sale cleanup:', cleanupError)
        }
      }
      throw e
    }
  }

  static async getSale(
    id: string,
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<Record<string, unknown> | null> {
    if (!id?.trim()) throw new Error('Sale ID is required')

    const { data: saleData, error: saleError } = await supabase.from('sales').select('*').eq('id', id).single()

    if (saleError) {
      if (saleError.code === 'PGRST116') return null
      throw new Error(`Failed to fetch sale: ${saleError.message}`)
    }
    if (!saleData) return null

    await LeadsService.getLeadById(saleData.lead_id as string, userRole, userId, organizationId ?? null)

    const { data: itemsData, error: itemsError } = await supabase
      .from('sale_items')
      .select('*')
      .eq('sale_id', id)
      .order('item_order', { ascending: true })

    if (itemsError) throw new Error(`Failed to fetch sale items: ${itemsError.message}`)

    return { ...(saleData as Record<string, unknown>), items: itemsData || [] }
  }

  static async getLeadSale(
    leadId: string,
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<Record<string, unknown> | null> {
    if (!leadId?.trim()) throw new Error('Lead ID is required')
    await LeadsService.getLeadById(leadId, userRole, userId, organizationId ?? null)

    const { data: saleData, error: saleError } = await supabase
      .from('sales')
      .select('*')
      .eq('lead_id', leadId)
      .order('sale_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    if (saleError) {
      if (saleError.code === 'PGRST116') return null
      throw new Error(`Failed to fetch sale: ${saleError.message}`)
    }
    if (!saleData) return null

    const { data: itemsData, error: itemsError } = await supabase
      .from('sale_items')
      .select('*')
      .eq('sale_id', saleData.id)
      .order('item_order', { ascending: true })

    if (itemsError) throw new Error(`Failed to fetch sale items: ${itemsError.message}`)

    return { ...(saleData as Record<string, unknown>), items: itemsData || [] }
  }

  static async updateSale(
    id: string,
    input: UpdateSaleInput,
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<Record<string, unknown>> {
    if (!id?.trim()) throw new Error('Sale ID is required')

    const existing = await this.getSale(id, userId, userRole, organizationId)
    if (!existing) throw new Error('Sale not found')

    const { error: updateError } = await supabase
      .from('sales')
      .update({
        sale_date: input.sale_date !== undefined ? input.sale_date : existing.sale_date,
        sold_to: input.sold_to !== undefined ? input.sold_to : existing.sold_to,
        sold_by: input.sold_by !== undefined ? input.sold_by : existing.sold_by,
        notes: input.notes !== undefined ? input.notes : existing.notes,
        expected_registry_date:
          input.expected_registry_date !== undefined
            ? input.expected_registry_date
            : existing.expected_registry_date,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)

    if (updateError) throw new Error(`Failed to update sale: ${updateError.message}`)

    const updated = await this.getSale(id, userId, userRole, organizationId)
    if (!updated) throw new Error('Failed to retrieve updated sale')
    return updated
  }
}
