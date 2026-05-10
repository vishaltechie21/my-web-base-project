// Quotation interfaces matching database schema
// Based on quotations and quotation_items tables

export interface Quotation {
  id: string
  lead_id: string
  project_id: string
  quotation_number: string | null
  quotation_date: string
  expiry_date: string | null
  total_amount: number
  notes: string | null
  created_by: string
  created_at: string
  updated_at: string
}

export interface QuotationItem {
  id: string
  quotation_id: string
  plot_id: string
  unit_price: number
  quantity: number
  discount_amount: number
  line_total: number
  item_order: number
  created_at: string
  updated_at: string
}

// Quotation with items (for queries with joins)
export interface QuotationWithItems extends Quotation {
  items: QuotationItem[]
}

// Input types for creating quotations
export interface CreateQuotationItemInput {
  plot_id: string
  unit_price: number
  quantity?: number // Defaults to 1
  discount_amount?: number // Defaults to 0
}

export interface CreateQuotationInput {
  lead_id: string
  project_id: string
  quotation_number?: string // Optional, will be auto-generated if not provided
  quotation_date?: string // Optional, defaults to today
  expiry_date?: string | null
  items: CreateQuotationItemInput[] // At least one item required
  notes?: string | null
  created_by: string
}

// Input types for updating quotations
export interface UpdateQuotationItemInput {
  id?: string // If provided, updates existing item
  plot_id: string
  unit_price: number
  quantity?: number
  discount_amount?: number
}

export interface UpdateQuotationInput {
  expiry_date?: string | null
  items?: UpdateQuotationItemInput[] // If provided, replaces all items
  notes?: string | null
  // total_amount is calculated automatically from items
}

