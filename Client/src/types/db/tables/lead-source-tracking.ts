export type LeadSourceTrackingRow = {
  id: number
  lead_id: string
  source_name: string
  source_count: number
  created_at: string
  updated_at: string
}

export type LeadSourceTrackingInsert = {
  id?: number
  lead_id: string
  source_name: string
  source_count?: number
  created_at?: string
  updated_at?: string
}

export type LeadSourceTrackingUpdate = {
  id?: number
  lead_id?: string
  source_name?: string
  source_count?: number
  created_at?: string
  updated_at?: string
}
