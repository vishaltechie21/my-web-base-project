import { supabase } from '../../supabase/lib/supabase'
import type {
  Quotation,
  QuotationItem,
  QuotationWithItems,
  CreateQuotationInput,
  UpdateQuotationInput,
  CreateQuotationItemInput,
  UpdateQuotationItemInput
} from '../types/quotation'

export class QuotationService {
  /**
   * Calculate line total for a quotation item
   */
  private static calculateLineTotal(
    unitPrice: number,
    quantity: number,
    discountAmount: number
  ): number {
    return unitPrice * quantity - discountAmount
  }

  /**
   * Calculate total amount from quotation items
   */
  private static calculateTotalAmount(items: CreateQuotationItemInput[]): number {
    return items.reduce((total, item) => {
      const quantity = item.quantity || 1
      const discount = item.discount_amount || 0
      const lineTotal = this.calculateLineTotal(item.unit_price, quantity, discount)
      return total + lineTotal
    }, 0)
  }

  /**
   * Generate unique quotation number
   * Format: QTN-YYYYMMDD-001 (e.g., QTN-20241201-001)
   */
  private static async generateQuotationNumber(): Promise<string> {
    try {
      const today = new Date()
      const datePrefix = `QTN-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`

      // Get count of quotations created today with this prefix
      const { data: existingQuotations } = await supabase
        .from('quotations')
        .select('quotation_number')
        .like('quotation_number', `${datePrefix}%`)

      const count = (existingQuotations?.length || 0) + 1
      const sequence = String(count).padStart(3, '0')

      return `${datePrefix}-${sequence}`
    } catch (error) {
      console.error('Error generating quotation number:', error)
      // Fallback to timestamp-based number
      const today = new Date()
      const timestamp = today.getTime().toString().slice(-6)
      return `QTN-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}-${timestamp}`
    }
  }

  /**
   * Validate quotation input
   */
  private static validateQuotationInput(input: CreateQuotationInput): void {
    if (!input.lead_id || !input.lead_id.trim()) {
      throw new Error('Lead ID is required')
    }

    if (!input.project_id || !input.project_id.trim()) {
      throw new Error('Project ID is required')
    }

    if (!input.items || input.items.length === 0) {
      throw new Error('At least one quotation item is required')
    }

    if (!input.created_by || !input.created_by.trim()) {
      throw new Error('Created by user ID is required')
    }

    // Validate each item
    input.items.forEach((item, index) => {
      if (!item.plot_id || !item.plot_id.trim()) {
        throw new Error(`Item ${index + 1}: Plot ID is required`)
      }

      if (!item.unit_price || item.unit_price <= 0) {
        throw new Error(`Item ${index + 1}: Unit price must be greater than 0`)
      }

      const quantity = item.quantity || 1
      if (quantity <= 0) {
        throw new Error(`Item ${index + 1}: Quantity must be greater than 0`)
      }

      const discount = item.discount_amount || 0
      if (discount < 0) {
        throw new Error(`Item ${index + 1}: Discount amount cannot be negative`)
      }

      const lineTotal = this.calculateLineTotal(item.unit_price, quantity, discount)
      if (lineTotal <= 0) {
        throw new Error(`Item ${index + 1}: Line total must be greater than 0 after discount`)
      }
    })

    // Validate expiry date if provided
    if (input.expiry_date) {
      const quotationDate = input.quotation_date || new Date().toISOString().split('T')[0]
      const expiryDate = input.expiry_date
      if (expiryDate < quotationDate) {
        throw new Error('Expiry date must be on or after quotation date')
      }
    }
  }

  /**
   * Create a new quotation with items
   */
  static async createQuotation(input: CreateQuotationInput): Promise<QuotationWithItems> {
    try {
      // Validate input
      this.validateQuotationInput(input)

      // Generate quotation number if not provided
      let quotationNumber = input.quotation_number
      if (!quotationNumber) {
        quotationNumber = await this.generateQuotationNumber()
      }

      // Calculate total amount
      const totalAmount = this.calculateTotalAmount(input.items)

      // Set quotation date (default to today)
      const quotationDate = input.quotation_date || new Date().toISOString().split('T')[0]

      // Create quotation record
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
          created_by: input.created_by,
          updated_at: new Date().toISOString()
        })
        .select()
        .single()

      if (quotationError) {
        console.error('Error creating quotation:', quotationError)
        if (quotationError.code === '23505') {
          // Unique constraint violation (quotation_number)
          throw new Error('Quotation number already exists. Please try again.')
        }
        throw new Error(`Failed to create quotation: ${quotationError.message}`)
      }

      if (!quotationData) {
        throw new Error('Failed to create quotation')
      }

      // Create quotation items
      const items: QuotationItem[] = []
      for (let i = 0; i < input.items.length; i++) {
        const item = input.items[i]
        const quantity = item.quantity || 1
        const discount = item.discount_amount || 0
        const lineTotal = this.calculateLineTotal(item.unit_price, quantity, discount)

        const { data: itemData, error: itemError } = await supabase
          .from('quotation_items')
          .insert({
            quotation_id: quotationData.id,
            plot_id: item.plot_id,
            unit_price: item.unit_price,
            quantity: quantity,
            discount_amount: discount,
            line_total: lineTotal,
            item_order: i + 1,
            updated_at: new Date().toISOString()
          })
          .select()
          .single()

        if (itemError) {
          console.error(`Error creating quotation item ${i + 1}:`, itemError)
          // If items fail, try to delete the quotation (cleanup)
          await supabase.from('quotations').delete().eq('id', quotationData.id)
          throw new Error(`Failed to create quotation item ${i + 1}: ${itemError.message}`)
        }

        if (itemData) {
          items.push(itemData as QuotationItem)
        }
      }

      return {
        ...(quotationData as Quotation),
        items
      }
    } catch (error) {
      console.error('Error in createQuotation:', error)
      throw error
    }
  }

  /**
   * Get quotation by ID with items
   */
  static async getQuotation(id: string): Promise<QuotationWithItems | null> {
    try {
      if (!id || !id.trim()) {
        throw new Error('Quotation ID is required')
      }

      // Get quotation
      const { data: quotationData, error: quotationError } = await supabase
        .from('quotations')
        .select('*')
        .eq('id', id)
        .single()

      if (quotationError) {
        if (quotationError.code === 'PGRST116') {
          // No rows returned
          return null
        }
        console.error('Error fetching quotation:', quotationError)
        throw new Error(`Failed to fetch quotation: ${quotationError.message}`)
      }

      if (!quotationData) {
        return null
      }

      // Get quotation items
      const { data: itemsData, error: itemsError } = await supabase
        .from('quotation_items')
        .select('*')
        .eq('quotation_id', id)
        .order('item_order', { ascending: true })

      if (itemsError) {
        console.error('Error fetching quotation items:', itemsError)
        throw new Error(`Failed to fetch quotation items: ${itemsError.message}`)
      }

      return {
        ...(quotationData as Quotation),
        items: (itemsData as QuotationItem[]) || []
      }
    } catch (error) {
      console.error('Error in getQuotation:', error)
      throw error
    }
  }

  /**
   * Get all quotations for a lead
   */
  static async getLeadQuotations(leadId: string): Promise<QuotationWithItems[]> {
    try {
      if (!leadId || !leadId.trim()) {
        throw new Error('Lead ID is required')
      }

      // Get quotations for this lead
      const { data: quotationsData, error: quotationsError } = await supabase
        .from('quotations')
        .select('*')
        .eq('lead_id', leadId)
        .order('quotation_date', { ascending: false })
        .order('created_at', { ascending: false })

      if (quotationsError) {
        console.error('Error fetching quotations:', quotationsError)
        throw new Error(`Failed to fetch quotations: ${quotationsError.message}`)
      }

      if (!quotationsData || quotationsData.length === 0) {
        return []
      }

      // Get items for all quotations
      const quotationIds = quotationsData.map(q => q.id)
      const { data: itemsData, error: itemsError } = await supabase
        .from('quotation_items')
        .select('*')
        .in('quotation_id', quotationIds)
        .order('quotation_id', { ascending: true })
        .order('item_order', { ascending: true })

      if (itemsError) {
        console.error('Error fetching quotation items:', itemsError)
        throw new Error(`Failed to fetch quotation items: ${itemsError.message}`)
      }

      // Group items by quotation_id
      const itemsMap = new Map<string, QuotationItem[]>()
      if (itemsData) {
        itemsData.forEach((item: QuotationItem) => {
          const existing = itemsMap.get(item.quotation_id) || []
          existing.push(item)
          itemsMap.set(item.quotation_id, existing)
        })
      }

      // Combine quotations with their items
      return quotationsData.map((quotation: Quotation) => ({
        ...quotation,
        items: itemsMap.get(quotation.id) || []
      }))
    } catch (error) {
      console.error('Error in getLeadQuotations:', error)
      throw error
    }
  }

  /**
   * Get latest quotation for a lead
   */
  static async getLatestQuotation(leadId: string): Promise<QuotationWithItems | null> {
    try {
      const quotations = await this.getLeadQuotations(leadId)
      return quotations.length > 0 ? quotations[0] : null
    } catch (error) {
      console.error('Error in getLatestQuotation:', error)
      throw error
    }
  }

  /**
   * Update quotation
   */
  static async updateQuotation(
    id: string,
    input: UpdateQuotationInput
  ): Promise<QuotationWithItems> {
    try {
      if (!id || !id.trim()) {
        throw new Error('Quotation ID is required')
      }

      // Check if quotation exists
      const existing = await this.getQuotation(id)
      if (!existing) {
        throw new Error('Quotation not found')
      }

      // If items are being updated, validate them
      if (input.items && input.items.length > 0) {
        input.items.forEach((item, index) => {
          if (!item.plot_id || !item.plot_id.trim()) {
            throw new Error(`Item ${index + 1}: Plot ID is required`)
          }

          if (!item.unit_price || item.unit_price <= 0) {
            throw new Error(`Item ${index + 1}: Unit price must be greater than 0`)
          }

          const quantity = item.quantity || 1
          if (quantity <= 0) {
            throw new Error(`Item ${index + 1}: Quantity must be greater than 0`)
          }

          const discount = item.discount_amount || 0
          if (discount < 0) {
            throw new Error(`Item ${index + 1}: Discount amount cannot be negative`)
          }

          const lineTotal = this.calculateLineTotal(item.unit_price, quantity, discount)
          if (lineTotal <= 0) {
            throw new Error(`Item ${index + 1}: Line total must be greater than 0 after discount`)
          }
        })

        // Calculate new total
        const newTotal = input.items.reduce((total, item) => {
          const quantity = item.quantity || 1
          const discount = item.discount_amount || 0
          const lineTotal = this.calculateLineTotal(item.unit_price, quantity, discount)
          return total + lineTotal
        }, 0)

        // Update quotation total_amount
        const { error: updateError } = await supabase
          .from('quotations')
          .update({
            expiry_date: input.expiry_date !== undefined ? input.expiry_date : existing.expiry_date,
            total_amount: newTotal,
            notes: input.notes !== undefined ? input.notes : existing.notes,
            updated_at: new Date().toISOString()
          })
          .eq('id', id)

        if (updateError) {
          console.error('Error updating quotation:', updateError)
          throw new Error(`Failed to update quotation: ${updateError.message}`)
        }

        // Delete existing items
        const { error: deleteError } = await supabase
          .from('quotation_items')
          .delete()
          .eq('quotation_id', id)

        if (deleteError) {
          console.error('Error deleting old quotation items:', deleteError)
          throw new Error(`Failed to update quotation items: ${deleteError.message}`)
        }

        // Create new items
        const items: QuotationItem[] = []
        for (let i = 0; i < input.items.length; i++) {
          const item = input.items[i]
          const quantity = item.quantity || 1
          const discount = item.discount_amount || 0
          const lineTotal = this.calculateLineTotal(item.unit_price, quantity, discount)

          const { data: itemData, error: itemError } = await supabase
            .from('quotation_items')
            .insert({
              quotation_id: id,
              plot_id: item.plot_id,
              unit_price: item.unit_price,
              quantity: quantity,
              discount_amount: discount,
              line_total: lineTotal,
              item_order: i + 1,
              updated_at: new Date().toISOString()
            })
            .select()
            .single()

          if (itemError) {
            console.error(`Error creating quotation item ${i + 1}:`, itemError)
            throw new Error(`Failed to update quotation item ${i + 1}: ${itemError.message}`)
          }

          if (itemData) {
            items.push(itemData as QuotationItem)
          }
        }

        // Return updated quotation
        const updated = await this.getQuotation(id)
        if (!updated) {
          throw new Error('Failed to retrieve updated quotation')
        }
        return updated
      } else {
        // Update only quotation fields (not items)
        const { error: updateError } = await supabase
          .from('quotations')
          .update({
            expiry_date: input.expiry_date !== undefined ? input.expiry_date : existing.expiry_date,
            notes: input.notes !== undefined ? input.notes : existing.notes,
            updated_at: new Date().toISOString()
          })
          .eq('id', id)

        if (updateError) {
          console.error('Error updating quotation:', updateError)
          throw new Error(`Failed to update quotation: ${updateError.message}`)
        }

        const updated = await this.getQuotation(id)
        if (!updated) {
          throw new Error('Failed to retrieve updated quotation')
        }
        return updated
      }
    } catch (error) {
      console.error('Error in updateQuotation:', error)
      throw error
    }
  }

  /**
   * Remove a plot/item from quotation and recalculate total
   */
  static async removeQuotationItem(
    quotationId: string,
    plotId: string
  ): Promise<QuotationWithItems> {
    try {
      if (!quotationId || !quotationId.trim()) {
        throw new Error('Quotation ID is required')
      }

      if (!plotId || !plotId.trim()) {
        throw new Error('Plot ID is required')
      }

      // Get current quotation with items
      const quotation = await this.getQuotation(quotationId)
      if (!quotation) {
        throw new Error('Quotation not found')
      }

      // Find the item to remove
      const itemToRemove = quotation.items.find(item => item.plot_id === plotId)
      if (!itemToRemove) {
        // Item doesn't exist, return as is
        return quotation
      }

      // Delete the quotation item
      const { error: deleteError } = await supabase
        .from('quotation_items')
        .delete()
        .eq('quotation_id', quotationId)
        .eq('plot_id', plotId)

      if (deleteError) {
        console.error('Error removing quotation item:', deleteError)
        throw new Error(`Failed to remove quotation item: ${deleteError.message}`)
      }

      // Get remaining items
      const remainingItems = quotation.items.filter(item => item.plot_id !== plotId)

      // Calculate new total from remaining items
      const newTotal = remainingItems.reduce((total, item) => total + item.line_total, 0)

      // Update quotation total_amount
      const { error: updateError } = await supabase
        .from('quotations')
        .update({
          total_amount: newTotal,
          updated_at: new Date().toISOString()
        })
        .eq('id', quotationId)

      if (updateError) {
        console.error('Error updating quotation total:', updateError)
        throw new Error(`Failed to update quotation total: ${updateError.message}`)
      }

      // Return updated quotation
      const updated = await this.getQuotation(quotationId)
      if (!updated) {
        throw new Error('Failed to retrieve updated quotation')
      }

      return updated
    } catch (error) {
      console.error('Error in removeQuotationItem:', error)
      throw error
    }
  }

  /**
   * Remove items from quotation by plot IDs and recalculate total
   */
  static async removeQuotationItemsByPlotIds(
    quotationId: string,
    plotIds: string[]
  ): Promise<QuotationWithItems> {
    try {
      if (!quotationId || !quotationId.trim()) {
        throw new Error('Quotation ID is required')
      }

      if (!plotIds || plotIds.length === 0) {
        // Nothing to remove
        const quotation = await this.getQuotation(quotationId)
        if (!quotation) {
          throw new Error('Quotation not found')
        }
        return quotation
      }

      // Get current quotation with items
      const quotation = await this.getQuotation(quotationId)
      if (!quotation) {
        throw new Error('Quotation not found')
      }

      // Delete the quotation items for these plot IDs
      const { error: deleteError } = await supabase
        .from('quotation_items')
        .delete()
        .eq('quotation_id', quotationId)
        .in('plot_id', plotIds)

      if (deleteError) {
        console.error('Error removing quotation items:', deleteError)
        throw new Error(`Failed to remove quotation items: ${deleteError.message}`)
      }

      // Get remaining items
      const remainingItems = quotation.items.filter(item => !plotIds.includes(item.plot_id))

      // Calculate new total from remaining items
      const newTotal = remainingItems.reduce((total, item) => total + item.line_total, 0)

      // Update quotation total_amount
      const { error: updateError } = await supabase
        .from('quotations')
        .update({
          total_amount: newTotal,
          updated_at: new Date().toISOString()
        })
        .eq('id', quotationId)

      if (updateError) {
        console.error('Error updating quotation total:', updateError)
        throw new Error(`Failed to update quotation total: ${updateError.message}`)
      }

      // Return updated quotation
      const updated = await this.getQuotation(quotationId)
      if (!updated) {
        throw new Error('Failed to retrieve updated quotation')
      }

      return updated
    } catch (error) {
      console.error('Error in removeQuotationItemsByPlotIds:', error)
      throw error
    }
  }
}

