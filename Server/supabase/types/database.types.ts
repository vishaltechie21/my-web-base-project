export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      ad_accounts: {
        Row: {
          access_token: string | null
          account_id: string
          account_name: string
          app_id: string | null
          app_secret: string | null
          created_at: string
          id: string
          is_active: boolean | null
          last_sync_at: string | null
          page_id: string | null
          page_token: string | null
          platform: string
          platform_data: Json | null
          refresh_token: string | null
          rule_id: string | null
          token_expires_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          access_token?: string | null
          account_id: string
          account_name: string
          app_id?: string | null
          app_secret?: string | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          last_sync_at?: string | null
          page_id?: string | null
          page_token?: string | null
          platform: string
          platform_data?: Json | null
          refresh_token?: string | null
          rule_id?: string | null
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string | null
          account_id?: string
          account_name?: string
          app_id?: string | null
          app_secret?: string | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          last_sync_at?: string | null
          page_id?: string | null
          page_token?: string | null
          platform?: string
          platform_data?: Json | null
          refresh_token?: string | null
          rule_id?: string | null
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_accounts_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "assignment_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_sync_logs: {
        Row: {
          ad_account_id: string
          created_at: string
          error_message: string | null
          id: string
          platform: string
          records_imported: number | null
          records_processed: number | null
          records_updated: number | null
          status: string
          sync_completed_at: string | null
          sync_started_at: string
          sync_type: string
        }
        Insert: {
          ad_account_id: string
          created_at?: string
          error_message?: string | null
          id?: string
          platform: string
          records_imported?: number | null
          records_processed?: number | null
          records_updated?: number | null
          status: string
          sync_completed_at?: string | null
          sync_started_at?: string
          sync_type: string
        }
        Update: {
          ad_account_id?: string
          created_at?: string
          error_message?: string | null
          id?: string
          platform?: string
          records_imported?: number | null
          records_processed?: number | null
          records_updated?: number | null
          status?: string
          sync_completed_at?: string | null
          sync_started_at?: string
          sync_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_sync_logs_ad_account_id_fkey"
            columns: ["ad_account_id"]
            isOneToOne: false
            referencedRelation: "ad_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_call_logs: {
        Row: {
          a_leg_request_uuid: string | null
          a_leg_uuid: string | null
          agent_id: string
          agent_name: string | null
          answer_time: string | null
          bill_duration: number | null
          bulk_lead_ids: string[] | null
          bulk_session_id: string | null
          call_duration: number | null
          call_end_time: string | null
          call_outcome: string | null
          call_start_time: string
          call_status: string
          call_timeline: Json | null
          call_type: string | null
          call_uuid: string | null
          called_number: string | null
          caller_id_name: string | null
          caller_number: string | null
          calling_platform: string | null
          conversation_transcript: Json | null
          cost_per_minute: number | null
          created_at: string | null
          direction: string | null
          hangup_cause: string | null
          hangup_cause_code: number | null
          hangup_cause_name: string | null
          hangup_source: string | null
          id: string
          lead_id: string | null
          openai_session_id: string | null
          organization_id: string
          origination_region: string | null
          phone_number: string
          raw_webhook_payload: Json | null
          recording_url: string | null
          ring_duration: number | null
          ringing_time: string | null
          session_id: string
          smartflo_call_id: string | null
          stream_url: string | null
          streaming_cost: number | null
          talk_duration: number | null
          termination_number: string | null
          termination_region: string | null
          tokens_used: number | null
          total_cost: number | null
          updated_at: string | null
          vobiz_account_id: string | null
          vobiz_cdr_id: number | null
        }
        Insert: {
          a_leg_request_uuid?: string | null
          a_leg_uuid?: string | null
          agent_id: string
          agent_name?: string | null
          answer_time?: string | null
          bill_duration?: number | null
          bulk_lead_ids?: string[] | null
          bulk_session_id?: string | null
          call_duration?: number | null
          call_end_time?: string | null
          call_outcome?: string | null
          call_start_time: string
          call_status?: string
          call_timeline?: Json | null
          call_type?: string | null
          call_uuid?: string | null
          called_number?: string | null
          caller_id_name?: string | null
          caller_number?: string | null
          calling_platform?: string | null
          conversation_transcript?: Json | null
          cost_per_minute?: number | null
          created_at?: string | null
          direction?: string | null
          hangup_cause?: string | null
          hangup_cause_code?: number | null
          hangup_cause_name?: string | null
          hangup_source?: string | null
          id?: string
          lead_id?: string | null
          openai_session_id?: string | null
          organization_id: string
          origination_region?: string | null
          phone_number: string
          raw_webhook_payload?: Json | null
          recording_url?: string | null
          ring_duration?: number | null
          ringing_time?: string | null
          session_id: string
          smartflo_call_id?: string | null
          stream_url?: string | null
          streaming_cost?: number | null
          talk_duration?: number | null
          termination_number?: string | null
          termination_region?: string | null
          tokens_used?: number | null
          total_cost?: number | null
          updated_at?: string | null
          vobiz_account_id?: string | null
          vobiz_cdr_id?: number | null
        }
        Update: {
          a_leg_request_uuid?: string | null
          a_leg_uuid?: string | null
          agent_id?: string
          agent_name?: string | null
          answer_time?: string | null
          bill_duration?: number | null
          bulk_lead_ids?: string[] | null
          bulk_session_id?: string | null
          call_duration?: number | null
          call_end_time?: string | null
          call_outcome?: string | null
          call_start_time?: string
          call_status?: string
          call_timeline?: Json | null
          call_type?: string | null
          call_uuid?: string | null
          called_number?: string | null
          caller_id_name?: string | null
          caller_number?: string | null
          calling_platform?: string | null
          conversation_transcript?: Json | null
          cost_per_minute?: number | null
          created_at?: string | null
          direction?: string | null
          hangup_cause?: string | null
          hangup_cause_code?: number | null
          hangup_cause_name?: string | null
          hangup_source?: string | null
          id?: string
          lead_id?: string | null
          openai_session_id?: string | null
          organization_id?: string
          origination_region?: string | null
          phone_number?: string
          raw_webhook_payload?: Json | null
          recording_url?: string | null
          ring_duration?: number | null
          ringing_time?: string | null
          session_id?: string
          smartflo_call_id?: string | null
          stream_url?: string | null
          streaming_cost?: number | null
          talk_duration?: number | null
          termination_number?: string | null
          termination_region?: string | null
          tokens_used?: number | null
          total_cost?: number | null
          updated_at?: string | null
          vobiz_account_id?: string | null
          vobiz_cdr_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_call_logs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_call_logs_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_call_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      appraisal_feedbacks: {
        Row: {
          added_by: string
          appraisal_id: string
          created_at: string
          description: string
          feedback_type: Database["public"]["Enums"]["appraisal_feedback_type"]
          id: string
          title: string
        }
        Insert: {
          added_by: string
          appraisal_id: string
          created_at?: string
          description: string
          feedback_type: Database["public"]["Enums"]["appraisal_feedback_type"]
          id?: string
          title: string
        }
        Update: {
          added_by?: string
          appraisal_id?: string
          created_at?: string
          description?: string
          feedback_type?: Database["public"]["Enums"]["appraisal_feedback_type"]
          id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "appraisal_feedbacks_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appraisal_feedbacks_appraisal_id_fkey"
            columns: ["appraisal_id"]
            isOneToOne: false
            referencedRelation: "appraisals"
            referencedColumns: ["id"]
          },
        ]
      }
      appraisals: {
        Row: {
          ai_overall_score: number | null
          ai_strengths: string[] | null
          ai_suggested_increment_max: number | null
          ai_suggested_increment_min: number | null
          ai_weaknesses: string[] | null
          appraisal_period: string
          approved_at: string | null
          approved_by: string | null
          attendance_score: number | null
          created_at: string
          culture_score: number | null
          employee_comments: string | null
          end_date: string
          hr_bonus_amount: number | null
          hr_increment_percentage: number | null
          hr_promotion_toggle: boolean | null
          hr_rating: number | null
          hr_remarks: string | null
          id: string
          is_final_approved: boolean | null
          manager_comments: string | null
          overall_rating: number | null
          performance_score: number | null
          reviewed_at: string | null
          reviewer_id: string
          salary_after: number | null
          salary_before: number | null
          start_date: string
          status: Database["public"]["Enums"]["appraisal_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          ai_overall_score?: number | null
          ai_strengths?: string[] | null
          ai_suggested_increment_max?: number | null
          ai_suggested_increment_min?: number | null
          ai_weaknesses?: string[] | null
          appraisal_period: string
          approved_at?: string | null
          approved_by?: string | null
          attendance_score?: number | null
          created_at?: string
          culture_score?: number | null
          employee_comments?: string | null
          end_date: string
          hr_bonus_amount?: number | null
          hr_increment_percentage?: number | null
          hr_promotion_toggle?: boolean | null
          hr_rating?: number | null
          hr_remarks?: string | null
          id?: string
          is_final_approved?: boolean | null
          manager_comments?: string | null
          overall_rating?: number | null
          performance_score?: number | null
          reviewed_at?: string | null
          reviewer_id: string
          salary_after?: number | null
          salary_before?: number | null
          start_date: string
          status?: Database["public"]["Enums"]["appraisal_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_overall_score?: number | null
          ai_strengths?: string[] | null
          ai_suggested_increment_max?: number | null
          ai_suggested_increment_min?: number | null
          ai_weaknesses?: string[] | null
          appraisal_period?: string
          approved_at?: string | null
          approved_by?: string | null
          attendance_score?: number | null
          created_at?: string
          culture_score?: number | null
          employee_comments?: string | null
          end_date?: string
          hr_bonus_amount?: number | null
          hr_increment_percentage?: number | null
          hr_promotion_toggle?: boolean | null
          hr_rating?: number | null
          hr_remarks?: string | null
          id?: string
          is_final_approved?: boolean | null
          manager_comments?: string | null
          overall_rating?: number | null
          performance_score?: number | null
          reviewed_at?: string | null
          reviewer_id?: string
          salary_after?: number | null
          salary_before?: number | null
          start_date?: string
          status?: Database["public"]["Enums"]["appraisal_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "appraisals_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appraisals_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appraisals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      assignment_rule_agents: {
        Row: {
          agent_id: string
          assignment_order: number | null
          created_at: string
          id: string
          is_active: boolean | null
          rule_id: string
        }
        Insert: {
          agent_id: string
          assignment_order?: number | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          rule_id: string
        }
        Update: {
          agent_id?: string
          assignment_order?: number | null
          created_at?: string
          id?: string
          is_active?: boolean | null
          rule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignment_rule_agents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_rule_agents_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "assignment_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      assignment_rules: {
        Row: {
          assignment_method: string
          assignment_target: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean | null
          is_default: boolean | null
          organization_id: string
          project_id: string | null
          rule_name: string
          updated_at: string
        }
        Insert: {
          assignment_method?: string
          assignment_target?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          organization_id: string
          project_id?: string | null
          rule_name: string
          updated_at?: string
        }
        Update: {
          assignment_method?: string
          assignment_target?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          organization_id?: string
          project_id?: string | null
          rule_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignment_rules_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_rules_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          attendance_source: Database["public"]["Enums"]["attendance_source"]
          biometric_device_id: string | null
          break_duration_minutes: number
          check_in_time: string | null
          check_out_time: string | null
          created_at: string
          date: string
          id: string
          location: string | null
          remarks: string | null
          status: Database["public"]["Enums"]["attendance_status"]
          total_work_hours: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          attendance_source?: Database["public"]["Enums"]["attendance_source"]
          biometric_device_id?: string | null
          break_duration_minutes?: number
          check_in_time?: string | null
          check_out_time?: string | null
          created_at?: string
          date: string
          id?: string
          location?: string | null
          remarks?: string | null
          status?: Database["public"]["Enums"]["attendance_status"]
          total_work_hours?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          attendance_source?: Database["public"]["Enums"]["attendance_source"]
          biometric_device_id?: string | null
          break_duration_minutes?: number
          check_in_time?: string | null
          check_out_time?: string | null
          created_at?: string
          date?: string
          id?: string
          location?: string | null
          remarks?: string | null
          status?: Database["public"]["Enums"]["attendance_status"]
          total_work_hours?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_logs: {
        Row: {
          created_at: string | null
          device_serial: string | null
          employee_id: string
          id: string
          punch_type: string | null
          timestamp: string
        }
        Insert: {
          created_at?: string | null
          device_serial?: string | null
          employee_id: string
          id?: string
          punch_type?: string | null
          timestamp: string
        }
        Update: {
          created_at?: string | null
          device_serial?: string | null
          employee_id?: string
          id?: string
          punch_type?: string | null
          timestamp?: string
        }
        Relationships: []
      }
      biometric_devices: {
        Row: {
          api_endpoint: string | null
          api_key: string | null
          created_at: string
          device_id: string
          device_name: string
          device_type: string
          id: string
          is_active: boolean
          last_sync_at: string | null
          location: string
          organization_id: string
          sync_frequency: string
          updated_at: string
        }
        Insert: {
          api_endpoint?: string | null
          api_key?: string | null
          created_at?: string
          device_id: string
          device_name: string
          device_type: string
          id?: string
          is_active?: boolean
          last_sync_at?: string | null
          location: string
          organization_id: string
          sync_frequency?: string
          updated_at?: string
        }
        Update: {
          api_endpoint?: string | null
          api_key?: string | null
          created_at?: string
          device_id?: string
          device_name?: string
          device_type?: string
          id?: string
          is_active?: boolean
          last_sync_at?: string | null
          location?: string
          organization_id?: string
          sync_frequency?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "biometric_devices_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      biometric_sync_logs: {
        Row: {
          created_at: string
          device_id: string
          error_message: string | null
          id: string
          records_processed: number
          status: Database["public"]["Enums"]["biometric_sync_status"]
          sync_completed_at: string | null
          sync_started_at: string
          sync_type: Database["public"]["Enums"]["biometric_sync_type"]
        }
        Insert: {
          created_at?: string
          device_id: string
          error_message?: string | null
          id?: string
          records_processed?: number
          status: Database["public"]["Enums"]["biometric_sync_status"]
          sync_completed_at?: string | null
          sync_started_at?: string
          sync_type: Database["public"]["Enums"]["biometric_sync_type"]
        }
        Update: {
          created_at?: string
          device_id?: string
          error_message?: string | null
          id?: string
          records_processed?: number
          status?: Database["public"]["Enums"]["biometric_sync_status"]
          sync_completed_at?: string | null
          sync_started_at?: string
          sync_type?: Database["public"]["Enums"]["biometric_sync_type"]
        }
        Relationships: [
          {
            foreignKeyName: "biometric_sync_logs_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "biometric_devices"
            referencedColumns: ["id"]
          },
        ]
      }
      block_khasras: {
        Row: {
          area_from_khasra: number | null
          area_unit: string | null
          block_id: string
          id: string
          khasra_id: string
        }
        Insert: {
          area_from_khasra?: number | null
          area_unit?: string | null
          block_id: string
          id?: string
          khasra_id: string
        }
        Update: {
          area_from_khasra?: number | null
          area_unit?: string | null
          block_id?: string
          id?: string
          khasra_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "block_khasras_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "block_khasras_khasra_id_fkey"
            columns: ["khasra_id"]
            isOneToOne: false
            referencedRelation: "khasras"
            referencedColumns: ["id"]
          },
        ]
      }
      blocks: {
        Row: {
          created_at: string
          grid_cols: number
          grid_rows: number
          id: string
          name: string
          number_of_plots: number
          plot_number_series_start: string | null
          project_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          grid_cols: number
          grid_rows: number
          id?: string
          name: string
          number_of_plots: number
          plot_number_series_start?: string | null
          project_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          grid_cols?: number
          grid_rows?: number
          id?: string
          name?: string
          number_of_plots?: number
          plot_number_series_start?: string | null
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      call_logs: {
        Row: {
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
        Insert: {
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
        Update: {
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
        Relationships: [
          {
            foreignKeyName: "call_logs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_logs_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      calling_platforms: {
        Row: {
          api_token: string | null
          created_at: string
          did_number: string | null
          id: string
          organization_id: string
          platform_name: string
          provider: string
          status: string
          updated_at: string
          virtual_number: string | null
          webhook_secret: string
          webhook_url: string | null
        }
        Insert: {
          api_token?: string | null
          created_at?: string
          did_number?: string | null
          id?: string
          organization_id: string
          platform_name: string
          provider: string
          status?: string
          updated_at?: string
          virtual_number?: string | null
          webhook_secret: string
          webhook_url?: string | null
        }
        Update: {
          api_token?: string | null
          created_at?: string
          did_number?: string | null
          id?: string
          organization_id?: string
          platform_name?: string
          provider?: string
          status?: string
          updated_at?: string
          virtual_number?: string | null
          webhook_secret?: string
          webhook_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calling_platforms_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      chats: {
        Row: {
          buyer_id: string | null
          created_at: string | null
          id: string
          property_id: string | null
          seller_id: string | null
          updated_at: string | null
        }
        Insert: {
          buyer_id?: string | null
          created_at?: string | null
          id?: string
          property_id?: string | null
          seller_id?: string | null
          updated_at?: string | null
        }
        Update: {
          buyer_id?: string | null
          created_at?: string | null
          id?: string
          property_id?: string | null
          seller_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chats_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          bank_account_number: string | null
          bank_ifsc: string | null
          budget: number | null
          budget_range: string | null
          business_documents: string | null
          city: string | null
          company_name: string | null
          created_at: string | null
          email: string
          full_name: string
          google_id: string | null
          gst_number: string | null
          id: string
          is_approved: boolean | null
          pan_number: string | null
          password_hash: string
          phone: string
          preferred_city: string | null
          profile_image: string | null
          role: string
          status: string | null
          updated_at: string | null
        }
        Insert: {
          bank_account_number?: string | null
          bank_ifsc?: string | null
          budget?: number | null
          budget_range?: string | null
          business_documents?: string | null
          city?: string | null
          company_name?: string | null
          created_at?: string | null
          email: string
          full_name: string
          google_id?: string | null
          gst_number?: string | null
          id: string
          is_approved?: boolean | null
          pan_number?: string | null
          password_hash: string
          phone: string
          preferred_city?: string | null
          profile_image?: string | null
          role: string
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          bank_account_number?: string | null
          bank_ifsc?: string | null
          budget?: number | null
          budget_range?: string | null
          business_documents?: string | null
          city?: string | null
          company_name?: string | null
          created_at?: string | null
          email?: string
          full_name?: string
          google_id?: string | null
          gst_number?: string | null
          id?: string
          is_approved?: boolean | null
          pan_number?: string | null
          password_hash?: string
          phone?: string
          preferred_city?: string | null
          profile_image?: string | null
          role?: string
          status?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      departments: {
        Row: {
          capacity: number | null
          created_at: string | null
          current_strength: number | null
          department_type: string
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          role_category: string | null
          updated_at: string | null
        }
        Insert: {
          capacity?: number | null
          created_at?: string | null
          current_strength?: number | null
          department_type?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          role_category?: string | null
          updated_at?: string | null
        }
        Update: {
          capacity?: number | null
          created_at?: string | null
          current_strength?: number | null
          department_type?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          role_category?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      employee_kpis: {
        Row: {
          achievement_percentage: number | null
          actual_value: number | null
          created_at: string
          evaluated_at: string
          evaluated_by: string
          id: string
          kpi_template_id: string
          notes: string | null
          period: string
          status: Database["public"]["Enums"]["kpi_status"]
          target_value: number
          updated_at: string
          user_id: string
        }
        Insert: {
          achievement_percentage?: number | null
          actual_value?: number | null
          created_at?: string
          evaluated_at?: string
          evaluated_by: string
          id?: string
          kpi_template_id: string
          notes?: string | null
          period: string
          status?: Database["public"]["Enums"]["kpi_status"]
          target_value: number
          updated_at?: string
          user_id: string
        }
        Update: {
          achievement_percentage?: number | null
          actual_value?: number | null
          created_at?: string
          evaluated_at?: string
          evaluated_by?: string
          id?: string
          kpi_template_id?: string
          notes?: string | null
          period?: string
          status?: Database["public"]["Enums"]["kpi_status"]
          target_value?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_kpis_evaluated_by_fkey"
            columns: ["evaluated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_kpis_kpi_template_id_fkey"
            columns: ["kpi_template_id"]
            isOneToOne: false
            referencedRelation: "kpi_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_kpis_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_offboarding: {
        Row: {
          assigned_hr_id: string
          checklist_template_id: string
          completed_at: string | null
          created_at: string
          exit_date: string
          exit_reason: string
          id: string
          progress: Json
          started_at: string
          status: Database["public"]["Enums"]["onboarding_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          assigned_hr_id: string
          checklist_template_id: string
          completed_at?: string | null
          created_at?: string
          exit_date: string
          exit_reason: string
          id?: string
          progress?: Json
          started_at?: string
          status?: Database["public"]["Enums"]["onboarding_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_hr_id?: string
          checklist_template_id?: string
          completed_at?: string | null
          created_at?: string
          exit_date?: string
          exit_reason?: string
          id?: string
          progress?: Json
          started_at?: string
          status?: Database["public"]["Enums"]["onboarding_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_offboarding_assigned_hr_id_fkey"
            columns: ["assigned_hr_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_offboarding_checklist_template_id_fkey"
            columns: ["checklist_template_id"]
            isOneToOne: false
            referencedRelation: "offboarding_checklists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_offboarding_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_onboarding: {
        Row: {
          assigned_hr_id: string
          checklist_template_id: string
          completed_at: string | null
          created_at: string
          id: string
          progress: Json
          started_at: string
          status: Database["public"]["Enums"]["onboarding_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          assigned_hr_id: string
          checklist_template_id: string
          completed_at?: string | null
          created_at?: string
          id?: string
          progress?: Json
          started_at?: string
          status?: Database["public"]["Enums"]["onboarding_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_hr_id?: string
          checklist_template_id?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          progress?: Json
          started_at?: string
          status?: Database["public"]["Enums"]["onboarding_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_onboarding_assigned_hr_id_fkey"
            columns: ["assigned_hr_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_onboarding_checklist_template_id_fkey"
            columns: ["checklist_template_id"]
            isOneToOne: false
            referencedRelation: "onboarding_checklists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_onboarding_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_timeline_events: {
        Row: {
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
        Insert: {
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
        Update: {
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
        Relationships: [
          {
            foreignKeyName: "employee_timeline_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_timeline_events_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_timeline_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          attachments: Json | null
          created_at: string | null
          description: string
          id: string
          is_anonymous: boolean | null
          messages: Json | null
          organization_id: string
          priority: Database["public"]["Enums"]["feedback_priority"]
          recipient_id: string | null
          recipient_type: Database["public"]["Enums"]["feedback_recipient_type"]
          sender_id: string
          status: Database["public"]["Enums"]["feedback_status"]
          title: string
          type: Database["public"]["Enums"]["feedback_type"]
          updated_at: string | null
        }
        Insert: {
          attachments?: Json | null
          created_at?: string | null
          description: string
          id?: string
          is_anonymous?: boolean | null
          messages?: Json | null
          organization_id: string
          priority?: Database["public"]["Enums"]["feedback_priority"]
          recipient_id?: string | null
          recipient_type: Database["public"]["Enums"]["feedback_recipient_type"]
          sender_id: string
          status?: Database["public"]["Enums"]["feedback_status"]
          title: string
          type: Database["public"]["Enums"]["feedback_type"]
          updated_at?: string | null
        }
        Update: {
          attachments?: Json | null
          created_at?: string | null
          description?: string
          id?: string
          is_anonymous?: boolean | null
          messages?: Json | null
          organization_id?: string
          priority?: Database["public"]["Enums"]["feedback_priority"]
          recipient_id?: string | null
          recipient_type?: Database["public"]["Enums"]["feedback_recipient_type"]
          sender_id?: string
          status?: Database["public"]["Enums"]["feedback_status"]
          title?: string
          type?: Database["public"]["Enums"]["feedback_type"]
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feedback_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_transactions: {
        Row: {
          amount: number
          created_at: string | null
          description: string | null
          id: string
          property_id: string | null
          related_person_id: string | null
          status: string
          transaction_date: string | null
          type: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string | null
          description?: string | null
          id?: string
          property_id?: string | null
          related_person_id?: string | null
          status?: string
          transaction_date?: string | null
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          description?: string | null
          id?: string
          property_id?: string | null
          related_person_id?: string | null
          status?: string
          transaction_date?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_transactions_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      google_ads_ad_groups: {
        Row: {
          ad_account_id: string
          ad_group_id: string
          ad_group_name: string
          campaign_id: string
          clicks: number | null
          conversions: number | null
          cost_micros: number | null
          cpc_bid_micros: number | null
          created_at: string | null
          id: string
          impressions: number | null
          last_synced_at: string | null
          status: string
          type: string | null
          updated_at: string | null
        }
        Insert: {
          ad_account_id: string
          ad_group_id: string
          ad_group_name: string
          campaign_id: string
          clicks?: number | null
          conversions?: number | null
          cost_micros?: number | null
          cpc_bid_micros?: number | null
          created_at?: string | null
          id?: string
          impressions?: number | null
          last_synced_at?: string | null
          status: string
          type?: string | null
          updated_at?: string | null
        }
        Update: {
          ad_account_id?: string
          ad_group_id?: string
          ad_group_name?: string
          campaign_id?: string
          clicks?: number | null
          conversions?: number | null
          cost_micros?: number | null
          cpc_bid_micros?: number | null
          created_at?: string | null
          id?: string
          impressions?: number | null
          last_synced_at?: string | null
          status?: string
          type?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "google_ads_ad_groups_ad_account_id_fkey"
            columns: ["ad_account_id"]
            isOneToOne: false
            referencedRelation: "ad_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      google_ads_ads: {
        Row: {
          ad_account_id: string
          ad_group_id: string
          ad_id: string
          ad_type: string
          campaign_id: string
          clicks: number | null
          conversions: number | null
          cost_micros: number | null
          created_at: string | null
          descriptions: Json | null
          final_urls: Json | null
          headlines: Json | null
          id: string
          impressions: number | null
          last_synced_at: string | null
          status: string
          updated_at: string | null
        }
        Insert: {
          ad_account_id: string
          ad_group_id: string
          ad_id: string
          ad_type: string
          campaign_id: string
          clicks?: number | null
          conversions?: number | null
          cost_micros?: number | null
          created_at?: string | null
          descriptions?: Json | null
          final_urls?: Json | null
          headlines?: Json | null
          id?: string
          impressions?: number | null
          last_synced_at?: string | null
          status: string
          updated_at?: string | null
        }
        Update: {
          ad_account_id?: string
          ad_group_id?: string
          ad_id?: string
          ad_type?: string
          campaign_id?: string
          clicks?: number | null
          conversions?: number | null
          cost_micros?: number | null
          created_at?: string | null
          descriptions?: Json | null
          final_urls?: Json | null
          headlines?: Json | null
          id?: string
          impressions?: number | null
          last_synced_at?: string | null
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "google_ads_ads_ad_account_id_fkey"
            columns: ["ad_account_id"]
            isOneToOne: false
            referencedRelation: "ad_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      google_ads_campaigns: {
        Row: {
          ad_account_id: string
          average_cpc_micros: number | null
          bidding_strategy_type: string | null
          budget_amount_micros: number | null
          budget_type: string | null
          campaign_id: string
          campaign_name: string
          campaign_type: string
          clicks: number | null
          conversions: number | null
          conversions_value: number | null
          cost_micros: number | null
          created_at: string | null
          ctr: number | null
          end_date: string | null
          id: string
          impressions: number | null
          last_synced_at: string | null
          start_date: string | null
          status: string
          target_cpa_micros: number | null
          target_roas: number | null
          updated_at: string | null
        }
        Insert: {
          ad_account_id: string
          average_cpc_micros?: number | null
          bidding_strategy_type?: string | null
          budget_amount_micros?: number | null
          budget_type?: string | null
          campaign_id: string
          campaign_name: string
          campaign_type: string
          clicks?: number | null
          conversions?: number | null
          conversions_value?: number | null
          cost_micros?: number | null
          created_at?: string | null
          ctr?: number | null
          end_date?: string | null
          id?: string
          impressions?: number | null
          last_synced_at?: string | null
          start_date?: string | null
          status: string
          target_cpa_micros?: number | null
          target_roas?: number | null
          updated_at?: string | null
        }
        Update: {
          ad_account_id?: string
          average_cpc_micros?: number | null
          bidding_strategy_type?: string | null
          budget_amount_micros?: number | null
          budget_type?: string | null
          campaign_id?: string
          campaign_name?: string
          campaign_type?: string
          clicks?: number | null
          conversions?: number | null
          conversions_value?: number | null
          cost_micros?: number | null
          created_at?: string | null
          ctr?: number | null
          end_date?: string | null
          id?: string
          impressions?: number | null
          last_synced_at?: string | null
          start_date?: string | null
          status?: string
          target_cpa_micros?: number | null
          target_roas?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "google_ads_campaigns_ad_account_id_fkey"
            columns: ["ad_account_id"]
            isOneToOne: false
            referencedRelation: "ad_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      google_ads_conversions: {
        Row: {
          ad_account_id: string
          category: string | null
          conversion_action_id: string
          conversion_action_name: string
          conversion_type: string
          created_at: string | null
          default_currency_code: string | null
          default_value: number | null
          id: string
          last_synced_at: string | null
          status: string
          updated_at: string | null
        }
        Insert: {
          ad_account_id: string
          category?: string | null
          conversion_action_id: string
          conversion_action_name: string
          conversion_type: string
          created_at?: string | null
          default_currency_code?: string | null
          default_value?: number | null
          id?: string
          last_synced_at?: string | null
          status: string
          updated_at?: string | null
        }
        Update: {
          ad_account_id?: string
          category?: string | null
          conversion_action_id?: string
          conversion_action_name?: string
          conversion_type?: string
          created_at?: string | null
          default_currency_code?: string | null
          default_value?: number | null
          id?: string
          last_synced_at?: string | null
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "google_ads_conversions_ad_account_id_fkey"
            columns: ["ad_account_id"]
            isOneToOne: false
            referencedRelation: "ad_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      google_ads_keywords: {
        Row: {
          ad_account_id: string
          ad_group_id: string
          campaign_id: string
          clicks: number | null
          conversions: number | null
          cost_micros: number | null
          cpc_bid_micros: number | null
          created_at: string | null
          criterion_id: string
          id: string
          impressions: number | null
          keyword_text: string
          last_synced_at: string | null
          match_type: string
          quality_score: number | null
          status: string
          updated_at: string | null
        }
        Insert: {
          ad_account_id: string
          ad_group_id: string
          campaign_id: string
          clicks?: number | null
          conversions?: number | null
          cost_micros?: number | null
          cpc_bid_micros?: number | null
          created_at?: string | null
          criterion_id: string
          id?: string
          impressions?: number | null
          keyword_text: string
          last_synced_at?: string | null
          match_type: string
          quality_score?: number | null
          status: string
          updated_at?: string | null
        }
        Update: {
          ad_account_id?: string
          ad_group_id?: string
          campaign_id?: string
          clicks?: number | null
          conversions?: number | null
          cost_micros?: number | null
          cpc_bid_micros?: number | null
          created_at?: string | null
          criterion_id?: string
          id?: string
          impressions?: number | null
          keyword_text?: string
          last_synced_at?: string | null
          match_type?: string
          quality_score?: number | null
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "google_ads_keywords_ad_account_id_fkey"
            columns: ["ad_account_id"]
            isOneToOne: false
            referencedRelation: "ad_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      google_ads_sync_history: {
        Row: {
          ad_account_id: string
          completed_at: string | null
          created_at: string | null
          error_message: string | null
          id: string
          records_synced: number | null
          started_at: string | null
          status: string
          sync_type: string
        }
        Insert: {
          ad_account_id: string
          completed_at?: string | null
          created_at?: string | null
          error_message?: string | null
          id?: string
          records_synced?: number | null
          started_at?: string | null
          status: string
          sync_type: string
        }
        Update: {
          ad_account_id?: string
          completed_at?: string | null
          created_at?: string | null
          error_message?: string | null
          id?: string
          records_synced?: number | null
          started_at?: string | null
          status?: string
          sync_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_ads_sync_history_ad_account_id_fkey"
            columns: ["ad_account_id"]
            isOneToOne: false
            referencedRelation: "ad_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      holidays: {
        Row: {
          created_at: string
          created_by: string
          date: string
          description: string | null
          id: string
          is_recurring: boolean
          name: string
          organization_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          date: string
          description?: string | null
          id?: string
          is_recurring?: boolean
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          date?: string
          description?: string | null
          id?: string
          is_recurring?: boolean
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "holidays_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "holidays_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      housing_configs: {
        Row: {
          created_at: string
          encryption_key: string
          id: string
          is_active: boolean | null
          organization_id: string
          organization_token: string
          platform_name: string
          platform_url: string
          profile_id: string
          rule_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          encryption_key: string
          id?: string
          is_active?: boolean | null
          organization_id: string
          organization_token: string
          platform_name: string
          platform_url: string
          profile_id: string
          rule_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          encryption_key?: string
          id?: string
          is_active?: boolean | null
          organization_id?: string
          organization_token?: string
          platform_name?: string
          platform_url?: string
          profile_id?: string
          rule_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "housing_configs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "housing_configs_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "assignment_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      hrms_documents: {
        Row: {
          created_at: string
          document_type: Database["public"]["Enums"]["hrms_document_type"]
          expiry_date: string | null
          file_data: string | null
          file_name: string
          file_path: string | null
          file_size: number
          id: string
          is_confidential: boolean
          metadata: Json | null
          mime_type: string
          title: string
          updated_at: string
          uploaded_by: string
          user_id: string
        }
        Insert: {
          created_at?: string
          document_type: Database["public"]["Enums"]["hrms_document_type"]
          expiry_date?: string | null
          file_data?: string | null
          file_name: string
          file_path?: string | null
          file_size: number
          id?: string
          is_confidential?: boolean
          metadata?: Json | null
          mime_type: string
          title: string
          updated_at?: string
          uploaded_by: string
          user_id: string
        }
        Update: {
          created_at?: string
          document_type?: Database["public"]["Enums"]["hrms_document_type"]
          expiry_date?: string | null
          file_data?: string | null
          file_name?: string
          file_path?: string | null
          file_size?: number
          id?: string
          is_confidential?: boolean
          metadata?: Json | null
          mime_type?: string
          title?: string
          updated_at?: string
          uploaded_by?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hrms_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hrms_documents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      hrms_tasks: {
        Row: {
          assigned_by: string
          assigned_to: string
          attachments: Json | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          description: string | null
          due_date: string
          id: string
          last_updated_at: string | null
          last_updated_by: string | null
          notes: string | null
          organization_id: string | null
          performance_impacted: boolean
          priority: Database["public"]["Enums"]["hrms_task_priority"]
          status: Database["public"]["Enums"]["hrms_task_status"]
          status_update_note: string | null
          title: string
          update_reminder_hours: number
          updated_at: string
        }
        Insert: {
          assigned_by: string
          assigned_to: string
          attachments?: Json | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          description?: string | null
          due_date: string
          id?: string
          last_updated_at?: string | null
          last_updated_by?: string | null
          notes?: string | null
          organization_id?: string | null
          performance_impacted?: boolean
          priority?: Database["public"]["Enums"]["hrms_task_priority"]
          status?: Database["public"]["Enums"]["hrms_task_status"]
          status_update_note?: string | null
          title: string
          update_reminder_hours?: number
          updated_at?: string
        }
        Update: {
          assigned_by?: string
          assigned_to?: string
          attachments?: Json | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          description?: string | null
          due_date?: string
          id?: string
          last_updated_at?: string | null
          last_updated_by?: string | null
          notes?: string | null
          organization_id?: string | null
          performance_impacted?: boolean
          priority?: Database["public"]["Enums"]["hrms_task_priority"]
          status?: Database["public"]["Enums"]["hrms_task_status"]
          status_update_note?: string | null
          title?: string
          update_reminder_hours?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hrms_tasks_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hrms_tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hrms_tasks_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hrms_tasks_last_updated_by_fkey"
            columns: ["last_updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hrms_tasks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      job_applications: {
        Row: {
          assigned_hr_id: string | null
          candidate_email: string
          candidate_name: string
          candidate_phone: string | null
          candidate_resume_url: string | null
          created_at: string
          id: string
          notes: string | null
          organization_id: string
          position_applied: string | null
          rejection_reason: string | null
          shortlisted_at: string | null
          source: string
          status: string
          updated_at: string
          web_page: string | null
        }
        Insert: {
          assigned_hr_id?: string | null
          candidate_email: string
          candidate_name: string
          candidate_phone?: string | null
          candidate_resume_url?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          organization_id: string
          position_applied?: string | null
          rejection_reason?: string | null
          shortlisted_at?: string | null
          source?: string
          status?: string
          updated_at?: string
          web_page?: string | null
        }
        Update: {
          assigned_hr_id?: string | null
          candidate_email?: string
          candidate_name?: string
          candidate_phone?: string | null
          candidate_resume_url?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          organization_id?: string
          position_applied?: string | null
          rejection_reason?: string | null
          shortlisted_at?: string | null
          source?: string
          status?: string
          updated_at?: string
          web_page?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_applications_assigned_hr_id_fkey"
            columns: ["assigned_hr_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_applications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      khasras: {
        Row: {
          area_unit: string
          area_used_in_project: number | null
          conversion_type: string | null
          created_at: string
          current_owner: string | null
          id: string
          khasra_number: string
          land_type: string | null
          mutation_date: string | null
          mutation_status: string | null
          previous_owner: string | null
          project_area: number | null
          project_id: string
          registry_number: string | null
          remarks: string | null
          total_area: number
          updated_at: string
          village_or_location: string
        }
        Insert: {
          area_unit?: string
          area_used_in_project?: number | null
          conversion_type?: string | null
          created_at?: string
          current_owner?: string | null
          id?: string
          khasra_number: string
          land_type?: string | null
          mutation_date?: string | null
          mutation_status?: string | null
          previous_owner?: string | null
          project_area?: number | null
          project_id: string
          registry_number?: string | null
          remarks?: string | null
          total_area?: number
          updated_at?: string
          village_or_location?: string
        }
        Update: {
          area_unit?: string
          area_used_in_project?: number | null
          conversion_type?: string | null
          created_at?: string
          current_owner?: string | null
          id?: string
          khasra_number?: string
          land_type?: string | null
          mutation_date?: string | null
          mutation_status?: string | null
          previous_owner?: string | null
          project_area?: number | null
          project_id?: string
          registry_number?: string | null
          remarks?: string | null
          total_area?: number
          updated_at?: string
          village_or_location?: string
        }
        Relationships: [
          {
            foreignKeyName: "khasras_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      kpi_templates: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string
          target_value: number | null
          unit: string | null
          updated_at: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
          target_value?: number | null
          unit?: string | null
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
          target_value?: number | null
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kpi_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          activity_time: string | null
          ad_campaign_id: string | null
          ad_click_id: string | null
          ad_device: string | null
          ad_keyword: string | null
          ad_lead_id: string | null
          ad_network: string | null
          ad_platform: string | null
          advertised_phone_number: string | null
          ai_mode_enabled: boolean | null
          area_in_yards: string | null
          assigned_to: string | null
          call_count: number | null
          city: string | null
          company: string | null
          country: string | null
          created_at: string
          currency: string | null
          date: string | null
          date_of_birth: string | null
          deal_end_date: string | null
          deal_loss_reason: string | null
          deal_stage: string | null
          deal_start_date: string | null
          deal_value: number | null
          description: string | null
          email: string | null
          email_opt_out: boolean | null
          fax: string | null
          first_name: string | null
          form_data: Json | null
          form_name: string | null
          full_name: string | null
          id: string
          industry: string | null
          interested_in_location: string | null
          is_deal: boolean | null
          last_call_time: string | null
          last_name: string | null
          lead_source: string | null
          location: string | null
          message: string | null
          mobile: string | null
          number_of_visitor: number | null
          organization_id: string | null
          phone: string | null
          plot_id: string | null
          plot_ids: string[]
          plot_size: string | null
          postal_code: string | null
          primary_plot_id: string | null
          priority: Database["public"]["Enums"]["crm_lead_priority"] | null
          private: boolean | null
          project_interested: string | null
          purpose_of_buying: string | null
          salutation: string | null
          secondary_email: string | null
          skype_id: string | null
          state: string | null
          status: string | null
          street: string | null
          subject: string | null
          subsource: string | null
          time: string | null
          title: string | null
          twitter: string | null
          web_page: string | null
          website: string | null
        }
        Insert: {
          activity_time?: string | null
          ad_campaign_id?: string | null
          ad_click_id?: string | null
          ad_device?: string | null
          ad_keyword?: string | null
          ad_lead_id?: string | null
          ad_network?: string | null
          ad_platform?: string | null
          advertised_phone_number?: string | null
          ai_mode_enabled?: boolean | null
          area_in_yards?: string | null
          assigned_to?: string | null
          call_count?: number | null
          city?: string | null
          company?: string | null
          country?: string | null
          created_at?: string
          currency?: string | null
          date?: string | null
          date_of_birth?: string | null
          deal_end_date?: string | null
          deal_loss_reason?: string | null
          deal_stage?: string | null
          deal_start_date?: string | null
          deal_value?: number | null
          description?: string | null
          email?: string | null
          email_opt_out?: boolean | null
          fax?: string | null
          first_name?: string | null
          form_data?: Json | null
          form_name?: string | null
          full_name?: string | null
          id: string
          industry?: string | null
          interested_in_location?: string | null
          is_deal?: boolean | null
          last_call_time?: string | null
          last_name?: string | null
          lead_source?: string | null
          location?: string | null
          message?: string | null
          mobile?: string | null
          number_of_visitor?: number | null
          organization_id?: string | null
          phone?: string | null
          plot_id?: string | null
          plot_ids?: string[]
          plot_size?: string | null
          postal_code?: string | null
          primary_plot_id?: string | null
          priority?: Database["public"]["Enums"]["crm_lead_priority"] | null
          private?: boolean | null
          project_interested?: string | null
          purpose_of_buying?: string | null
          salutation?: string | null
          secondary_email?: string | null
          skype_id?: string | null
          state?: string | null
          status?: string | null
          street?: string | null
          subject?: string | null
          subsource?: string | null
          time?: string | null
          title?: string | null
          twitter?: string | null
          web_page?: string | null
          website?: string | null
        }
        Update: {
          activity_time?: string | null
          ad_campaign_id?: string | null
          ad_click_id?: string | null
          ad_device?: string | null
          ad_keyword?: string | null
          ad_lead_id?: string | null
          ad_network?: string | null
          ad_platform?: string | null
          advertised_phone_number?: string | null
          ai_mode_enabled?: boolean | null
          area_in_yards?: string | null
          assigned_to?: string | null
          call_count?: number | null
          city?: string | null
          company?: string | null
          country?: string | null
          created_at?: string
          currency?: string | null
          date?: string | null
          date_of_birth?: string | null
          deal_end_date?: string | null
          deal_loss_reason?: string | null
          deal_stage?: string | null
          deal_start_date?: string | null
          deal_value?: number | null
          description?: string | null
          email?: string | null
          email_opt_out?: boolean | null
          fax?: string | null
          first_name?: string | null
          form_data?: Json | null
          form_name?: string | null
          full_name?: string | null
          id?: string
          industry?: string | null
          interested_in_location?: string | null
          is_deal?: boolean | null
          last_call_time?: string | null
          last_name?: string | null
          lead_source?: string | null
          location?: string | null
          message?: string | null
          mobile?: string | null
          number_of_visitor?: number | null
          organization_id?: string | null
          phone?: string | null
          plot_id?: string | null
          plot_ids?: string[]
          plot_size?: string | null
          postal_code?: string | null
          primary_plot_id?: string | null
          priority?: Database["public"]["Enums"]["crm_lead_priority"] | null
          private?: boolean | null
          project_interested?: string | null
          purpose_of_buying?: string | null
          salutation?: string | null
          secondary_email?: string | null
          skype_id?: string | null
          state?: string | null
          status?: string | null
          street?: string | null
          subject?: string | null
          subsource?: string | null
          time?: string | null
          title?: string | null
          twitter?: string | null
          web_page?: string | null
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_plot_id_fkey"
            columns: ["plot_id"]
            isOneToOne: false
            referencedRelation: "plots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_primary_plot_id_fkey"
            columns: ["primary_plot_id"]
            isOneToOne: false
            referencedRelation: "plots"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_balances: {
        Row: {
          allocated_days: number
          available_days: number | null
          carried_forward_days: number
          id: string
          leave_type_id: string
          updated_at: string
          used_days: number
          user_id: string
          year: number
        }
        Insert: {
          allocated_days?: number
          available_days?: number | null
          carried_forward_days?: number
          id?: string
          leave_type_id: string
          updated_at?: string
          used_days?: number
          user_id: string
          year: number
        }
        Update: {
          allocated_days?: number
          available_days?: number | null
          carried_forward_days?: number
          id?: string
          leave_type_id?: string
          updated_at?: string
          used_days?: number
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "leave_balances_leave_type_id_fkey"
            columns: ["leave_type_id"]
            isOneToOne: false
            referencedRelation: "leave_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_balances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_requests: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          end_date: string
          id: string
          is_short_leave: boolean
          leave_type_id: string
          reason: string
          rejection_reason: string | null
          sl_date: string | null
          sl_hours: number | null
          sl_start_time: string | null
          start_date: string
          status: Database["public"]["Enums"]["leave_request_status"]
          total_days: number
          updated_at: string
          user_id: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          end_date: string
          id?: string
          is_short_leave?: boolean
          leave_type_id: string
          reason: string
          rejection_reason?: string | null
          sl_date?: string | null
          sl_hours?: number | null
          sl_start_time?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["leave_request_status"]
          total_days: number
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          end_date?: string
          id?: string
          is_short_leave?: boolean
          leave_type_id?: string
          reason?: string
          rejection_reason?: string | null
          sl_date?: string | null
          sl_hours?: number | null
          sl_start_time?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["leave_request_status"]
          total_days?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_requests_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_requests_leave_type_id_fkey"
            columns: ["leave_type_id"]
            isOneToOne: false
            referencedRelation: "leave_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_types: {
        Row: {
          carry_forward_allowed: boolean
          created_at: string
          id: string
          is_active: boolean
          is_encashable: boolean | null
          is_short_leave: boolean
          max_carry_forward_days: number | null
          max_days_per_month: number | null
          max_days_per_year: number
          max_hours_per_leave: number | null
          max_leaves_per_month: number | null
          name: string
          organization_id: string
          probation_eligible: boolean | null
          probation_months_required: number | null
          requires_approval: boolean
          updated_at: string
        }
        Insert: {
          carry_forward_allowed?: boolean
          created_at?: string
          id?: string
          is_active?: boolean
          is_encashable?: boolean | null
          is_short_leave?: boolean
          max_carry_forward_days?: number | null
          max_days_per_month?: number | null
          max_days_per_year?: number
          max_hours_per_leave?: number | null
          max_leaves_per_month?: number | null
          name: string
          organization_id: string
          probation_eligible?: boolean | null
          probation_months_required?: number | null
          requires_approval?: boolean
          updated_at?: string
        }
        Update: {
          carry_forward_allowed?: boolean
          created_at?: string
          id?: string
          is_active?: boolean
          is_encashable?: boolean | null
          is_short_leave?: boolean
          max_carry_forward_days?: number | null
          max_days_per_month?: number | null
          max_days_per_year?: number
          max_hours_per_leave?: number | null
          max_leaves_per_month?: number | null
          name?: string
          organization_id?: string
          probation_eligible?: boolean | null
          probation_months_required?: number | null
          requires_approval?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_types_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_forms: {
        Row: {
          assignment_rule: string | null
          created_at: string | null
          form_id: string
          form_name: string
          id: string
          meta_config_id: string | null
          organization_id: string | null
          status: string
          updated_at: string | null
        }
        Insert: {
          assignment_rule?: string | null
          created_at?: string | null
          form_id: string
          form_name: string
          id?: string
          meta_config_id?: string | null
          organization_id?: string | null
          status?: string
          updated_at?: string | null
        }
        Update: {
          assignment_rule?: string | null
          created_at?: string | null
          form_id?: string
          form_name?: string
          id?: string
          meta_config_id?: string | null
          organization_id?: string | null
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meta_forms_assignment_rule_fkey"
            columns: ["assignment_rule"]
            isOneToOne: false
            referencedRelation: "assignment_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_forms_meta_config_id_fkey"
            columns: ["meta_config_id"]
            isOneToOne: false
            referencedRelation: "meta_webhook_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_forms_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_webhook_config: {
        Row: {
          app_id: string
          app_secret: string
          assignment_rule: string | null
          created_at: string | null
          id: string
          last_refreshed_at: string | null
          organization_id: string | null
          page_id: string
          page_token: string
          platform: string | null
          updated_at: string | null
          user_access_token: string | null
          whatsapp_access_token: string | null
          whatsapp_config: Json | null
          whatsapp_phone_id: string | null
          whatsapp_waba_id: string | null
        }
        Insert: {
          app_id: string
          app_secret: string
          assignment_rule?: string | null
          created_at?: string | null
          id?: string
          last_refreshed_at?: string | null
          organization_id?: string | null
          page_id: string
          page_token: string
          platform?: string | null
          updated_at?: string | null
          user_access_token?: string | null
          whatsapp_access_token?: string | null
          whatsapp_config?: Json | null
          whatsapp_phone_id?: string | null
          whatsapp_waba_id?: string | null
        }
        Update: {
          app_id?: string
          app_secret?: string
          assignment_rule?: string | null
          created_at?: string | null
          id?: string
          last_refreshed_at?: string | null
          organization_id?: string | null
          page_id?: string
          page_token?: string
          platform?: string | null
          updated_at?: string | null
          user_access_token?: string | null
          whatsapp_access_token?: string | null
          whatsapp_config?: Json | null
          whatsapp_phone_id?: string | null
          whatsapp_waba_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meta_webhook_config_assignment_rule_fkey"
            columns: ["assignment_rule"]
            isOneToOne: false
            referencedRelation: "assignment_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_webhook_config_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      notices: {
        Row: {
          author_id: string
          celebrant_name: string | null
          content: string
          created_at: string
          expires_at: string | null
          id: string
          image_url: string | null
          is_active: boolean
          notice_type: string
          organization_id: string
          priority: string
          title: string
          updated_at: string
        }
        Insert: {
          author_id: string
          celebrant_name?: string | null
          content: string
          created_at?: string
          expires_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          notice_type?: string
          organization_id: string
          priority?: string
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          celebrant_name?: string | null
          content?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          notice_type?: string
          organization_id?: string
          priority?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notices_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notices_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      notification: {
        Row: {
          action_type: string | null
          body: string
          channels: string[] | null
          created_at: string
          data: Json | null
          delivery_status: Database["public"]["Enums"]["crm_notification_delivery_status"]
          id: number
          lead_id: string | null
          metadata: Json | null
          organization_id: string | null
          priority: Database["public"]["Enums"]["crm_notification_priority"]
          read: boolean
          read_at: string | null
          send_at: string | null
          sent_at: string | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          action_type?: string | null
          body: string
          channels?: string[] | null
          created_at?: string
          data?: Json | null
          delivery_status?: Database["public"]["Enums"]["crm_notification_delivery_status"]
          id?: number
          lead_id?: string | null
          metadata?: Json | null
          organization_id?: string | null
          priority?: Database["public"]["Enums"]["crm_notification_priority"]
          read?: boolean
          read_at?: string | null
          send_at?: string | null
          sent_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          action_type?: string | null
          body?: string
          channels?: string[] | null
          created_at?: string
          data?: Json | null
          delivery_status?: Database["public"]["Enums"]["crm_notification_delivery_status"]
          id?: number
          lead_id?: string | null
          metadata?: Json | null
          organization_id?: string | null
          priority?: Database["public"]["Enums"]["crm_notification_priority"]
          read?: boolean
          read_at?: string | null
          send_at?: string | null
          sent_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_history: {
        Row: {
          body: string
          created_at: string | null
          data: Json | null
          id: string
          read_at: string | null
          sent_at: string | null
          status: string
          title: string
          user_id: string | null
        }
        Insert: {
          body: string
          created_at?: string | null
          data?: Json | null
          id?: string
          read_at?: string | null
          sent_at?: string | null
          status?: string
          title: string
          user_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string | null
          data?: Json | null
          id?: string
          read_at?: string | null
          sent_at?: string | null
          status?: string
          title?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          created_at: string | null
          id: string
          preferences: Json
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          preferences?: Json
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          preferences?: Json
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      offboarding_checklists: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          items: Json
          name: string
          organization_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          items?: Json
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          items?: Json
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offboarding_checklists_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_checklists: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          items: Json
          name: string
          organization_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          items?: Json
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          items?: Json
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_checklists_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_tata_tele_config: {
        Row: {
          calling_platform: string | null
          created_at: string | null
          id: string
          integration_key: string | null
          is_active: boolean | null
          login_id: string | null
          organization_id: string
          smartflo_account_id: string
          smartflo_api_key: string
          smartflo_api_secret: string
          smartflo_phone_number: string
          updated_at: string | null
        }
        Insert: {
          calling_platform?: string | null
          created_at?: string | null
          id?: string
          integration_key?: string | null
          is_active?: boolean | null
          login_id?: string | null
          organization_id: string
          smartflo_account_id: string
          smartflo_api_key: string
          smartflo_api_secret: string
          smartflo_phone_number: string
          updated_at?: string | null
        }
        Update: {
          calling_platform?: string | null
          created_at?: string | null
          id?: string
          integration_key?: string | null
          is_active?: boolean | null
          login_id?: string | null
          organization_id?: string
          smartflo_account_id?: string
          smartflo_api_key?: string
          smartflo_api_secret?: string
          smartflo_phone_number?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_tata_tele_config_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      otp_confirmation: {
        Row: {
          id: string
          is_enabled: boolean | null
        }
        Insert: {
          id?: string
          is_enabled?: boolean | null
        }
        Update: {
          id?: string
          is_enabled?: boolean | null
        }
        Relationships: []
      }
      payout_settings: {
        Row: {
          account_holder: string | null
          account_number: string | null
          auto_payout: boolean | null
          bank_name: string | null
          created_at: string | null
          ifsc_code: string | null
          updated_at: string | null
          upi_id: string | null
          user_id: string
          verification_status: string | null
          verified_at: string | null
        }
        Insert: {
          account_holder?: string | null
          account_number?: string | null
          auto_payout?: boolean | null
          bank_name?: string | null
          created_at?: string | null
          ifsc_code?: string | null
          updated_at?: string | null
          upi_id?: string | null
          user_id: string
          verification_status?: string | null
          verified_at?: string | null
        }
        Update: {
          account_holder?: string | null
          account_number?: string | null
          auto_payout?: boolean | null
          bank_name?: string | null
          created_at?: string | null
          ifsc_code?: string | null
          updated_at?: string | null
          upi_id?: string | null
          user_id?: string
          verification_status?: string | null
          verified_at?: string | null
        }
        Relationships: []
      }
      payroll: {
        Row: {
          absent_days: number | null
          absent_deduction: number | null
          admin_approved_at: string | null
          admin_approved_by: string | null
          allowances_breakdown: Json | null
          allowances_total: number | null
          base_pay: number | null
          created_at: string | null
          deductions_breakdown: Json | null
          generated_at: string | null
          gross_salary: number | null
          half_days: number | null
          id: string
          late_days: number | null
          late_penalty_deduction: number | null
          late_penalty_hours: number | null
          metadata: Json | null
          month: number
          net_salary: number | null
          org_approved_at: string | null
          org_approved_by: string | null
          other_deductions_total: number | null
          overtime_hours: number | null
          overtime_pay: number | null
          paid_at: string | null
          paid_leaves: number | null
          payment_reference: string | null
          present_days: number | null
          status: string | null
          statutory_deductions_total: number | null
          total_work_hours: number | null
          updated_at: string | null
          user_id: string
          year: number
        }
        Insert: {
          absent_days?: number | null
          absent_deduction?: number | null
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          allowances_breakdown?: Json | null
          allowances_total?: number | null
          base_pay?: number | null
          created_at?: string | null
          deductions_breakdown?: Json | null
          generated_at?: string | null
          gross_salary?: number | null
          half_days?: number | null
          id?: string
          late_days?: number | null
          late_penalty_deduction?: number | null
          late_penalty_hours?: number | null
          metadata?: Json | null
          month: number
          net_salary?: number | null
          org_approved_at?: string | null
          org_approved_by?: string | null
          other_deductions_total?: number | null
          overtime_hours?: number | null
          overtime_pay?: number | null
          paid_at?: string | null
          paid_leaves?: number | null
          payment_reference?: string | null
          present_days?: number | null
          status?: string | null
          statutory_deductions_total?: number | null
          total_work_hours?: number | null
          updated_at?: string | null
          user_id: string
          year: number
        }
        Update: {
          absent_days?: number | null
          absent_deduction?: number | null
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          allowances_breakdown?: Json | null
          allowances_total?: number | null
          base_pay?: number | null
          created_at?: string | null
          deductions_breakdown?: Json | null
          generated_at?: string | null
          gross_salary?: number | null
          half_days?: number | null
          id?: string
          late_days?: number | null
          late_penalty_deduction?: number | null
          late_penalty_hours?: number | null
          metadata?: Json | null
          month?: number
          net_salary?: number | null
          org_approved_at?: string | null
          org_approved_by?: string | null
          other_deductions_total?: number | null
          overtime_hours?: number | null
          overtime_pay?: number | null
          paid_at?: string | null
          paid_leaves?: number | null
          payment_reference?: string | null
          present_days?: number | null
          status?: string | null
          statutory_deductions_total?: number | null
          total_work_hours?: number | null
          updated_at?: string | null
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_admin_approved_by_fkey"
            columns: ["admin_approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_org_approved_by_fkey"
            columns: ["org_approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_config: {
        Row: {
          api_endpoint: string
          api_key: string
          api_secret: string
          created_at: string
          id: string
          last_sync_at: string | null
          metadata: Json | null
          organization_id: string
          payroll_provider: string
          sync_enabled: boolean
          sync_frequency: string
          updated_at: string
        }
        Insert: {
          api_endpoint: string
          api_key: string
          api_secret: string
          created_at?: string
          id?: string
          last_sync_at?: string | null
          metadata?: Json | null
          organization_id: string
          payroll_provider: string
          sync_enabled?: boolean
          sync_frequency?: string
          updated_at?: string
        }
        Update: {
          api_endpoint?: string
          api_key?: string
          api_secret?: string
          created_at?: string
          id?: string
          last_sync_at?: string | null
          metadata?: Json | null
          organization_id?: string
          payroll_provider?: string
          sync_enabled?: boolean
          sync_frequency?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_config_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_sync_logs: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          organization_id: string
          records_processed: number
          records_synced: number
          status: Database["public"]["Enums"]["payroll_sync_status"]
          sync_completed_at: string | null
          sync_started_at: string
          sync_type: Database["public"]["Enums"]["payroll_sync_type"]
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          organization_id: string
          records_processed?: number
          records_synced?: number
          status: Database["public"]["Enums"]["payroll_sync_status"]
          sync_completed_at?: string | null
          sync_started_at?: string
          sync_type: Database["public"]["Enums"]["payroll_sync_type"]
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          organization_id?: string
          records_processed?: number
          records_synced?: number
          status?: Database["public"]["Enums"]["payroll_sync_status"]
          sync_completed_at?: string | null
          sync_started_at?: string
          sync_type?: Database["public"]["Enums"]["payroll_sync_type"]
        }
        Relationships: [
          {
            foreignKeyName: "payroll_sync_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      peer_ratings: {
        Row: {
          comments: string | null
          created_at: string
          id: string
          period: string
          rater_id: string
          rating: number
          updated_at: string
          user_id: string
        }
        Insert: {
          comments?: string | null
          created_at?: string
          id?: string
          period: string
          rater_id: string
          rating: number
          updated_at?: string
          user_id: string
        }
        Update: {
          comments?: string | null
          created_at?: string
          id?: string
          period?: string
          rater_id?: string
          rating?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "peer_ratings_rater_id_fkey"
            columns: ["rater_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "peer_ratings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      plot_khasras: {
        Row: {
          area_from_khasra: number | null
          area_unit: string | null
          id: string
          khasra_id: string
          plot_id: string
        }
        Insert: {
          area_from_khasra?: number | null
          area_unit?: string | null
          id?: string
          khasra_id: string
          plot_id: string
        }
        Update: {
          area_from_khasra?: number | null
          area_unit?: string | null
          id?: string
          khasra_id?: string
          plot_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plot_khasras_khasra_id_fkey"
            columns: ["khasra_id"]
            isOneToOne: false
            referencedRelation: "khasras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plot_khasras_plot_id_fkey"
            columns: ["plot_id"]
            isOneToOne: false
            referencedRelation: "plots"
            referencedColumns: ["id"]
          },
        ]
      }
      plots: {
        Row: {
          block_id: string | null
          created_at: string
          dimension_unit: string | null
          expected_registry_date: string | null
          grid_col: number
          grid_row: number
          hold_by: string | null
          hold_valid_till: string | null
          id: string
          length: number | null
          overdue_price: number | null
          overdue_price_date: string | null
          plot_number: string
          plot_size: string | null
          price: number | null
          project_id: string
          registry_date: string | null
          registry_name: string | null
          sold_by: string | null
          sold_date: string | null
          sold_to: string | null
          status: Database["public"]["Enums"]["plot_status"]
          overdue_price: number | null
          overdue_price_date: string | null
          unit_description: string | null
          unit_location: string | null
          updated_at: string
          width: number | null
        }
        Insert: {
          block_id?: string | null
          created_at?: string
          dimension_unit?: string | null
          expected_registry_date?: string | null
          grid_col: number
          grid_row: number
          hold_by?: string | null
          hold_valid_till?: string | null
          id?: string
          length?: number | null
          overdue_price?: number | null
          overdue_price_date?: string | null
          plot_number: string
          plot_size?: string | null
          price?: number | null
          project_id: string
          registry_date?: string | null
          registry_name?: string | null
          sold_by?: string | null
          sold_date?: string | null
          sold_to?: string | null
          status?: Database["public"]["Enums"]["plot_status"]
          overdue_price?: number | null
          overdue_price_date?: string | null
          unit_description?: string | null
          unit_location?: string | null
          updated_at?: string
          width?: number | null
        }
        Update: {
          block_id?: string | null
          created_at?: string
          dimension_unit?: string | null
          expected_registry_date?: string | null
          grid_col?: number
          grid_row?: number
          hold_by?: string | null
          hold_valid_till?: string | null
          id?: string
          length?: number | null
          overdue_price?: number | null
          overdue_price_date?: string | null
          plot_number?: string
          plot_size?: string | null
          price?: number | null
          project_id?: string
          registry_date?: string | null
          registry_name?: string | null
          sold_by?: string | null
          sold_date?: string | null
          sold_to?: string | null
          status?: Database["public"]["Enums"]["plot_status"]
          overdue_price?: number | null
          overdue_price_date?: string | null
          unit_description?: string | null
          unit_location?: string | null
          updated_at?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "plots_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plots_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_agents: {
        Row: {
          agent_id: string
          created_at: string
          id: string
          is_active: boolean | null
          project_id: string
          updated_at: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          project_id: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_agents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_agents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          address: string
          created_at: string
          description: string | null
          id: string
          is_hidden: boolean | null
          logo_url: string | null
          name: string
          number_of_plots: number
          organization_id: string
          updated_at: string
        }
        Insert: {
          address: string
          created_at?: string
          description?: string | null
          id?: string
          is_hidden?: boolean | null
          logo_url?: string | null
          name: string
          number_of_plots: number
          organization_id: string
          updated_at?: string
        }
        Update: {
          address?: string
          created_at?: string
          description?: string | null
          id?: string
          is_hidden?: boolean | null
          logo_url?: string | null
          name?: string
          number_of_plots?: number
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      properties: {
        Row: {
          admin_boost: number | null
          agreement_duration: string | null
          amenities: string[] | null
          bathrooms: number | null
          bedrooms: number | null
          contact_number: string | null
          contact_requests: number | null
          created_at: string | null
          description: string | null
          facing: string | null
          featured_expiry: string | null
          featured_priority: number | null
          floor_number: string | null
          furnishing_status: string | null
          id: string
          images: string[] | null
          incremental_terms_percent: number | null
          is_featured: boolean | null
          is_negotiable: boolean | null
          land_length: string | null
          land_width: string | null
          landmark: string | null
          latitude: number | null
          lease_amount: number | null
          lease_duration_years: number | null
          lease_payment_period: string | null
          listing_type: string
          location: string
          lock_in_period_months: number | null
          longitude: number | null
          maintenance_charges: number | null
          maintenance_period: string | null
          maintenance_responsibility: string | null
          notice_period: string | null
          parking: string | null
          pincode: string | null
          popularity_score: number | null
          possession_date: string | null
          possession_status: string | null
          preferred_tenants: string[] | null
          price: number
          property_category: string
          property_type: string | null
          sale_notes: string | null
          saves: number | null
          security_deposit: number | null
          size_sqft: number | null
          sold_date: string | null
          sold_price: number | null
          sold_to_name: string | null
          sold_to_phone: string | null
          state: string | null
          status: string | null
          suitable_for: string | null
          title: string
          total_floors: string | null
          updated_at: string | null
          user_id: string | null
          views: number | null
          zoning_type: string | null
        }
        Insert: {
          admin_boost?: number | null
          agreement_duration?: string | null
          amenities?: string[] | null
          bathrooms?: number | null
          bedrooms?: number | null
          contact_number?: string | null
          contact_requests?: number | null
          created_at?: string | null
          description?: string | null
          facing?: string | null
          featured_expiry?: string | null
          featured_priority?: number | null
          floor_number?: string | null
          furnishing_status?: string | null
          id?: string
          images?: string[] | null
          incremental_terms_percent?: number | null
          is_featured?: boolean | null
          is_negotiable?: boolean | null
          land_length?: string | null
          land_width?: string | null
          landmark?: string | null
          latitude?: number | null
          lease_amount?: number | null
          lease_duration_years?: number | null
          lease_payment_period?: string | null
          listing_type: string
          location: string
          lock_in_period_months?: number | null
          longitude?: number | null
          maintenance_charges?: number | null
          maintenance_period?: string | null
          maintenance_responsibility?: string | null
          notice_period?: string | null
          parking?: string | null
          pincode?: string | null
          popularity_score?: number | null
          possession_date?: string | null
          possession_status?: string | null
          preferred_tenants?: string[] | null
          price: number
          property_category: string
          property_type?: string | null
          sale_notes?: string | null
          saves?: number | null
          security_deposit?: number | null
          size_sqft?: number | null
          sold_date?: string | null
          sold_price?: number | null
          sold_to_name?: string | null
          sold_to_phone?: string | null
          state?: string | null
          status?: string | null
          suitable_for?: string | null
          title: string
          total_floors?: string | null
          updated_at?: string | null
          user_id?: string | null
          views?: number | null
          zoning_type?: string | null
        }
        Update: {
          admin_boost?: number | null
          agreement_duration?: string | null
          amenities?: string[] | null
          bathrooms?: number | null
          bedrooms?: number | null
          contact_number?: string | null
          contact_requests?: number | null
          created_at?: string | null
          description?: string | null
          facing?: string | null
          featured_expiry?: string | null
          featured_priority?: number | null
          floor_number?: string | null
          furnishing_status?: string | null
          id?: string
          images?: string[] | null
          incremental_terms_percent?: number | null
          is_featured?: boolean | null
          is_negotiable?: boolean | null
          land_length?: string | null
          land_width?: string | null
          landmark?: string | null
          latitude?: number | null
          lease_amount?: number | null
          lease_duration_years?: number | null
          lease_payment_period?: string | null
          listing_type?: string
          location?: string
          lock_in_period_months?: number | null
          longitude?: number | null
          maintenance_charges?: number | null
          maintenance_period?: string | null
          maintenance_responsibility?: string | null
          notice_period?: string | null
          parking?: string | null
          pincode?: string | null
          popularity_score?: number | null
          possession_date?: string | null
          possession_status?: string | null
          preferred_tenants?: string[] | null
          price?: number
          property_category?: string
          property_type?: string | null
          sale_notes?: string | null
          saves?: number | null
          security_deposit?: number | null
          size_sqft?: number | null
          sold_date?: string | null
          sold_price?: number | null
          sold_to_name?: string | null
          sold_to_phone?: string | null
          state?: string | null
          status?: string | null
          suitable_for?: string | null
          title?: string
          total_floors?: string | null
          updated_at?: string | null
          user_id?: string | null
          views?: number | null
          zoning_type?: string | null
        }
        Relationships: []
      }
      quotation_items: {
        Row: {
          created_at: string
          discount_amount: number
          id: string
          item_order: number
          line_total: number
          plot_id: string
          quantity: number
          quotation_id: string
          unit_price: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          discount_amount?: number
          id?: string
          item_order?: number
          line_total: number
          plot_id: string
          quantity?: number
          quotation_id: string
          unit_price: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          discount_amount?: number
          id?: string
          item_order?: number
          line_total?: number
          plot_id?: string
          quantity?: number
          quotation_id?: string
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quotation_items_plot_id_fkey"
            columns: ["plot_id"]
            isOneToOne: false
            referencedRelation: "plots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotation_items_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      quotations: {
        Row: {
          created_at: string
          created_by: string
          expiry_date: string | null
          id: string
          lead_id: string
          notes: string | null
          project_id: string
          quotation_date: string
          quotation_number: string | null
          total_amount: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          expiry_date?: string | null
          id?: string
          lead_id: string
          notes?: string | null
          project_id: string
          quotation_date?: string
          quotation_number?: string | null
          total_amount: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expiry_date?: string | null
          id?: string
          lead_id?: string
          notes?: string | null
          project_id?: string
          quotation_date?: string
          quotation_number?: string | null
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quotations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      recruitment_applications: {
        Row: {
          assigned_hr_id: string | null
          completed_at: string | null
          created_at: string
          current_stage_id: string | null
          date_of_joining: string | null
          id: string
          job_application_id: string
          notes: string | null
          organization_id: string
          rejection_reason: string | null
          status: string
          updated_at: string
        }
        Insert: {
          assigned_hr_id?: string | null
          completed_at?: string | null
          created_at?: string
          current_stage_id?: string | null
          date_of_joining?: string | null
          id?: string
          job_application_id: string
          notes?: string | null
          organization_id: string
          rejection_reason?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          assigned_hr_id?: string | null
          completed_at?: string | null
          created_at?: string
          current_stage_id?: string | null
          date_of_joining?: string | null
          id?: string
          job_application_id?: string
          notes?: string | null
          organization_id?: string
          rejection_reason?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recruitment_applications_assigned_hr_id_fkey"
            columns: ["assigned_hr_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recruitment_applications_current_stage_id_fkey"
            columns: ["current_stage_id"]
            isOneToOne: false
            referencedRelation: "recruitment_stage_configs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recruitment_applications_job_app_fkey"
            columns: ["job_application_id"]
            isOneToOne: true
            referencedRelation: "job_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recruitment_applications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      recruitment_stage_configs: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          is_mandatory: boolean
          organization_id: string
          stage_name: string
          stage_order: number
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_mandatory?: boolean
          organization_id: string
          stage_name: string
          stage_order: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_mandatory?: boolean
          organization_id?: string
          stage_name?: string
          stage_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "recruitment_stage_configs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      recruitment_stage_progress: {
        Row: {
          completed_at: string | null
          completed_by: string | null
          created_at: string
          id: string
          notes: string | null
          recruitment_application_id: string
          stage_id: string
          status: string
        }
        Insert: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          recruitment_application_id: string
          stage_id: string
          status?: string
        }
        Update: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          recruitment_application_id?: string
          stage_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "recruitment_stage_progress_app_fkey"
            columns: ["recruitment_application_id"]
            isOneToOne: false
            referencedRelation: "recruitment_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recruitment_stage_progress_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recruitment_stage_progress_stage_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "recruitment_stage_configs"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_items: {
        Row: {
          created_at: string
          id: string
          item_order: number
          plot_id: string
          sale_id: string
          sold_price: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_order?: number
          plot_id: string
          sale_id: string
          sold_price: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          item_order?: number
          plot_id?: string
          sale_id?: string
          sold_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_plot_id_fkey"
            columns: ["plot_id"]
            isOneToOne: false
            referencedRelation: "plots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          created_at: string
          created_by: string
          expected_registry_date: string | null
          id: string
          lead_id: string
          notes: string | null
          quotation_id: string | null
          sale_date: string
          sold_by: string | null
          sold_to: string | null
          total_amount: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          expected_registry_date?: string | null
          id?: string
          lead_id: string
          notes?: string | null
          quotation_id?: string | null
          sale_date?: string
          sold_by?: string | null
          sold_to?: string | null
          total_amount: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expected_registry_date?: string | null
          id?: string
          lead_id?: string
          notes?: string | null
          quotation_id?: string | null
          sale_date?: string
          sold_by?: string | null
          sold_to?: string | null
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      service_tokens: {
        Row: {
          app: string
          created_at: string | null
          expo_push_token: string
          id: string
          platform: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          app: string
          created_at?: string | null
          expo_push_token: string
          id?: string
          platform: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          app?: string
          created_at?: string | null
          expo_push_token?: string
          id?: string
          platform?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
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
        Insert: {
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
        Update: {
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
        Relationships: []
      }
      support_queries: {
        Row: {
          answer: string
          created_at: string | null
          id: string
          is_beginner_friendly: boolean | null
          link: string | null
          question: string
          suggestions: Json | null
          topic_id: string | null
        }
        Insert: {
          answer: string
          created_at?: string | null
          id?: string
          is_beginner_friendly?: boolean | null
          link?: string | null
          question: string
          suggestions?: Json | null
          topic_id?: string | null
        }
        Update: {
          answer?: string
          created_at?: string | null
          id?: string
          is_beginner_friendly?: boolean | null
          link?: string | null
          question?: string
          suggestions?: Json | null
          topic_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_queries_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "support_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      support_topics: {
        Row: {
          created_at: string | null
          display_order: number | null
          icon: string | null
          id: string
          name: string
          total_queries: number | null
        }
        Insert: {
          created_at?: string | null
          display_order?: number | null
          icon?: string | null
          id?: string
          name: string
          total_queries?: number | null
        }
        Update: {
          created_at?: string | null
          display_order?: number | null
          icon?: string | null
          id?: string
          name?: string
          total_queries?: number | null
        }
        Relationships: []
      }
      timeline_events: {
        Row: {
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
        Insert: {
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
        Update: {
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
        Relationships: [
          {
            foreignKeyName: "timeline_events_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timeline_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      timeline_notes: {
        Row: {
          content: string
          created_at: string | null
          created_by: string
          event_id: string
          id: string
          is_private: boolean | null
          updated_at: string | null
        }
        Insert: {
          content: string
          created_at?: string | null
          created_by: string
          event_id: string
          id?: string
          is_private?: boolean | null
          updated_at?: string | null
        }
        Update: {
          content?: string
          created_at?: string | null
          created_by?: string
          event_id?: string
          id?: string
          is_private?: boolean | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "timeline_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timeline_notes_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "timeline_events"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_release_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_notes: string | null
          hold_by_snapshot: string | null
          hold_status_snapshot: string | null
          hold_valid_till_snapshot: string | null
          id: string
          lead_id: string
          new_lead_id: string | null
          organization_id: string
          plot_id: string
          reason: string
          requested_at: string
          requested_by: string
          status: Database["public"]["Enums"]["unit_release_request_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          hold_by_snapshot?: string | null
          hold_status_snapshot?: string | null
          hold_valid_till_snapshot?: string | null
          id?: string
          lead_id: string
          new_lead_id?: string | null
          organization_id: string
          plot_id: string
          reason: string
          requested_at?: string
          requested_by: string
          status?: Database["public"]["Enums"]["unit_release_request_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          hold_by_snapshot?: string | null
          hold_status_snapshot?: string | null
          hold_valid_till_snapshot?: string | null
          id?: string
          lead_id?: string
          new_lead_id?: string | null
          organization_id?: string
          plot_id?: string
          reason?: string
          requested_at?: string
          requested_by?: string
          status?: Database["public"]["Enums"]["unit_release_request_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "unit_release_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_release_requests_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_release_requests_new_lead_id_fkey"
            columns: ["new_lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_release_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_release_requests_plot_id_fkey"
            columns: ["plot_id"]
            isOneToOne: false
            referencedRelation: "plots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_release_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_timeline_events: {
        Row: {
          created_at: string | null
          created_by: string | null
          description: string | null
          duration: number | null
          event_date: string | null
          event_subtype: string | null
          event_type: string
          id: string
          is_private: boolean | null
          metadata: Json | null
          notes: string | null
          organization_id: string
          outcome: string | null
          plot_id: string
          priority: string | null
          title: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          duration?: number | null
          event_date?: string | null
          event_subtype?: string | null
          event_type: string
          id?: string
          is_private?: boolean | null
          metadata?: Json | null
          notes?: string | null
          organization_id: string
          outcome?: string | null
          plot_id: string
          priority?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          duration?: number | null
          event_date?: string | null
          event_subtype?: string | null
          event_type?: string
          id?: string
          is_private?: boolean | null
          metadata?: Json | null
          notes?: string | null
          organization_id?: string
          outcome?: string | null
          plot_id?: string
          priority?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "unit_timeline_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_timeline_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_timeline_events_plot_id_fkey"
            columns: ["plot_id"]
            isOneToOne: false
            referencedRelation: "plots"
            referencedColumns: ["id"]
          },
        ]
      }
      user_activity_logs: {
        Row: {
          activity_name: string
          activity_type: string
          created_at: string | null
          details: Json | null
          id: string
          ip_address: string | null
          session_id: string | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          activity_name: string
          activity_type: string
          created_at?: string | null
          details?: Json | null
          id?: string
          ip_address?: string | null
          session_id?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          activity_name?: string
          activity_type?: string
          created_at?: string | null
          details?: Json | null
          id?: string
          ip_address?: string | null
          session_id?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_activity_logs_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "user_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_activity_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_sessions: {
        Row: {
          active_duration: number | null
          browser: string | null
          created_at: string | null
          device: string | null
          id: string
          ip_address: string | null
          is_active: boolean | null
          location_city: string | null
          location_country: string | null
          login_at: string | null
          logout_at: string | null
          os: string | null
          session_token: string | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          active_duration?: number | null
          browser?: string | null
          created_at?: string | null
          device?: string | null
          id?: string
          ip_address?: string | null
          is_active?: boolean | null
          location_city?: string | null
          location_country?: string | null
          login_at?: string | null
          logout_at?: string | null
          os?: string | null
          session_token?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          active_duration?: number | null
          browser?: string | null
          created_at?: string | null
          device?: string | null
          id?: string
          ip_address?: string | null
          is_active?: boolean | null
          location_city?: string | null
          location_country?: string | null
          login_at?: string | null
          logout_at?: string | null
          os?: string | null
          session_token?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_subscriptions: {
        Row: {
          auto_renew: boolean | null
          created_at: string | null
          end_date: string | null
          id: string
          payment_reference: string | null
          payment_status: string | null
          plan_id: string | null
          start_date: string | null
          status: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          auto_renew?: boolean | null
          created_at?: string | null
          end_date?: string | null
          id?: string
          payment_reference?: string | null
          payment_status?: string | null
          plan_id?: string | null
          start_date?: string | null
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          auto_renew?: boolean | null
          created_at?: string | null
          end_date?: string | null
          id?: string
          payment_reference?: string | null
          payment_status?: string | null
          plan_id?: string | null
          start_date?: string | null
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          aadhaar_number: string | null
          address: string | null
          agent_type: string | null
          auth_provider: string | null
          bank_account_number: string | null
          bank_ifsc: string | null
          biometric_id: string | null
          callerdesk_extension: string | null
          callerdesk_member_id: number | null
          callerdesk_token: string | null
          city: string | null
          created_at: string
          current_call_id: string | null
          date_of_birth: string | null
          date_of_joining: string | null
          deduction_per_late: number | null
          department: string | null
          department_id: string | null
          designation: string | null
          device_type: string | null
          email: string
          email_verified: boolean | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          emergency_contact_relation: string | null
          employee_id: string | null
          employment_status:
            | Database["public"]["Enums"]["employment_status"]
            | null
          employment_type: Database["public"]["Enums"]["employment_type"] | null
          esi_amount: number | null
          esi_enabled: boolean | null
          expo_push_token: string | null
          expo_token_active: boolean | null
          expo_token_updated_at: string | null
          fcm_token: string | null
          features: string[] | null
          google_id: string | null
          hr_manager_id: string | null
          id: string
          is_approved: boolean | null
          is_available_for_calls: boolean | null
          last_attendance_sync: string | null
          last_login: string | null
          last_logout: string | null
          last_seen: string | null
          last_token_refresh: string | null
          lead_statuses: string[] | null
          name: string
          onboarding_status:
            | Database["public"]["Enums"]["onboarding_status"]
            | null
          organization_id: string | null
          organization_token: string | null
          overtime_rate: number | null
          pan_number: string | null
          parent_id: string | null
          password_hash: string | null
          per_day_salary: number | null
          per_hour_salary: number | null
          permissions: string[] | null
          pf_amount: number | null
          pf_enabled: boolean | null
          phone: string | null
          picture: string | null
          pincode: string | null
          preferences: Json | null
          profile_image: string | null
          profile_type: string | null
          reporting_manager_id: string | null
          resume_path: string | null
          role: Database["public"]["Enums"]["crm_role"]
          salary: number | null
          salary_allowances: Json | null
          salary_deductions: Json | null
          shift_id: string | null
          source: string | null
          state: string | null
          status: Database["public"]["Enums"]["crm_user_status"]
          tata_extension: string | null
          temp_password: string | null
          token_active: boolean | null
          updated_at: string
          user_agent: string | null
          working_day_plan_id: string | null
        }
        Insert: {
          aadhaar_number?: string | null
          address?: string | null
          agent_type?: string | null
          auth_provider?: string | null
          bank_account_number?: string | null
          bank_ifsc?: string | null
          biometric_id?: string | null
          callerdesk_extension?: string | null
          callerdesk_member_id?: number | null
          callerdesk_token?: string | null
          city?: string | null
          created_at?: string
          current_call_id?: string | null
          date_of_birth?: string | null
          date_of_joining?: string | null
          deduction_per_late?: number | null
          department?: string | null
          department_id?: string | null
          designation?: string | null
          device_type?: string | null
          email: string
          email_verified?: boolean | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relation?: string | null
          employee_id?: string | null
          employment_status?:
            | Database["public"]["Enums"]["employment_status"]
            | null
          employment_type?:
            | Database["public"]["Enums"]["employment_type"]
            | null
          esi_amount?: number | null
          esi_enabled?: boolean | null
          expo_push_token?: string | null
          expo_token_active?: boolean | null
          expo_token_updated_at?: string | null
          fcm_token?: string | null
          features?: string[] | null
          google_id?: string | null
          hr_manager_id?: string | null
          id?: string
          is_approved?: boolean | null
          is_available_for_calls?: boolean | null
          last_attendance_sync?: string | null
          last_login?: string | null
          last_logout?: string | null
          last_seen?: string | null
          last_token_refresh?: string | null
          lead_statuses?: string[] | null
          name: string
          onboarding_status?:
            | Database["public"]["Enums"]["onboarding_status"]
            | null
          organization_id?: string | null
          organization_token?: string | null
          overtime_rate?: number | null
          pan_number?: string | null
          parent_id?: string | null
          password_hash?: string | null
          per_day_salary?: number | null
          per_hour_salary?: number | null
          permissions?: string[] | null
          pf_amount?: number | null
          pf_enabled?: boolean | null
          phone?: string | null
          picture?: string | null
          pincode?: string | null
          preferences?: Json | null
          profile_image?: string | null
          profile_type?: string | null
          reporting_manager_id?: string | null
          resume_path?: string | null
          role?: Database["public"]["Enums"]["crm_role"]
          salary?: number | null
          salary_allowances?: Json | null
          salary_deductions?: Json | null
          shift_id?: string | null
          source?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["crm_user_status"]
          tata_extension?: string | null
          temp_password?: string | null
          token_active?: boolean | null
          updated_at?: string
          user_agent?: string | null
          working_day_plan_id?: string | null
        }
        Update: {
          aadhaar_number?: string | null
          address?: string | null
          agent_type?: string | null
          auth_provider?: string | null
          bank_account_number?: string | null
          bank_ifsc?: string | null
          biometric_id?: string | null
          callerdesk_extension?: string | null
          callerdesk_member_id?: number | null
          callerdesk_token?: string | null
          city?: string | null
          created_at?: string
          current_call_id?: string | null
          date_of_birth?: string | null
          date_of_joining?: string | null
          deduction_per_late?: number | null
          department?: string | null
          department_id?: string | null
          designation?: string | null
          device_type?: string | null
          email?: string
          email_verified?: boolean | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relation?: string | null
          employee_id?: string | null
          employment_status?:
            | Database["public"]["Enums"]["employment_status"]
            | null
          employment_type?:
            | Database["public"]["Enums"]["employment_type"]
            | null
          esi_amount?: number | null
          esi_enabled?: boolean | null
          expo_push_token?: string | null
          expo_token_active?: boolean | null
          expo_token_updated_at?: string | null
          fcm_token?: string | null
          features?: string[] | null
          google_id?: string | null
          hr_manager_id?: string | null
          id?: string
          is_approved?: boolean | null
          is_available_for_calls?: boolean | null
          last_attendance_sync?: string | null
          last_login?: string | null
          last_logout?: string | null
          last_seen?: string | null
          last_token_refresh?: string | null
          lead_statuses?: string[] | null
          name?: string
          onboarding_status?:
            | Database["public"]["Enums"]["onboarding_status"]
            | null
          organization_id?: string | null
          organization_token?: string | null
          overtime_rate?: number | null
          pan_number?: string | null
          parent_id?: string | null
          password_hash?: string | null
          per_day_salary?: number | null
          per_hour_salary?: number | null
          permissions?: string[] | null
          pf_amount?: number | null
          pf_enabled?: boolean | null
          phone?: string | null
          picture?: string | null
          pincode?: string | null
          preferences?: Json | null
          profile_image?: string | null
          profile_type?: string | null
          reporting_manager_id?: string | null
          resume_path?: string | null
          role?: Database["public"]["Enums"]["crm_role"]
          salary?: number | null
          salary_allowances?: Json | null
          salary_deductions?: Json | null
          shift_id?: string | null
          source?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["crm_user_status"]
          tata_extension?: string | null
          temp_password?: string | null
          token_active?: boolean | null
          updated_at?: string
          user_agent?: string | null
          working_day_plan_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "users_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_hr_manager_id_fkey"
            columns: ["hr_manager_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_reporting_manager_id_fkey"
            columns: ["reporting_manager_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "working_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_working_day_plan_id_fkey"
            columns: ["working_day_plan_id"]
            isOneToOne: false
            referencedRelation: "working_day_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      websites: {
        Row: {
          created_at: string
          id: string
          is_active: boolean | null
          organization_id: string
          organization_token: string
          rule_id: string | null
          source_type: string
          updated_at: string
          website_name: string
          website_url: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean | null
          organization_id: string
          organization_token: string
          rule_id?: string | null
          source_type?: string
          updated_at?: string
          website_name: string
          website_url: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean | null
          organization_id?: string
          organization_token?: string
          rule_id?: string | null
          source_type?: string
          updated_at?: string
          website_name?: string
          website_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "websites_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "websites_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "assignment_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_broadcast_queue: {
        Row: {
          created_at: string | null
          created_by: string | null
          error_log: string | null
          failed_leads: number | null
          group_id: string
          id: string
          organization_id: string
          processed_leads: number | null
          scheduled_at: string | null
          status: Database["public"]["Enums"]["broadcast_status"] | null
          template_name: string
          template_params: Json | null
          total_leads: number | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          error_log?: string | null
          failed_leads?: number | null
          group_id: string
          id?: string
          organization_id: string
          processed_leads?: number | null
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["broadcast_status"] | null
          template_name: string
          template_params?: Json | null
          total_leads?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          error_log?: string | null
          failed_leads?: number | null
          group_id?: string
          id?: string
          organization_id?: string
          processed_leads?: number | null
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["broadcast_status"] | null
          template_name?: string
          template_params?: Json | null
          total_leads?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_broadcast_queue_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_broadcast_queue_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_lead_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_broadcast_queue_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_chats: {
        Row: {
          created_at: string | null
          customer_phone: string
          full_name: string | null
          id: string
          last_message_at: string | null
          organization_id: string | null
          unread_count: number | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          customer_phone: string
          full_name?: string | null
          id?: string
          last_message_at?: string | null
          organization_id?: string | null
          unread_count?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          customer_phone?: string
          full_name?: string | null
          id?: string
          last_message_at?: string | null
          organization_id?: string | null
          unread_count?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_chats_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_data: {
        Row: {
          approved_template_name: string | null
          created_at: string | null
          id: string
          is_chat_added: boolean | null
          last_message_sent_at: string | null
          metadata: Json | null
          organization_id: string | null
          phone_number: string
          template_status: string | null
          updated_at: string | null
        }
        Insert: {
          approved_template_name?: string | null
          created_at?: string | null
          id?: string
          is_chat_added?: boolean | null
          last_message_sent_at?: string | null
          metadata?: Json | null
          organization_id?: string | null
          phone_number: string
          template_status?: string | null
          updated_at?: string | null
        }
        Update: {
          approved_template_name?: string | null
          created_at?: string | null
          id?: string
          is_chat_added?: boolean | null
          last_message_sent_at?: string | null
          metadata?: Json | null
          organization_id?: string | null
          phone_number?: string
          template_status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_data_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_group_leads: {
        Row: {
          created_at: string | null
          external_name: string | null
          external_phone: string | null
          group_id: string
          lead_id: string | null
        }
        Insert: {
          created_at?: string | null
          external_name?: string | null
          external_phone?: string | null
          group_id: string
          lead_id?: string | null
        }
        Update: {
          created_at?: string | null
          external_name?: string | null
          external_phone?: string | null
          group_id?: string
          lead_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_group_leads_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_lead_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_group_leads_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_lead_groups: {
        Row: {
          created_at: string | null
          created_by: string
          description: string | null
          id: string
          name: string
          organization_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by: string
          description?: string | null
          id?: string
          name: string
          organization_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string
          description?: string | null
          id?: string
          name?: string
          organization_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_lead_groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_lead_groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_messages: {
        Row: {
          body: string | null
          chat_id: string | null
          created_at: string | null
          direction: string
          id: string
          message_type: string
          meta_message_id: string | null
          timestamp: string | null
        }
        Insert: {
          body?: string | null
          chat_id?: string | null
          created_at?: string | null
          direction: string
          id?: string
          message_type?: string
          meta_message_id?: string | null
          timestamp?: string | null
        }
        Update: {
          body?: string | null
          chat_id?: string | null
          created_at?: string | null
          direction?: string
          id?: string
          message_type?: string
          meta_message_id?: string | null
          timestamp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_chats"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_template_registry: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string
          organization_id: string | null
          template_name: string
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          organization_id?: string | null
          template_name: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          organization_id?: string | null
          template_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_template_registry_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_template_registry_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_workflow_steps: {
        Row: {
          created_at: string | null
          delay_minutes: number | null
          id: string
          metadata: Json | null
          step_order: number
          template_name: string
          updated_at: string | null
          workflow_id: string | null
        }
        Insert: {
          created_at?: string | null
          delay_minutes?: number | null
          id?: string
          metadata?: Json | null
          step_order: number
          template_name: string
          updated_at?: string | null
          workflow_id?: string | null
        }
        Update: {
          created_at?: string | null
          delay_minutes?: number | null
          id?: string
          metadata?: Json | null
          step_order?: number
          template_name?: string
          updated_at?: string | null
          workflow_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_workflow_steps_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_workflows: {
        Row: {
          created_at: string | null
          id: string
          is_active: boolean | null
          metadata: Json | null
          name: string
          organization_id: string | null
          trigger_type: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          metadata?: Json | null
          name: string
          organization_id?: string | null
          trigger_type: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          metadata?: Json | null
          name?: string
          organization_id?: string | null
          trigger_type?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_workflows_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      working_day_plans: {
        Row: {
          created_at: string | null
          created_by: string
          id: string
          organization_id: string
          plan_name: string
          updated_at: string | null
          working_days: number[]
        }
        Insert: {
          created_at?: string | null
          created_by: string
          id?: string
          organization_id: string
          plan_name: string
          updated_at?: string | null
          working_days?: number[]
        }
        Update: {
          created_at?: string | null
          created_by?: string
          id?: string
          organization_id?: string
          plan_name?: string
          updated_at?: string | null
          working_days?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "working_day_plans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "working_day_plans_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      working_shifts: {
        Row: {
          created_at: string | null
          created_by: string
          end_time: string
          grace_minutes: number
          id: string
          organization_id: string
          shift_name: string
          start_time: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by: string
          end_time: string
          grace_minutes?: number
          id?: string
          organization_id: string
          shift_name: string
          start_time: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string
          end_time?: string
          grace_minutes?: number
          id?: string
          organization_id?: string
          shift_name?: string
          start_time?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "working_shifts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "working_shifts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_user_fcm_tokens: {
        Args: { p_user_id: string }
        Returns: {
          device_type: string
          fcm_token: string
        }[]
      }
      revoke_all_user_sessions: { Args: { p_user_id: string }; Returns: number }
      revoke_user_session: { Args: { p_session_id: string }; Returns: boolean }
    }
    Enums: {
      appraisal_feedback_type: "strength" | "improvement_area" | "goal"
      appraisal_status: "draft" | "in_progress" | "completed" | "cancelled"
      attendance_source: "biometric" | "manual" | "mobile_app"
      attendance_status:
        | "present"
        | "absent"
        | "half_day"
        | "on_leave"
        | "short_leave"
      biometric_sync_status: "success" | "failed" | "partial"
      biometric_sync_type: "attendance" | "users" | "full"
      broadcast_status:
        | "pending"
        | "processing"
        | "completed"
        | "failed"
        | "cancelled"
      crm_lead_priority: "Normal" | "High" | "Urgent"
      crm_notification_delivery_status:
        | "pending"
        | "sent"
        | "failed"
        | "delivered"
      crm_notification_priority: "low" | "normal" | "high" | "urgent"
      crm_notification_type:
        | "lead_assigned"
        | "lead_updated"
        | "lead_created"
        | "user_created"
        | "user_approved"
        | "permission_granted"
        | "system_alert"
        | "integration_sync"
        | "task_reminder"
        | "message"
      crm_role:
        | "administrator"
        | "super_admin"
        | "sub_admin"
        | "user"
        | "organization"
        | "manager"
        | "agent"
        | "hr"
        | "other"
        | "channel_partner"
        | "independent_agent"
      crm_user_status: "active" | "inactive" | "suspended"
      employment_status: "active" | "on_leave" | "terminated" | "resigned"
      employment_type: "full_time" | "part_time" | "contract" | "intern"
      feedback_priority: "low" | "medium" | "high"
      feedback_recipient_type: "hr" | "manager" | "organization" | "individual"
      feedback_status: "new" | "in_progress" | "waiting" | "resolved" | "closed"
      feedback_type: "complaint" | "suggestion" | "appreciation" | "issue"
      hrms_document_type:
        | "offer_letter"
        | "id_proof"
        | "address_proof"
        | "experience_certificate"
        | "salary_slip"
        | "policy"
        | "other"
      hrms_task_priority: "low" | "normal" | "high" | "urgent"
      hrms_task_status:
        | "pending"
        | "in_progress"
        | "completed"
        | "overdue"
        | "cancelled"
      kpi_status: "on_track" | "at_risk" | "below_target"
      leave_request_status: "pending" | "approved" | "rejected" | "cancelled"
      onboarding_status: "pending" | "in_progress" | "completed" | "rejected"
      payroll_sync_status: "success" | "failed" | "partial"
      payroll_sync_type: "salary" | "incentive" | "attendance" | "full"
      plot_status:
        | "available"
        | "sold"
        | "hold"
        | "strong_hold"
        | "registry"
        | "resell"
      profile_type:
        | "site_manager"
        | "engineer"
        | "accountant"
        | "receptionist"
        | "it"
        | "trainer"
      task_status: "open" | "closed"
      task_type: "call" | "meeting" | "email"
      unit_release_request_status:
        | "requested"
        | "approved"
        | "rejected"
        | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      appraisal_feedback_type: ["strength", "improvement_area", "goal"],
      appraisal_status: ["draft", "in_progress", "completed", "cancelled"],
      attendance_source: ["biometric", "manual", "mobile_app"],
      attendance_status: [
        "present",
        "absent",
        "half_day",
        "on_leave",
        "short_leave",
      ],
      biometric_sync_status: ["success", "failed", "partial"],
      biometric_sync_type: ["attendance", "users", "full"],
      broadcast_status: [
        "pending",
        "processing",
        "completed",
        "failed",
        "cancelled",
      ],
      crm_lead_priority: ["Normal", "High", "Urgent"],
      crm_notification_delivery_status: [
        "pending",
        "sent",
        "failed",
        "delivered",
      ],
      crm_notification_priority: ["low", "normal", "high", "urgent"],
      crm_notification_type: [
        "lead_assigned",
        "lead_updated",
        "lead_created",
        "user_created",
        "user_approved",
        "permission_granted",
        "system_alert",
        "integration_sync",
        "task_reminder",
        "message",
      ],
      crm_role: [
        "administrator",
        "super_admin",
        "sub_admin",
        "user",
        "organization",
        "manager",
        "agent",
        "hr",
        "other",
        "channel_partner",
        "independent_agent",
      ],
      crm_user_status: ["active", "inactive", "suspended"],
      employment_status: ["active", "on_leave", "terminated", "resigned"],
      employment_type: ["full_time", "part_time", "contract", "intern"],
      feedback_priority: ["low", "medium", "high"],
      feedback_recipient_type: ["hr", "manager", "organization", "individual"],
      feedback_status: ["new", "in_progress", "waiting", "resolved", "closed"],
      feedback_type: ["complaint", "suggestion", "appreciation", "issue"],
      hrms_document_type: [
        "offer_letter",
        "id_proof",
        "address_proof",
        "experience_certificate",
        "salary_slip",
        "policy",
        "other",
      ],
      hrms_task_priority: ["low", "normal", "high", "urgent"],
      hrms_task_status: [
        "pending",
        "in_progress",
        "completed",
        "overdue",
        "cancelled",
      ],
      kpi_status: ["on_track", "at_risk", "below_target"],
      leave_request_status: ["pending", "approved", "rejected", "cancelled"],
      onboarding_status: ["pending", "in_progress", "completed", "rejected"],
      payroll_sync_status: ["success", "failed", "partial"],
      payroll_sync_type: ["salary", "incentive", "attendance", "full"],
      plot_status: [
        "available",
        "sold",
        "hold",
        "strong_hold",
        "registry",
        "resell",
      ],
      profile_type: [
        "site_manager",
        "engineer",
        "accountant",
        "receptionist",
        "it",
        "trainer",
      ],
      task_status: ["open", "closed"],
      task_type: ["call", "meeting", "email"],
      unit_release_request_status: [
        "requested",
        "approved",
        "rejected",
        "cancelled",
      ],
    },
  },
} as const
