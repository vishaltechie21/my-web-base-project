import type { PublicSchemaEnums } from './enums'
import type {
  LeadSourceTrackingInsert,
  LeadSourceTrackingRow,
  LeadSourceTrackingUpdate,
} from './tables/lead-source-tracking'
import type { LeadInsert, LeadRow, LeadUpdate } from './tables/leads'
import type { UserInsert, UserRow, UserUpdate } from './tables/users'
import type {
  UnitReleaseRequestInsert,
  UnitReleaseRequestRow,
  UnitReleaseRequestUpdate,
} from './tables/unit-release-requests'
import type {
  UnitTimelineEventInsert,
  UnitTimelineEventRow,
  UnitTimelineEventUpdate,
} from './tables/unit-timeline-events'
import type {
  TimelineEventInsert,
  TimelineEventRow,
  TimelineEventUpdate,
} from './tables/timeline-events'
import type { TimelineNoteInsert, TimelineNoteRow, TimelineNoteUpdate } from './tables/timeline-notes'
import type { CallLogInsert, CallLogRow, CallLogUpdate } from './tables/call-logs'
import type {
  EmployeeTimelineEventInsert,
  EmployeeTimelineEventRow,
  EmployeeTimelineEventUpdate,
} from './tables/employee-timeline-events'
import type {
  SubscriptionPlanInsert,
  SubscriptionPlanRow,
  SubscriptionPlanUpdate,
} from './tables/subscription-plans'
import type {
  WhatsAppWorkflowInsert,
  WhatsAppWorkflowRow,
  WhatsAppWorkflowUpdate,
} from './tables/whatsapp-workflows'
import type {
  WhatsAppWorkflowStepInsert,
  WhatsAppWorkflowStepRow,
  WhatsAppWorkflowStepUpdate,
} from './tables/whatsapp-workflow-steps'
import type {
  OrgSubscriptionHistoryInsert,
  OrgSubscriptionHistoryRow,
  OrgSubscriptionHistoryUpdate,
  OrgSubscriptionInsert,
  OrgSubscriptionRequestInsert,
  OrgSubscriptionRequestRow,
  OrgSubscriptionRequestUpdate,
  OrgSubscriptionRow,
  OrgSubscriptionUpdate,
  SubscriptionAddonModuleInsert,
  SubscriptionAddonModuleRow,
  SubscriptionAddonModuleUpdate,
  SubscriptionPlanTemplateInsert,
  SubscriptionPlanTemplateRow,
  SubscriptionPlanTemplateUpdate,
} from './tables/org-subscriptions'
type EmptyRel = []

type CorePublicTables = {
  lead_source_tracking: {
    Row: LeadSourceTrackingRow
    Insert: LeadSourceTrackingInsert
    Update: LeadSourceTrackingUpdate
    Relationships: EmptyRel
  }
  leads: {
    Row: LeadRow
    Insert: LeadInsert
    Update: LeadUpdate
    Relationships: EmptyRel
  }
  users: {
    Row: UserRow
    Insert: UserInsert
    Update: UserUpdate
    Relationships: EmptyRel
  }
  unit_release_requests: {
    Row: UnitReleaseRequestRow
    Insert: UnitReleaseRequestInsert
    Update: UnitReleaseRequestUpdate
    Relationships: EmptyRel
  }
  unit_timeline_events: {
    Row: UnitTimelineEventRow
    Insert: UnitTimelineEventInsert
    Update: UnitTimelineEventUpdate
    Relationships: EmptyRel
  }
  timeline_events: {
    Row: TimelineEventRow
    Insert: TimelineEventInsert
    Update: TimelineEventUpdate
    Relationships: EmptyRel
  }
  timeline_notes: {
    Row: TimelineNoteRow
    Insert: TimelineNoteInsert
    Update: TimelineNoteUpdate
    Relationships: EmptyRel
  }
  call_logs: {
    Row: CallLogRow
    Insert: CallLogInsert
    Update: CallLogUpdate
    Relationships: EmptyRel
  }
  employee_timeline_events: {
    Row: EmployeeTimelineEventRow
    Insert: EmployeeTimelineEventInsert
    Update: EmployeeTimelineEventUpdate
    Relationships: EmptyRel
  }
  subscription_plans: {
    Row: SubscriptionPlanRow
    Insert: SubscriptionPlanInsert
    Update: SubscriptionPlanUpdate
    Relationships: EmptyRel
  }
  subscription_plan_templates: {
    Row: SubscriptionPlanTemplateRow
    Insert: SubscriptionPlanTemplateInsert
    Update: SubscriptionPlanTemplateUpdate
    Relationships: EmptyRel
  }
  subscription_addon_modules: {
    Row: SubscriptionAddonModuleRow
    Insert: SubscriptionAddonModuleInsert
    Update: SubscriptionAddonModuleUpdate
    Relationships: EmptyRel
  }
  org_subscriptions: {
    Row: OrgSubscriptionRow
    Insert: OrgSubscriptionInsert
    Update: OrgSubscriptionUpdate
    Relationships: EmptyRel
  }
  org_subscription_history: {
    Row: OrgSubscriptionHistoryRow
    Insert: OrgSubscriptionHistoryInsert
    Update: OrgSubscriptionHistoryUpdate
    Relationships: EmptyRel
  }
  org_subscription_requests: {
    Row: OrgSubscriptionRequestRow
    Insert: OrgSubscriptionRequestInsert
    Update: OrgSubscriptionRequestUpdate
    Relationships: EmptyRel
  }
  whatsapp_workflows: {
    Row: WhatsAppWorkflowRow
    Insert: WhatsAppWorkflowInsert
    Update: WhatsAppWorkflowUpdate
    Relationships: EmptyRel
  }
  whatsapp_workflow_steps: {
    Row: WhatsAppWorkflowStepRow
    Insert: WhatsAppWorkflowStepInsert
    Update: WhatsAppWorkflowStepUpdate
    Relationships: EmptyRel
  }
}

/**
 * Application-level database row shapes (for `Database['public']['Tables'][â€¦]`).
 * The Supabase client is intentionally untyped (`createClient` without generic) so
 * relational queries and rarely-used tables do not require a 5k-line schema file.
 */
export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '13.0.5'
  }
  public: {
    Tables: CorePublicTables
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: PublicSchemaEnums
    CompositeTypes: {
      [_ in never]: never
    }
  }
}


