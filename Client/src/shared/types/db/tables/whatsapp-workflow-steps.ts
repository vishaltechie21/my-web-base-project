import type { Json } from '@shared/types/db/json'

export type WhatsAppWorkflowStepRow = {
  created_at: string | null
  delay_minutes: number | null
  id: string
  metadata: Json | null
  step_order: number
  template_name: string
  updated_at: string | null
  workflow_id: string | null
}

export type WhatsAppWorkflowStepInsert = {
  created_at?: string | null
  delay_minutes?: number | null
  id?: string
  metadata?: Json | null
  step_order: number
  template_name: string
  updated_at?: string | null
  workflow_id?: string | null
}

export type WhatsAppWorkflowStepUpdate = {
  created_at?: string | null
  delay_minutes?: number | null
  id?: string
  metadata?: Json | null
  step_order?: number
  template_name?: string
  updated_at?: string | null
  workflow_id?: string | null
}
