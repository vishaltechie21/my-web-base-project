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
          created_at: string
          description: string | null
          id: string
          is_active: boolean | null
          is_default: boolean | null
          organization_id: string
          rule_name: string
          updated_at: string
        }
        Insert: {
          assignment_method?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          organization_id: string
          rule_name: string
          updated_at?: string
        }
        Update: {
          assignment_method?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          organization_id?: string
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
          created_at: string | null
          id: string
          lead_id: string | null
          notes: string | null
          organization_id: string
          recording_url: string | null
          smartflo_call_id: string
          tata_agent_id: string | null
          tata_agent_name: string | null
          tata_agent_number: string | null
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
          created_at?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          organization_id: string
          recording_url?: string | null
          smartflo_call_id: string
          tata_agent_id?: string | null
          tata_agent_name?: string | null
          tata_agent_number?: string | null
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
          created_at?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          organization_id?: string
          recording_url?: string | null
          smartflo_call_id?: string
          tata_agent_id?: string | null
          tata_agent_name?: string | null
          tata_agent_number?: string | null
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
          form_name: string | null
          full_name: string | null
          id: string
          industry: string | null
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
          postal_code: string | null
          plot_id: string | null
          plot_ids: string[]
          primary_plot_id: string | null
          priority: Database["public"]["Enums"]["crm_lead_priority"] | null
          private: boolean | null
          project_interested: string | null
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
          form_name?: string | null
          full_name?: string | null
          id: string
          industry?: string | null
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
          postal_code?: string | null
          plot_id?: string | null
          plot_ids?: string[]
          primary_plot_id?: string | null
          priority?: Database["public"]["Enums"]["crm_lead_priority"] | null
          private?: boolean | null
          project_interested?: string | null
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
          form_name?: string | null
          full_name?: string | null
          id?: string
          industry?: string | null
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
          postal_code?: string | null
          plot_id?: string | null
          plot_ids?: string[]
          primary_plot_id?: string | null
          priority?: Database["public"]["Enums"]["crm_lead_priority"] | null
          private?: boolean | null
          project_interested?: string | null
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
          created_at: string | null
          id: string
          organization_id: string | null
          page_id: string
          page_token: string
          updated_at: string | null
        }
        Insert: {
          app_id: string
          app_secret: string
          created_at?: string | null
          id?: string
          organization_id?: string | null
          page_id: string
          page_token: string
          updated_at?: string | null
        }
        Update: {
          app_id?: string
          app_secret?: string
          created_at?: string | null
          id?: string
          organization_id?: string | null
          page_id?: string
          page_token?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meta_webhook_config_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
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
          type: Database["public"]["Enums"]["crm_notification_type"]
          user_id: string
        }
        Insert: {
          action_type?: string | null
          body: string
          channels?: string[] | null
          created_at?: string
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
          type: Database["public"]["Enums"]["crm_notification_type"]
          user_id: string
        }
        Update: {
          action_type?: string | null
          body?: string
          channels?: string[] | null
          created_at?: string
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
          type?: Database["public"]["Enums"]["crm_notification_type"]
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
      organization_tata_tele_config: {
        Row: {
          created_at: string | null
          id: string
          is_active: boolean | null
          organization_id: string
          smartflo_account_id: string
          smartflo_api_key: string
          smartflo_api_secret: string
          smartflo_phone_number: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          organization_id: string
          smartflo_account_id: string
          smartflo_api_key: string
          smartflo_api_secret: string
          smartflo_phone_number: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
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
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      timeline_events: {
        Row: {
          agent_id: string
          created_at: string | null
          description: string | null
          duration: number | null
          event_date: string | null
          event_subtype: string
          event_type: string
          id: string
          is_private: boolean | null
          lead_id: string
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
          event_date?: string | null
          event_subtype: string
          event_type: string
          id?: string
          is_private?: boolean | null
          lead_id: string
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
          event_date?: string | null
          event_subtype?: string
          event_type?: string
          id?: string
          is_private?: boolean | null
          lead_id?: string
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
            foreignKeyName: "timeline_events_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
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
      users: {
        Row: {
          created_at: string
          current_call_id: string | null
          device_type: string | null
          email: string
          fcm_token: string | null
          features: string[] | null
          id: string
          is_available_for_calls: boolean | null
          last_seen: string | null
          last_token_refresh: string | null
          name: string
          organization_id: string | null
          organization_token: string | null
          parent_id: string | null
          password_hash: string | null
          permissions: string[] | null
          phone: string | null
          preferences: Json | null
          role: Database["public"]["Enums"]["crm_role"]
          status: Database["public"]["Enums"]["crm_user_status"]
          token_active: boolean | null
          updated_at: string
          user_agent: string | null
        }
        Insert: {
          created_at?: string
          current_call_id?: string | null
          device_type?: string | null
          email: string
          fcm_token?: string | null
          features?: string[] | null
          id?: string
          is_available_for_calls?: boolean | null
          last_seen?: string | null
          last_token_refresh?: string | null
          name: string
          organization_id?: string | null
          organization_token?: string | null
          parent_id?: string | null
          password_hash?: string | null
          permissions?: string[] | null
          phone?: string | null
          preferences?: Json | null
          role?: Database["public"]["Enums"]["crm_role"]
          status?: Database["public"]["Enums"]["crm_user_status"]
          token_active?: boolean | null
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          current_call_id?: string | null
          device_type?: string | null
          email?: string
          fcm_token?: string | null
          features?: string[] | null
          id?: string
          is_available_for_calls?: boolean | null
          last_seen?: string | null
          last_token_refresh?: string | null
          name?: string
          organization_id?: string | null
          organization_token?: string | null
          parent_id?: string | null
          password_hash?: string | null
          permissions?: string[] | null
          phone?: string | null
          preferences?: Json | null
          role?: Database["public"]["Enums"]["crm_role"]
          status?: Database["public"]["Enums"]["crm_user_status"]
          token_active?: boolean | null
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: [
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
    }
    Enums: {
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
      crm_user_status: "active" | "inactive" | "suspended"
      task_status: "open" | "closed"
      task_type: "call" | "meeting" | "email"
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
      ],
      crm_user_status: ["active", "inactive", "suspended"],
      task_status: ["open", "closed"],
      task_type: ["call", "meeting", "email"],
    },
  },
} as const