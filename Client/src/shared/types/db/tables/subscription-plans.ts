import type { Json } from '@shared/types/db/json'

export type SubscriptionPlanRow = {
  created_at: string | null
  duration_days: number
  features: Json | null
  id: string
  max_active_listings: number
  plan_name: string
  price: number | null
  status: string
  updated_at: string | null
}

export type SubscriptionPlanInsert = {
  created_at?: string | null
  duration_days: number
  features?: Json | null
  id?: string
  max_active_listings: number
  plan_name: string
  price?: number | null
  status?: string
  updated_at?: string | null
}

export type SubscriptionPlanUpdate = {
  created_at?: string | null
  duration_days?: number
  features?: Json | null
  id?: string
  max_active_listings?: number
  plan_name?: string
  price?: number | null
  status?: string
  updated_at?: string | null
}
