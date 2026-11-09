import type { Json } from '@shared/types/db/json'

export type TimelineEventRow = {
  agent_id: string
  created_at: string | null
  description: string | null
  duration: number | null
  entity_type: string
  event_date: string | null
  event_subtype: string
  event_type: string
  id: string
  is_private: boolean | null
  lead_id: string | null
  metadata: Json | null
  organization_id: string
  outcome: string | null
  priority: string | null
  title: string
  updated_at: string | null
}

export type TimelineEventInsert = {
  agent_id: string
  created_at?: string | null
  description?: string | null
  duration?: number | null
  entity_type?: string
  event_date?: string | null
  event_subtype: string
  event_type: string
  id?: string
  is_private?: boolean | null
  lead_id?: string | null
  metadata?: Json | null
  organization_id: string
  outcome?: string | null
  priority?: string | null
  title: string
  updated_at?: string | null
}

export type TimelineEventUpdate = {
  agent_id?: string
  created_at?: string | null
  description?: string | null
  duration?: number | null
  entity_type?: string
  event_date?: string | null
  event_subtype?: string
  event_type?: string
  id?: string
  is_private?: boolean | null
  lead_id?: string | null
  metadata?: Json | null
  organization_id?: string
  outcome?: string | null
  priority?: string | null
  title?: string
  updated_at?: string | null
}
