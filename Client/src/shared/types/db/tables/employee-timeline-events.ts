import type { Json } from '@shared/types/db/json'

export type EmployeeTimelineEventRow = {
  created_at: string | null
  created_by: string | null
  description: string | null
  duration: number | null
  employee_id: string
  event_date: string | null
  event_subtype: string | null
  event_type: string
  id: string
  is_private: boolean | null
  metadata: Json | null
  notes: string | null
  organization_id: string
  outcome: string | null
  priority: string | null
  title: string
  updated_at: string | null
}

export type EmployeeTimelineEventInsert = {
  created_at?: string | null
  created_by?: string | null
  description?: string | null
  duration?: number | null
  employee_id: string
  event_date?: string | null
  event_subtype?: string | null
  event_type: string
  id?: string
  is_private?: boolean | null
  metadata?: Json | null
  notes?: string | null
  organization_id: string
  outcome?: string | null
  priority?: string | null
  title: string
  updated_at?: string | null
}

export type EmployeeTimelineEventUpdate = {
  created_at?: string | null
  created_by?: string | null
  description?: string | null
  duration?: number | null
  employee_id?: string
  event_date?: string | null
  event_subtype?: string | null
  event_type?: string
  id?: string
  is_private?: boolean | null
  metadata?: Json | null
  notes?: string | null
  organization_id?: string
  outcome?: string | null
  priority?: string | null
  title?: string
  updated_at?: string | null
}
