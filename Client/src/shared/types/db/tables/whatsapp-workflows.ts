import type { Json } from '@shared/types/db/json'

export type WhatsAppWorkflowRow = {
  created_at: string | null
  id: string
  is_active: boolean | null
  metadata: Json | null
  name: string
  organization_id: string | null
  trigger_type: string
  updated_at: string | null
}

export type WhatsAppWorkflowInsert = {
  created_at?: string | null
  id?: string
  is_active?: boolean | null
  metadata?: Json | null
  name: string
  organization_id?: string | null
  trigger_type: string
  updated_at?: string | null
}

export type WhatsAppWorkflowUpdate = {
  created_at?: string | null
  id?: string
  is_active?: boolean | null
  metadata?: Json | null
  name?: string
  organization_id?: string | null
  trigger_type?: string
  updated_at?: string | null
}
