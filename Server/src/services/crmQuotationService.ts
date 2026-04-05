import { supabase } from '../config/database.js'
import { LeadsService } from './leadsService.js'

type CreateQuotationItemInput = {
  plot_id: string
  unit_price: number
  quantity?: number
  discount_amount?: number
}

export type CreateQuotationInput = {
  lead_id: string
  project_id: string
  quotation_number?: string
  quotation_date?: string
  expiry_date?: string | null
  items: CreateQuotationItemInput[]
  notes?: string | null
}

export type UpdateQuotationItemInput = {
  id?: string
  plot_id: string
  unit_price: number
  quantity?: number
  discount_amount?: number
}

export type UpdateQuotationInput = {
  expiry_date?: string | null
  items?: UpdateQuotationItemInput[]
  notes?: string | null
}

export class CrmQuotationService {
  private static calculateLineTotal(unitPrice: number, quantity: number, discountAmount: number): number {
    return unitPrice * quantity - discountAmount
  }

  private static calculateTotalAmount(items: CreateQuotationItemInput[]): number {
    return items.reduce((total, item) => {
      const quantity = item.quantity || 1
      const discount = item.discount_amount || 0
      const lineTotal = this.calculateLineTotal(item.unit_price, quantity, discount)
      return total + lineTotal
    }, 0)
  }

  private static async generateQuotationNumber(): Promise<string> {
    try {
      const today = new Date()
      const datePrefix = `QTN-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`

      const { data: existingQuotations } = await supabase
        .from('quotations')
        .select('quotation_number')
        .like('quotation_number', `${datePrefix}%`)

      const count = (existingQuotations?.length || 0) + 1
      const sequence = String(count).padStart(3, '0')

      return `${datePrefix}-${sequence}`
    } catch (error) {
      console.error('Error generating quotation number:', error)
      const today = new Date()
      const timestamp = today.getTime().toString().slice(-6)
      return `QTN-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}-${timestamp}`
    }
  }

  private static validateQuotationInput(input: CreateQuotationInput): void {
    if (!input.lead_id?.trim()) throw new Error('Lead ID is required')
    if (!input.project_id?.trim()) throw new Error('Project ID is required')
    if (!input.items?.length) throw new Error('At least one quotation item is required')

    input.items.forEach((item, index) => {
      if (!item.plot_id?.trim()) throw new Error(`Item ${index + 1}: Plot ID is required`)
      if (!item.unit_price || item.unit_price <= 0) {
        throw new Error(`Item ${index + 1}: Unit price must be greater than 0`)
      }
      const quantity = item.quantity || 1
      if (quantity <= 0) throw new Error(`Item ${index + 1}: Quantity must be greater than 0`)
      const discount = item.discount_amount || 0
      if (discount < 0) throw new Error(`Item ${index + 1}: Discount amount cannot be negative`)
      const lineTotal = this.calculateLineTotal(item.unit_price, quantity, discount)
      if (lineTotal <= 0) throw new Error(`Item ${index + 1}: Line total must be greater than 0 after discount`)
    })

    if (input.expiry_date) {
      const quotationDate =
        input.quotation_date || new Date().toISOString().split('T')[0] || new Date().toISOString().slice(0, 10)
      if (input.expiry_date < quotationDate) {
        throw new Error('Expiry date must be on or after quotation date')
      }
    }
  }

  static async createQuotation(
    input: CreateQuotationInput,
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<Record<string, unknown>> {
    this.validateQuotationInput(input)
    await LeadsService.getLeadById(input.lead_id, userRole, userId, organizationId ?? null)

    let quotationNumber = input.quotation_number
    if (!quotationNumber) {
      quotationNumber = await this.generateQuotationNumber()
    }

    const totalAmount = this.calculateTotalAmount(input.items)
    const quotationDate = input.quotation_date || new Date().toISOString().split('T')[0]

    const { data: quotationData, error: quotationError } = await supabase
      .from('quotations')
      .insert({
        lead_id: input.lead_id,
        project_id: input.project_id,
        quotation_number: quotationNumber,
        quotation_date: quotationDate,
        expiry_date: input.expiry_date || null,
        total_amount: totalAmount,
        notes: input.notes || null,
        created_by: userId,
        updated_at: new Date().toISOString()
      })
      .select()
      .single()

    if (quotationError) {
      if (quotationError.code === '23505') {
        throw new Error('Quotation number already exists. Please try again.')
      }
      throw new Error(`Failed to create quotation: ${quotationError.message}`)
    }
    if (!quotationData) throw new Error('Failed to create quotation')

    const items: Record<string, unknown>[] = []
    for (let i = 0; i < input.items.length; i++) {
      const item = input.items[i]!
      const quantity = item.quantity || 1
      const discount = item.discount_amount || 0
      const lineTotal = this.calculateLineTotal(item.unit_price, quantity, discount)

      const { data: itemData, error: itemError } = await supabase
        .from('quotation_items')
        .insert({
          quotation_id: quotationData.id,
          plot_id: item.plot_id,
          unit_price: item.unit_price,
          quantity,
          discount_amount: discount,
          line_total: lineTotal,
          item_order: i + 1,
          updated_at: new Date().toISOString()
        })
        .select()
        .single()

      if (itemError) {
        await supabase.from('quotations').delete().eq('id', quotationData.id)
        throw new Error(`Failed to create quotation item ${i + 1}: ${itemError.message}`)
      }
      if (itemData) items.push(itemData as Record<string, unknown>)
    }

    return { ...(quotationData as Record<string, unknown>), items }
  }

  static async getQuotation(
    id: string,
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<Record<string, unknown> | null> {
    if (!id?.trim()) throw new Error('Quotation ID is required')

    const { data: quotationData, error: quotationError } = await supabase
      .from('quotations')
      .select('*')
      .eq('id', id)
      .single()

    if (quotationError) {
      if (quotationError.code === 'PGRST116') return null
      throw new Error(`Failed to fetch quotation: ${quotationError.message}`)
    }
    if (!quotationData) return null

    await LeadsService.getLeadById(quotationData.lead_id as string, userRole, userId, organizationId ?? null)

    const { data: itemsData, error: itemsError } = await supabase
      .from('quotation_items')
      .select('*')
      .eq('quotation_id', id)
      .order('item_order', { ascending: true })

    if (itemsError) throw new Error(`Failed to fetch quotation items: ${itemsError.message}`)

    return { ...(quotationData as Record<string, unknown>), items: itemsData || [] }
  }

  static async getLeadQuotations(
    leadId: string,
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<Record<string, unknown>[]> {
    if (!leadId?.trim()) throw new Error('Lead ID is required')
    await LeadsService.getLeadById(leadId, userRole, userId, organizationId ?? null)

    const { data: quotationsData, error: quotationsError } = await supabase
      .from('quotations')
      .select('*')
      .eq('lead_id', leadId)
      .order('quotation_date', { ascending: false })
      .order('created_at', { ascending: false })

    if (quotationsError) throw new Error(`Failed to fetch quotations: ${quotationsError.message}`)
    if (!quotationsData?.length) return []

    const quotationIds = quotationsData.map((q) => q.id)
    const { data: itemsData, error: itemsError } = await supabase
      .from('quotation_items')
      .select('*')
      .in('quotation_id', quotationIds)
      .order('quotation_id', { ascending: true })
      .order('item_order', { ascending: true })

    if (itemsError) throw new Error(`Failed to fetch quotation items: ${itemsError.message}`)

    const itemsMap = new Map<string, Record<string, unknown>[]>()
    for (const item of itemsData || []) {
      const row = item as Record<string, unknown>
      const qid = row.quotation_id as string
      const existing = itemsMap.get(qid) || []
      existing.push(row)
      itemsMap.set(qid, existing)
    }

    return quotationsData.map((q) => ({
      ...q,
      items: itemsMap.get(q.id) || []
    })) as Record<string, unknown>[]
  }

  static async updateQuotation(
    id: string,
    input: UpdateQuotationInput,
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<Record<string, unknown>> {
    if (!id?.trim()) throw new Error('Quotation ID is required')

    const existing = await this.getQuotation(id, userId, userRole, organizationId)
    if (!existing) throw new Error('Quotation not found')

    if (input.items && input.items.length > 0) {
      input.items.forEach((item, index) => {
        if (!item.plot_id?.trim()) throw new Error(`Item ${index + 1}: Plot ID is required`)
        if (!item.unit_price || item.unit_price <= 0) {
          throw new Error(`Item ${index + 1}: Unit price must be greater than 0`)
        }
        const quantity = item.quantity || 1
        if (quantity <= 0) throw new Error(`Item ${index + 1}: Quantity must be greater than 0`)
        const discount = item.discount_amount || 0
        if (discount < 0) throw new Error(`Item ${index + 1}: Discount amount cannot be negative`)
        const lineTotal = this.calculateLineTotal(item.unit_price, quantity, discount)
        if (lineTotal <= 0) throw new Error(`Item ${index + 1}: Line total must be greater than 0 after discount`)
      })

      const newTotal = input.items.reduce((total, item) => {
        const quantity = item.quantity || 1
        const discount = item.discount_amount || 0
        return total + this.calculateLineTotal(item.unit_price, quantity, discount)
      }, 0)

      const { error: updateError } = await supabase
        .from('quotations')
        .update({
          expiry_date: input.expiry_date !== undefined ? input.expiry_date : existing.expiry_date,
          total_amount: newTotal,
          notes: input.notes !== undefined ? input.notes : existing.notes,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)

      if (updateError) throw new Error(`Failed to update quotation: ${updateError.message}`)

      const { error: deleteError } = await supabase.from('quotation_items').delete().eq('quotation_id', id)
      if (deleteError) throw new Error(`Failed to update quotation items: ${deleteError.message}`)

      for (let i = 0; i < input.items.length; i++) {
        const item = input.items[i]!
        const quantity = item.quantity || 1
        const discount = item.discount_amount || 0
        const lineTotal = this.calculateLineTotal(item.unit_price, quantity, discount)

        const { error: itemError } = await supabase.from('quotation_items').insert({
          quotation_id: id,
          plot_id: item.plot_id,
          unit_price: item.unit_price,
          quantity,
          discount_amount: discount,
          line_total: lineTotal,
          item_order: i + 1,
          updated_at: new Date().toISOString()
        })

        if (itemError) throw new Error(`Failed to update quotation item ${i + 1}: ${itemError.message}`)
      }
    } else {
      const { error: updateError } = await supabase
        .from('quotations')
        .update({
          expiry_date: input.expiry_date !== undefined ? input.expiry_date : existing.expiry_date,
          notes: input.notes !== undefined ? input.notes : existing.notes,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)

      if (updateError) throw new Error(`Failed to update quotation: ${updateError.message}`)
    }

    const updated = await this.getQuotation(id, userId, userRole, organizationId)
    if (!updated) throw new Error('Failed to retrieve updated quotation')
    return updated
  }

  static async removeQuotationItem(
    quotationId: string,
    plotId: string,
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<Record<string, unknown>> {
    if (!quotationId?.trim()) throw new Error('Quotation ID is required')
    if (!plotId?.trim()) throw new Error('Plot ID is required')

    const quotation = await this.getQuotation(quotationId, userId, userRole, organizationId)
    if (!quotation) throw new Error('Quotation not found')

    const items = (quotation.items as Record<string, unknown>[]) || []
    const itemToRemove = items.find((item) => item.plot_id === plotId)
    if (!itemToRemove) return quotation

    const { error: deleteError } = await supabase
      .from('quotation_items')
      .delete()
      .eq('quotation_id', quotationId)
      .eq('plot_id', plotId)

    if (deleteError) throw new Error(`Failed to remove quotation item: ${deleteError.message}`)

    const remainingItems = items.filter((item) => item.plot_id !== plotId)
    const newTotal = remainingItems.reduce((total, item) => total + Number(item.line_total || 0), 0)

    const { error: updateError } = await supabase
      .from('quotations')
      .update({
        total_amount: newTotal,
        updated_at: new Date().toISOString()
      })
      .eq('id', quotationId)

    if (updateError) throw new Error(`Failed to update quotation total: ${updateError.message}`)

    const updated = await this.getQuotation(quotationId, userId, userRole, organizationId)
    if (!updated) throw new Error('Failed to retrieve updated quotation')
    return updated
  }

  static async removeQuotationItemsByPlotIds(
    quotationId: string,
    plotIds: string[],
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<Record<string, unknown>> {
    if (!quotationId?.trim()) throw new Error('Quotation ID is required')
    if (!plotIds?.length) {
      const q = await this.getQuotation(quotationId, userId, userRole, organizationId)
      if (!q) throw new Error('Quotation not found')
      return q
    }

    const quotation = await this.getQuotation(quotationId, userId, userRole, organizationId)
    if (!quotation) throw new Error('Quotation not found')

    const { error: deleteError } = await supabase
      .from('quotation_items')
      .delete()
      .eq('quotation_id', quotationId)
      .in('plot_id', plotIds)

    if (deleteError) throw new Error(`Failed to remove quotation items: ${deleteError.message}`)

    const items = (quotation.items as Record<string, unknown>[]) || []
    const remainingItems = items.filter((item) => !plotIds.includes(item.plot_id as string))
    const newTotal = remainingItems.reduce((total, item) => total + Number(item.line_total || 0), 0)

    const { error: updateError } = await supabase
      .from('quotations')
      .update({
        total_amount: newTotal,
        updated_at: new Date().toISOString()
      })
      .eq('id', quotationId)

    if (updateError) throw new Error(`Failed to update quotation total: ${updateError.message}`)

    const updated = await this.getQuotation(quotationId, userId, userRole, organizationId)
    if (!updated) throw new Error('Failed to retrieve updated quotation')
    return updated
  }
}
