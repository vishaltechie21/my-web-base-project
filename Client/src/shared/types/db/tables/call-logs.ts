import type { Json } from '@shared/types/db/json'

export type CallLogRow = {
  agent_id: string | null
  call_duration: number | null
  call_end_time: string | null
  call_outcome: string | null
  call_start_time: string | null
  call_status: string
  call_type: string
  called_number: string | null
  caller_number: string | null
  calling_platform: string | null
  created_at: string | null
  description: string | null
  id: string
  lead_id: string | null
  notes: string | null
  organization_id: string
  rating: number | null
  recording_url: string | null
  smartflo_call_id: string
  tata_agent_id: string | null
  tata_agent_name: string | null
  tata_agent_number: string | null
  webhook_metadata: Json | null
}

export type CallLogInsert = {
  agent_id?: string | null
  call_duration?: number | null
  call_end_time?: string | null
  call_outcome?: string | null
  call_start_time?: string | null
  call_status: string
  call_type: string
  called_number?: string | null
  caller_number?: string | null
  calling_platform?: string | null
  created_at?: string | null
  description?: string | null
  id?: string
  lead_id?: string | null
  notes?: string | null
  organization_id: string
  rating?: number | null
  recording_url?: string | null
  smartflo_call_id: string
  tata_agent_id?: string | null
  tata_agent_name?: string | null
  tata_agent_number?: string | null
  webhook_metadata?: Json | null
}

export type CallLogUpdate = {
  agent_id?: string | null
  call_duration?: number | null
  call_end_time?: string | null
  call_outcome?: string | null
  call_start_time?: string | null
  call_status?: string
  call_type?: string
  called_number?: string | null
  caller_number?: string | null
  calling_platform?: string | null
  created_at?: string | null
  description?: string | null
  id?: string
  lead_id?: string | null
  notes?: string | null
  organization_id?: string
  rating?: number | null
  recording_url?: string | null
  smartflo_call_id?: string
  tata_agent_id?: string | null
  tata_agent_name?: string | null
  tata_agent_number?: string | null
  webhook_metadata?: Json | null
}
