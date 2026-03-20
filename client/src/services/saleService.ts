import { supabase } from '../../../supabase/lib/supabase'
import type {
  Sale,
  SaleItem,
  SaleWithItems,
  CreateSaleInput,
  CreateSaleItemInput,
  UpdateSaleInput
} from '../types/sale'
import { ProjectService } from './projectService'
import type { CrmUserProfile } from '../types/user'
import { unitReleaseRequestService } from './unitReleaseRequestService'

export class SaleService {
  /**
   * Calculate total amount from sale items
   */
  private static calculateTotalAmount(items: CreateSaleItemInput[]): number {
    return items.reduce((total, item) => total + item.sold_price, 0)
  }

  /**
   * Validate sale input
   */
  private static validateSaleInput(input: CreateSaleInput): void {
    if (!input.lead_id || !input.lead_id.trim()) {
      throw new Error('Lead ID is required')
    }

    if (!input.items || input.items.length === 0) {
      throw new Error('At least one sale item is required')
    }

    if (!input.created_by || !input.created_by.trim()) {
      throw new Error('Created by user ID is required')
    }

    // Validate each item
    input.items.forEach((item, index) => {
      if (!item.plot_id || !item.plot_id.trim()) {
        throw new Error(`Item ${index + 1}: Plot ID is required`)
      }

      if (!item.sold_price || item.sold_price <= 0) {
        throw new Error(`Item ${index + 1}: Sold price must be greater than 0`)
      }
    })
  }

  /**
   * Create a new sale with items and update plots
   */
  static async createSale(input: CreateSaleInput, profile: CrmUserProfile): Promise<SaleWithItems> {
    let saleData: Sale | null = null

    try {
      // Validate input
      this.validateSaleInput(input)

      // Check for pending release requests BEFORE creating the sale
      // This prevents creating a sale for units that have pending release requests
      const plotIds = input.items.map(item => item.plot_id)
      const pendingRequests = await unitReleaseRequestService.checkPendingReleaseRequests(plotIds)

      if (pendingRequests.size > 0) {
        const affectedUnits = Array.from(pendingRequests.values())
          .map(req => `${req.plot_number} (${req.reason})`)
          .join(', ')
        throw new Error(
          `Cannot create sale: The following units have pending release requests and cannot be sold: ${affectedUnits}. Please wait for the release request to be processed.`
        )
      }

      // Calculate total amount (use provided override or calculate from items)
      const totalAmount = input.total_amount !== undefined ? input.total_amount : this.calculateTotalAmount(input.items)

      // Set sale date (default to today)
      const saleDate = input.sale_date || new Date().toISOString().split('T')[0]

      // Create sale record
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
          created_by: input.created_by,
          updated_at: new Date().toISOString()
        })
        .select()
        .single()

      if (saleError) {
        console.error('Error creating sale:', saleError)
        throw new Error(`Failed to create sale: ${saleError.message}`)
      }

      if (!saleDataResult) {
        throw new Error('Failed to create sale')
      }

      saleData = saleDataResult as Sale

      // Create sale items and update plots
      const items: SaleItem[] = []

      for (let i = 0; i < input.items.length; i++) {
        const item = input.items[i]

        // Create sale item
        const { data: itemData, error: itemError } = await supabase
          .from('sale_items')
          .insert({
            sale_id: saleData.id,
            plot_id: item.plot_id,
            sold_price: item.sold_price,
            item_order: i + 1,
            updated_at: new Date().toISOString()
          })
          .select()
          .single()

        if (itemError) {
          console.error(`Error creating sale item ${i + 1}:`, itemError)
          // Cleanup: delete sale and any items created so far
          await supabase.from('sales').delete().eq('id', saleData.id)
          throw new Error(`Failed to create sale item ${i + 1}: ${itemError.message}`)
        }

        if (itemData) {
          items.push(itemData as SaleItem)

          // Update plot: mark as sold and update price
          // If this fails (e.g., due to pending release request), rollback the sale
          try {
            await ProjectService.updatePlot(
              item.plot_id,
              {
                status: 'sold',
                price: item.sold_price,
                sold_to: input.sold_to || undefined,
                sold_by: input.sold_by || undefined,
                hold_by: null,
                hold_valid_till: null,
                expected_registry_date: input.expected_registry_date || undefined,
                exclude_lead_id: input.lead_id
              },
              profile
            )
          } catch (plotError) {
            console.error(`Error updating plot ${item.plot_id}:`, plotError)
            // Rollback: delete sale and all sale items
            if (saleData) {
              await supabase.from('sale_items').delete().eq('sale_id', saleData.id)
              await supabase.from('sales').delete().eq('id', saleData.id)
            }

            const errorMessage = plotError instanceof Error ? plotError.message : `Failed to update plot ${item.plot_id}`
            throw new Error(`Cannot complete sale: ${errorMessage}`)
          }
        }
      }

      // Update lead's deal_value to match sale total
      const { error: leadUpdateError } = await supabase
        .from('leads')
        .update({
          deal_value: totalAmount,
          updated_at: new Date().toISOString()
        })
        .eq('id', input.lead_id)

      if (leadUpdateError) {
        console.error('Error updating lead deal_value:', leadUpdateError)
        // Don't fail the sale if lead update fails, just log it
        console.warn('Sale created but lead deal_value was not updated')
      }

      return {
        ...saleData,
        items
      }
    } catch (error) {
      console.error('Error in createSale:', error)
      // Ensure cleanup if sale was created but something failed
      if (saleData) {
        try {
          await supabase.from('sale_items').delete().eq('sale_id', saleData.id)
          await supabase.from('sales').delete().eq('id', saleData.id)
        } catch (cleanupError) {
          console.error('Error during sale cleanup:', cleanupError)
        }
      }
      throw error
    }
  }

  /**
   * Get sale by ID with items
   */
  static async getSale(id: string): Promise<SaleWithItems | null> {
    try {
      if (!id || !id.trim()) {
        throw new Error('Sale ID is required')
      }

      // Get sale
      const { data: saleData, error: saleError } = await supabase
        .from('sales')
        .select('*')
        .eq('id', id)
        .single()

      if (saleError) {
        if (saleError.code === 'PGRST116') {
          // No rows returned
          return null
        }
        console.error('Error fetching sale:', saleError)
        throw new Error(`Failed to fetch sale: ${saleError.message}`)
      }

      if (!saleData) {
        return null
      }

      // Get sale items
      const { data: itemsData, error: itemsError } = await supabase
        .from('sale_items')
        .select('*')
        .eq('sale_id', id)
        .order('item_order', { ascending: true })

      if (itemsError) {
        console.error('Error fetching sale items:', itemsError)
        throw new Error(`Failed to fetch sale items: ${itemsError.message}`)
      }

      return {
        ...(saleData as Sale),
        items: (itemsData as SaleItem[]) || []
      }
    } catch (error) {
      console.error('Error in getSale:', error)
      throw error
    }
  }

  /**
   * Get sale for a lead (should be one per Closed Won deal)
   */
  static async getLeadSale(leadId: string): Promise<SaleWithItems | null> {
    try {
      if (!leadId || !leadId.trim()) {
        throw new Error('Lead ID is required')
      }

      // Get sale for this lead (should be only one)
      const { data: saleData, error: saleError } = await supabase
        .from('sales')
        .select('*')
        .eq('lead_id', leadId)
        .order('sale_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1)
        .single()

      if (saleError) {
        if (saleError.code === 'PGRST116') {
          // No rows returned
          return null
        }
        console.error('Error fetching sale:', saleError)
        throw new Error(`Failed to fetch sale: ${saleError.message}`)
      }

      if (!saleData) {
        return null
      }

      // Get sale items
      const { data: itemsData, error: itemsError } = await supabase
        .from('sale_items')
        .select('*')
        .eq('sale_id', saleData.id)
        .order('item_order', { ascending: true })

      if (itemsError) {
        console.error('Error fetching sale items:', itemsError)
        throw new Error(`Failed to fetch sale items: ${itemsError.message}`)
      }

      return {
        ...(saleData as Sale),
        items: (itemsData as SaleItem[]) || []
      }
    } catch (error) {
      console.error('Error in getLeadSale:', error)
      throw error
    }
  }

  /**
   * Update sale (only non-item fields can be updated)
   */
  static async updateSale(id: string, input: UpdateSaleInput): Promise<SaleWithItems> {
    try {
      if (!id || !id.trim()) {
        throw new Error('Sale ID is required')
      }

      // Check if sale exists
      const existing = await this.getSale(id)
      if (!existing) {
        throw new Error('Sale not found')
      }

      // Update sale (items cannot be updated after creation)
      const { error: updateError } = await supabase
        .from('sales')
        .update({
          sale_date: input.sale_date !== undefined ? input.sale_date : existing.sale_date,
          sold_to: input.sold_to !== undefined ? input.sold_to : existing.sold_to,
          sold_by: input.sold_by !== undefined ? input.sold_by : existing.sold_by,
          notes: input.notes !== undefined ? input.notes : existing.notes,
          expected_registry_date: input.expected_registry_date !== undefined ? input.expected_registry_date : existing.expected_registry_date,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)

      if (updateError) {
        console.error('Error updating sale:', updateError)
        throw new Error(`Failed to update sale: ${updateError.message}`)
      }

      // If sold_to or sold_by changed, update lead's deal_value if it matches sale total
      const updated = await this.getSale(id)
      if (!updated) {
        throw new Error('Failed to retrieve updated sale')
      }

      return updated
    } catch (error) {
      console.error('Error in updateSale:', error)
      throw error
    }
  }
}

