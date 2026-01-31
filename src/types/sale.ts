// Sale interfaces matching database schema
// Based on sales and sale_items tables

export interface Sale {
  id: string
  lead_id: string
  quotation_id: string | null
  sale_date: string
  total_amount: number
  sold_to: string | null
  sold_by: string | null
  notes: string | null
  expected_registry_date: string | null
  created_by: string
  created_at: string
  updated_at: string
}

export interface SaleItem {
  id: string
  sale_id: string
  plot_id: string
  sold_price: number
  item_order: number
  created_at: string
  updated_at: string
}

// Sale with items (for queries with joins)
export interface SaleWithItems extends Sale {
  items: SaleItem[]
}

// Input types for creating sales
export interface CreateSaleItemInput {
  plot_id: string
  sold_price: number // Price at which this specific unit was sold
}

export interface CreateSaleInput {
  lead_id: string
  quotation_id?: string | null // Optional reference to quotation
  sale_date?: string // Optional, defaults to today
  items: CreateSaleItemInput[] // At least one item required
  sold_to?: string | null
  sold_by?: string | null
  notes?: string | null
  expected_registry_date?: string | null
  created_by: string
  total_amount?: number // Optional override for auto-calculated total
}

// Input types for updating sales
export interface UpdateSaleInput {
  sale_date?: string
  sold_to?: string | null
  sold_by?: string | null
  notes?: string | null
  expected_registry_date?: string | null
  // items cannot be updated after sale is created
  // total_amount is calculated automatically from items
}

