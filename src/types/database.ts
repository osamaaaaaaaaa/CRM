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
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      activities: {
        Row: {
          assigned_to: string | null
          company_id: string | null
          completed_at: string | null
          contact_id: string | null
          created_at: string
          created_by: string
          deal_id: string | null
          description: string | null
          due_at: string | null
          id: string
          kind: string
          lead_id: string | null
          outcome: string | null
          priority: string
          subject: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          company_id?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          deal_id?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          kind?: string
          lead_id?: string | null
          outcome?: string | null
          priority?: string
          subject: string
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          company_id?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          deal_id?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          kind?: string
          lead_id?: string | null
          outcome?: string | null
          priority?: string
          subject?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_rules: {
        Row: {
          actions: Json
          condition: Json | null
          created_at: string
          created_by: string
          id: string
          is_active: boolean
          name: string
          tenant_id: string
          trigger_stage_id: string | null
          trigger_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actions: Json
          condition?: Json | null
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          name: string
          tenant_id?: string
          trigger_stage_id?: string | null
          trigger_type: string
          updated_at?: string
        }
        Update: {
          actions?: Json
          condition?: Json | null
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          name?: string
          tenant_id?: string
          trigger_stage_id?: string | null
          trigger_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_rules_trigger_stage_id_fkey"
            columns: ["trigger_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_runs: {
        Row: {
          created_at: string
          created_by: string
          dedupe_key: string
          error: string | null
          id: string
          record_id: string
          record_label: string
          record_type: string
          rule_id: string
          status: string
          summary: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          dedupe_key: string
          error?: string | null
          id?: string
          record_id: string
          record_label?: string
          record_type: string
          rule_id: string
          status?: string
          summary?: string
          tenant_id?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          dedupe_key?: string
          error?: string | null
          id?: string
          record_id?: string
          record_label?: string
          record_type?: string
          rule_id?: string
          status?: string
          summary?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_runs_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "automation_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      call_recordings: {
        Row: {
          analysis: Json | null
          analysed_at: string | null
          created_at: string
          created_by: string
          customer_word_count: number | null
          deal_id: string | null
          duration_seconds: number | null
          file_name: string | null
          file_path: string
          file_size_bytes: number | null
          id: string
          intent_score: number | null
          lead_id: string | null
          mime_type: string | null
          next_step: string | null
          next_step_due: string | null
          objections: Json
          objections_answered: number | null
          objections_total: number | null
          owner_id: string | null
          recorded_at: string
          rep_questions: number | null
          rep_word_count: number | null
          status: string
          summary: string | null
          talk_ratio: number | null
          tenant_id: string
          title: string | null
          tone: string | null
          transcript: string | null
          transcription_error: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analysis?: Json | null
          analysed_at?: string | null
          created_at?: string
          created_by?: string
          customer_word_count?: number | null
          deal_id?: string | null
          duration_seconds?: number | null
          file_name?: string | null
          file_path: string
          file_size_bytes?: number | null
          id?: string
          intent_score?: number | null
          lead_id?: string | null
          mime_type?: string | null
          next_step?: string | null
          next_step_due?: string | null
          objections?: Json
          objections_answered?: number | null
          objections_total?: number | null
          owner_id?: string | null
          recorded_at?: string
          rep_questions?: number | null
          rep_word_count?: number | null
          status?: string
          summary?: string | null
          talk_ratio?: number | null
          tenant_id: string
          title?: string | null
          tone?: string | null
          transcript?: string | null
          transcription_error?: string | null
          updated_at?: string
        }
        Update: {
          analysis?: Json | null
          analysed_at?: string | null
          created_at?: string
          created_by?: string
          customer_word_count?: number | null
          deal_id?: string | null
          duration_seconds?: number | null
          file_name?: string | null
          file_path?: string
          file_size_bytes?: number | null
          id?: string
          intent_score?: number | null
          lead_id?: string | null
          mime_type?: string | null
          next_step?: string | null
          next_step_due?: string | null
          objections?: Json
          objections_answered?: number | null
          objections_total?: number | null
          owner_id?: string | null
          recorded_at?: string
          rep_questions?: number | null
          rep_word_count?: number | null
          status?: string
          summary?: string | null
          talk_ratio?: number | null
          tenant_id?: string
          title?: string | null
          tone?: string | null
          transcript?: string | null
          transcription_error?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_recordings_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_recordings_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_recordings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_shares: {
        Row: {
          agent_id: string
          amount_minor: number
          commission_id: string
          created_at: string
          created_by: string
          id: string
          position: number
          share_bp: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          amount_minor?: number
          commission_id: string
          created_at?: string
          created_by?: string
          id?: string
          position?: number
          share_bp: number
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          amount_minor?: number
          commission_id?: string
          created_at?: string
          created_by?: string
          id?: string
          position?: number
          share_bp?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_shares_commission_id_tenant_id_fkey"
            columns: ["commission_id"]
            isOneToOne: false
            referencedRelation: "deal_commissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commission_shares_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address: string | null
          annual_revenue_minor: number | null
          city: string | null
          commercial_register: string | null
          created_at: string
          created_by: string
          currency: string
          employees_count: number | null
          id: string
          industry: string | null
          logo_path: string | null
          name: string
          notes: string | null
          owner_id: string | null
          phone: string | null
          tax_number: string | null
          tenant_id: string
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          annual_revenue_minor?: number | null
          city?: string | null
          commercial_register?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          employees_count?: number | null
          id?: string
          industry?: string | null
          logo_path?: string | null
          name: string
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          tax_number?: string | null
          tenant_id?: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          annual_revenue_minor?: number | null
          city?: string | null
          commercial_register?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          employees_count?: number | null
          id?: string
          industry?: string | null
          logo_path?: string | null
          name?: string
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          tax_number?: string | null
          tenant_id?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "companies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          city: string | null
          company_id: string | null
          created_at: string
          created_by: string
          email: string | null
          id: string
          job_title: string | null
          name: string
          notes: string | null
          owner_id: string | null
          phone: string | null
          source: string | null
          tenant_id: string
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string
          email?: string | null
          id?: string
          job_title?: string | null
          name: string
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          source?: string | null
          tenant_id?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          city?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string
          email?: string | null
          id?: string
          job_title?: string | null
          name?: string
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          source?: string | null
          tenant_id?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_field_values: {
        Row: {
          created_at: string
          created_by: string
          entity: string
          field_id: string
          id: string
          record_id: string
          tenant_id: string
          updated_at: string
          value_date: string | null
          value_number: number | null
          value_text: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          entity: string
          field_id: string
          id?: string
          record_id: string
          tenant_id?: string
          updated_at?: string
          value_date?: string | null
          value_number?: number | null
          value_text?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          entity?: string
          field_id?: string
          id?: string
          record_id?: string
          tenant_id?: string
          updated_at?: string
          value_date?: string | null
          value_number?: number | null
          value_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "custom_field_values_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "custom_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_field_values_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_fields: {
        Row: {
          created_at: string
          created_by: string
          entity: string
          field_type: string
          id: string
          is_required: boolean
          label: string
          options: string[]
          position: number
          show_in_list: boolean
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          entity: string
          field_type: string
          id?: string
          is_required?: boolean
          label: string
          options?: string[]
          position?: number
          show_in_list?: boolean
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          entity?: string
          field_type?: string
          id?: string
          is_required?: boolean
          label?: string
          options?: string[]
          position?: number
          show_in_list?: boolean
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_fields_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_commissions: {
        Row: {
          base_minor: number
          created_at: string
          created_by: string
          deal_id: string
          due_date: string | null
          expected_minor: number
          id: string
          notes: string | null
          paid_date: string | null
          project_id: string | null
          rate_bp: number | null
          reference: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_minor?: number
          created_at?: string
          created_by?: string
          deal_id: string
          due_date?: string | null
          expected_minor?: number
          id?: string
          notes?: string | null
          paid_date?: string | null
          project_id?: string | null
          rate_bp?: number | null
          reference?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          base_minor?: number
          created_at?: string
          created_by?: string
          deal_id?: string
          due_date?: string | null
          expected_minor?: number
          id?: string
          notes?: string | null
          paid_date?: string | null
          project_id?: string | null
          rate_bp?: number | null
          reference?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_commissions_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: true
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_commissions_project_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_commissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      deals: {
        Row: {
          broker_commission_minor: number | null
          broker_commission_paid: boolean
          broker_commission_paid_at: string | null
          broker_commission_percent: number | null
          broker_commission_type: string | null
          broker_id: string | null
          amount_minor: number
          company_id: string | null
          contact_id: string | null
          created_at: string
          created_by: string
          currency: string
          expected_close_date: string | null
          unit_id: string | null
          id: string
          lead_id: string | null
          lost_reason: string | null
          notes: string | null
          owner_id: string | null
          priority: string
          stage_id: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          broker_commission_minor?: number | null
          broker_commission_paid?: boolean
          broker_commission_paid_at?: string | null
          broker_commission_percent?: number | null
          broker_commission_type?: string | null
          broker_id?: string | null
          amount_minor?: number
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          expected_close_date?: string | null
          unit_id?: string | null
          id?: string
          lead_id?: string | null
          lost_reason?: string | null
          notes?: string | null
          owner_id?: string | null
          priority?: string
          stage_id: string
          tenant_id?: string
          title: string
          updated_at?: string
        }
        Update: {
          broker_commission_minor?: number | null
          broker_commission_paid?: boolean
          broker_commission_paid_at?: string | null
          broker_commission_percent?: number | null
          broker_commission_type?: string | null
          broker_id?: string | null
          amount_minor?: number
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          expected_close_date?: string | null
          unit_id?: string | null
          id?: string
          lead_id?: string | null
          lost_reason?: string | null
          notes?: string | null
          owner_id?: string | null
          priority?: string
          stage_id?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      dormant_lead_settings: {
        Row: {
          days: number
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          days?: number
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          days?: number
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dormant_lead_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      email_accounts: {
        Row: {
          address: string
          connected_at: string
          created_at: string
          id: string
          last_used_at: string | null
          provider: string
          scopes: string[]
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address: string
          connected_at?: string
          created_at?: string
          id?: string
          last_used_at?: string | null
          provider?: string
          scopes?: string[]
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          address?: string
          connected_at?: string
          created_at?: string
          id?: string
          last_used_at?: string | null
          provider?: string
          scopes?: string[]
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_accounts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      email_credentials: {
        Row: {
          access_expires_at: string | null
          access_token: string | null
          account_id: string
          created_at: string
          refresh_token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_expires_at?: string | null
          access_token?: string | null
          account_id: string
          created_at?: string
          refresh_token: string
          updated_at?: string
        }
        Update: {
          access_expires_at?: string | null
          access_token?: string | null
          account_id?: string
          created_at?: string
          refresh_token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_credentials_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "email_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      installments: {
        Row: {
          amount_minor: number
          created_at: string
          due_date: string
          id: string
          invoice_id: string | null
          kind: string
          plan_id: string
          seq: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          created_at?: string
          due_date: string
          id?: string
          invoice_id?: string | null
          kind: string
          plan_id: string
          seq: number
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          amount_minor?: number
          created_at?: string
          due_date?: string
          id?: string
          invoice_id?: string | null
          kind?: string
          plan_id?: string
          seq?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "installments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "payment_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_lines: {
        Row: {
          created_at: string
          created_by: string
          description: string
          id: string
          invoice_id: string
          item_code: string | null
          line_total_minor: number
          position: number
          quantity_milli: number
          stock_item_id: string | null
          tenant_id: string
          unit_price_minor: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          description: string
          id?: string
          invoice_id: string
          item_code?: string | null
          line_total_minor?: number
          position?: number
          quantity_milli?: number
          stock_item_id?: string | null
          tenant_id?: string
          unit_price_minor?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          invoice_id?: string
          item_code?: string | null
          line_total_minor?: number
          position?: number
          quantity_milli?: number
          stock_item_id?: string | null
          tenant_id?: string
          unit_price_minor?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_stock_item_same_tenant"
            columns: ["stock_item_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id", "tenant_id"]
          },
        ]
      }
      invoice_payments: {
        Row: {
          amount_minor: number
          created_at: string
          id: string
          invoice_id: string
          method: string
          note: string | null
          paid_on: string
          recorded_by: string
          reference: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          created_at?: string
          id?: string
          invoice_id: string
          method?: string
          note?: string | null
          paid_on?: string
          recorded_by?: string
          reference?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          amount_minor?: number
          created_at?: string
          id?: string
          invoice_id?: string
          method?: string
          note?: string | null
          paid_on?: string
          recorded_by?: string
          reference?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          buyer_address: string | null
          buyer_name: string
          buyer_tax_number: string | null
          company_id: string | null
          contact_id: string | null
          created_at: string
          created_by: string
          currency: string
          deal_id: string | null
          discount_minor: number
          due_date: string | null
          eta_status: string
          eta_submitted_at: string | null
          eta_uuid: string | null
          id: string
          issue_date: string
          notes: string | null
          number: string
          owner_id: string | null
          paid_at: string | null
          seller_address: string | null
          seller_name: string
          seller_tax_number: string | null
          serial_no: number
          serial_year: number
          status: string
          subtotal_minor: number
          tenant_id: string
          total_minor: number
          updated_at: string
          vat_minor: number
          vat_rate_bp: number
          quotation_id: string | null
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          buyer_address?: string | null
          buyer_name?: string
          buyer_tax_number?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          deal_id?: string | null
          discount_minor?: number
          due_date?: string | null
          eta_status?: string
          eta_submitted_at?: string | null
          eta_uuid?: string | null
          id?: string
          issue_date?: string
          notes?: string | null
          number?: string
          owner_id?: string | null
          paid_at?: string | null
          seller_address?: string | null
          seller_name?: string
          seller_tax_number?: string | null
          serial_no?: number
          serial_year?: number
          status?: string
          subtotal_minor?: number
          tenant_id?: string
          total_minor?: number
          updated_at?: string
          vat_minor?: number
          vat_rate_bp?: number
          quotation_id?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          buyer_address?: string | null
          buyer_name?: string
          buyer_tax_number?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          deal_id?: string | null
          discount_minor?: number
          due_date?: string | null
          eta_status?: string
          eta_submitted_at?: string | null
          eta_uuid?: string | null
          id?: string
          issue_date?: string
          notes?: string | null
          number?: string
          owner_id?: string | null
          paid_at?: string | null
          seller_address?: string | null
          seller_name?: string
          seller_tax_number?: string | null
          serial_no?: number
          serial_year?: number
          status?: string
          subtotal_minor?: number
          tenant_id?: string
          total_minor?: number
          updated_at?: string
          vat_minor?: number
          vat_rate_bp?: number
          quotation_id?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          amount_minor: number | null
          city: string | null
          company_name: string | null
          converted_contact_id: string | null
          created_at: string
          created_by: string
          currency: string
          email: string | null
          id: string
          job_title: string | null
          lost_reason: string | null
          name: string
          next_follow_up_at: string | null
          notes: string | null
          owner_id: string | null
          phone: string | null
          priority: string
          source: string | null
          status: string
          tenant_id: string
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          amount_minor?: number | null
          city?: string | null
          company_name?: string | null
          converted_contact_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          email?: string | null
          id?: string
          job_title?: string | null
          lost_reason?: string | null
          name: string
          next_follow_up_at?: string | null
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          priority?: string
          source?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          amount_minor?: number | null
          city?: string | null
          company_name?: string | null
          converted_contact_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          email?: string | null
          id?: string
          job_title?: string | null
          lost_reason?: string | null
          name?: string
          next_follow_up_at?: string | null
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          priority?: string
          source?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_converted_contact_id_fkey"
            columns: ["converted_contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_distribution: {
        Row: {
          assigned_count: number
          created_at: string
          enabled: boolean
          last_assigned_user_id: string | null
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_count?: number
          created_at?: string
          enabled?: boolean
          last_assigned_user_id?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          assigned_count?: number
          created_at?: string
          enabled?: boolean
          last_assigned_user_id?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_distribution_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      match_criteria: {
        Row: {
          budget_from_minor: number | null
          budget_to_minor: number | null
          contact_id: string | null
          created_at: string
          created_by: string
          deal_id: string | null
          district: string | null
          id: string
          lead_id: string | null
          note: string | null
          project_id: string | null
          rooms: number | null
          tenant_id: string
          unit_type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          budget_from_minor?: number | null
          budget_to_minor?: number | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          deal_id?: string | null
          district?: string | null
          id?: string
          lead_id?: string | null
          note?: string | null
          project_id?: string | null
          rooms?: number | null
          tenant_id?: string
          unit_type?: string | null
          updated_at?: string
        }
        Update: {
          budget_from_minor?: number | null
          budget_to_minor?: number | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          deal_id?: string | null
          district?: string | null
          id?: string
          lead_id?: string | null
          note?: string | null
          project_id?: string | null
          rooms?: number | null
          tenant_id?: string
          unit_type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_criteria_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          invited_by: string | null
          role: Database["public"]["Enums"]["member_role"]
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["member_role"]
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["member_role"]
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_plans: {
        Row: {
          created_at: string
          created_by: string
          deal_id: string
          down_payment_minor: number
          frequency: string
          id: string
          installments_count: number
          notes: string | null
          start_date: string
          tenant_id: string
          total_minor: number
          updated_at: string
          vat_rate_bp: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          deal_id: string
          down_payment_minor?: number
          frequency?: string
          id?: string
          installments_count: number
          notes?: string | null
          start_date: string
          tenant_id?: string
          total_minor: number
          updated_at?: string
          vat_rate_bp?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          deal_id?: string
          down_payment_minor?: number
          frequency?: string
          id?: string
          installments_count?: number
          notes?: string | null
          start_date?: string
          tenant_id?: string
          total_minor?: number
          updated_at?: string
          vat_rate_bp?: number
        }
        Relationships: [
          {
            foreignKeyName: "payment_plans_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: true
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          color: string
          created_at: string
          created_by: string
          id: string
          is_lost: boolean
          is_won: boolean
          name: string
          position: number
          probability: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          created_by?: string
          id?: string
          is_lost?: boolean
          is_won?: boolean
          name: string
          position?: number
          probability?: number
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          created_by?: string
          id?: string
          is_lost?: boolean
          is_won?: boolean
          name?: string
          position?: number
          probability?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_stages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          code: string
          created_at: string
          is_active: boolean
          max_leads: number | null
          max_users: number | null
          modules: string[]
          price_month_minor: number
          price_year_minor: number
          sort_order: number
          trial_days: number
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          is_active?: boolean
          max_leads?: number | null
          max_users?: number | null
          modules?: string[]
          price_month_minor: number
          price_year_minor: number
          sort_order?: number
          trial_days?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          is_active?: boolean
          max_leads?: number | null
          max_users?: number | null
          modules?: string[]
          price_month_minor?: number
          price_year_minor?: number
          sort_order?: number
          trial_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      platform_admins: {
        Row: {
          created_at: string
          note: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          note?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      portal_connections: {
        Row: {
          account_ref: string | null
          connected_at: string | null
          connected_by: string | null
          created_at: string
          id: string
          last_error: string | null
          last_synced_at: string | null
          portal: string
          state: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_ref?: string | null
          connected_at?: string | null
          connected_by?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          state?: string
          updated_at?: string
          portal: string
          tenant_id?: string
        }
        Update: {
          account_ref?: string | null
          connected_at?: string | null
          connected_by?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          portal?: string
          state?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_credentials: {
        Row: {
          api_key: string
          api_secret: string | null
          connection_id: string
          created_at: string
          portal: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          api_secret?: string | null
          created_at?: string
          updated_at?: string
          connection_id: string
          tenant_id: string
          portal: string
          api_key: string
        }
        Update: {
          api_key?: string
          api_secret?: string | null
          connection_id?: string
          created_at?: string
          portal?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_credentials_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "portal_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_credentials_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      project_materials: {
        Row: {
          created_at: string
          created_by: string
          id: string
          kind: string
          position: number
          project_id: string
          tenant_id: string
          title: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          position?: number
          project_id: string
          tenant_id?: string
          title: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          position?: number
          project_id?: string
          tenant_id?: string
          title?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_materials_project_id_tenant_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_materials_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      project_payment_plans: {
        Row: {
          created_at: string
          created_by: string
          down_payment_bp: number
          id: string
          installments_per_year: number
          name: string
          notes: string | null
          position: number
          project_id: string
          tenant_id: string
          updated_at: string
          years: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          down_payment_bp?: number
          id?: string
          installments_per_year?: number
          name: string
          notes?: string | null
          position?: number
          project_id: string
          tenant_id?: string
          updated_at?: string
          years?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          down_payment_bp?: number
          id?: string
          installments_per_year?: number
          name?: string
          notes?: string | null
          position?: number
          project_id?: string
          tenant_id?: string
          updated_at?: string
          years?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_payment_plans_project_id_tenant_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_payment_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      project_unit_types: {
        Row: {
          area_from_sqm: number | null
          area_to_sqm: number | null
          bedrooms: number | null
          created_at: string
          created_by: string
          id: string
          name: string
          notes: string | null
          position: number
          price_from_minor: number
          price_per_sqm_minor: number | null
          project_id: string
          tenant_id: string
          unit_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_from_sqm?: number | null
          area_to_sqm?: number | null
          bedrooms?: number | null
          created_at?: string
          created_by?: string
          id?: string
          name: string
          notes?: string | null
          position?: number
          price_from_minor?: number
          price_per_sqm_minor?: number | null
          project_id: string
          tenant_id?: string
          unit_type?: string
          updated_at?: string
        }
        Update: {
          area_from_sqm?: number | null
          area_to_sqm?: number | null
          bedrooms?: number | null
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          notes?: string | null
          position?: number
          price_from_minor?: number
          price_per_sqm_minor?: number | null
          project_id?: string
          tenant_id?: string
          unit_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_unit_types_project_id_tenant_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_unit_types_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          cover_path: string | null
          broker_notes: string | null
          commission_rate_bp: number
          created_at: string
          created_by: string
          description: string | null
          developer: string | null
          developer_company_id: string | null
          id: string
          location: string | null
          name: string
          start_date: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_path?: string | null
          broker_notes?: string | null
          commission_rate_bp?: number
          created_at?: string
          created_by?: string
          description?: string | null
          developer?: string | null
          developer_company_id?: string | null
          id?: string
          location?: string | null
          name: string
          start_date?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          cover_path?: string | null
          broker_notes?: string | null
          commission_rate_bp?: number
          created_at?: string
          created_by?: string
          description?: string | null
          developer?: string | null
          developer_company_id?: string | null
          id?: string
          location?: string | null
          name?: string
          start_date?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_developer_company_id_fkey"
            columns: ["developer_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      quotation_lines: {
        Row: {
          created_at: string
          created_by: string
          description: string
          id: string
          item_code: string | null
          line_total_minor: number
          position: number
          quantity_milli: number
          quotation_id: string
          tenant_id: string
          unit_price_minor: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          description: string
          id?: string
          item_code?: string | null
          line_total_minor?: number
          position?: number
          quantity_milli?: number
          quotation_id: string
          tenant_id?: string
          unit_price_minor?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          item_code?: string | null
          line_total_minor?: number
          position?: number
          quantity_milli?: number
          quotation_id?: string
          tenant_id?: string
          unit_price_minor?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quotation_lines_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotation_lines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      quotations: {
        Row: {
          accepted_at: string | null
          buyer_address: string | null
          buyer_name: string
          buyer_tax_number: string | null
          company_id: string | null
          contact_id: string | null
          created_at: string
          created_by: string
          currency: string
          deal_id: string | null
          discount_minor: number
          id: string
          invoice_id: string | null
          issue_date: string
          notes: string | null
          number: string
          owner_id: string | null
          rejected_at: string | null
          seller_address: string | null
          seller_name: string
          seller_tax_number: string | null
          serial_no: number
          serial_year: number
          status: string
          subtotal_minor: number
          tenant_id: string
          total_minor: number
          updated_at: string
          valid_until: string | null
          vat_minor: number
          vat_rate_bp: number
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          buyer_address?: string | null
          buyer_name?: string
          buyer_tax_number?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          deal_id?: string | null
          discount_minor?: number
          id?: string
          invoice_id?: string | null
          issue_date?: string
          notes?: string | null
          number?: string
          owner_id?: string | null
          rejected_at?: string | null
          seller_address?: string | null
          seller_name?: string
          seller_tax_number?: string | null
          serial_no?: number
          serial_year?: number
          status?: string
          subtotal_minor?: number
          tenant_id?: string
          total_minor?: number
          updated_at?: string
          valid_until?: string | null
          vat_minor?: number
          vat_rate_bp?: number
        }
        Update: {
          accepted_at?: string | null
          buyer_address?: string | null
          buyer_name?: string
          buyer_tax_number?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          deal_id?: string | null
          discount_minor?: number
          id?: string
          invoice_id?: string | null
          issue_date?: string
          notes?: string | null
          number?: string
          owner_id?: string | null
          rejected_at?: string | null
          seller_address?: string | null
          seller_name?: string
          seller_tax_number?: string | null
          serial_no?: number
          serial_year?: number
          status?: string
          subtotal_minor?: number
          tenant_id?: string
          total_minor?: number
          updated_at?: string
          valid_until?: string | null
          vat_minor?: number
          vat_rate_bp?: number
        }
        Relationships: [
          {
            foreignKeyName: "quotations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_report_mail: {
        Row: {
          id: boolean
          provider: string
          sender_email: string
          ciphertext: string | null
          connected_at: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          id?: boolean
          provider: string
          sender_email: string
          ciphertext?: string | null
          connected_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          provider?: string
          sender_email?: string
          ciphertext?: string | null
          connected_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      report_settings: {
        Row: {
          tenant_id: string
          enabled: boolean
          recipients: string[]
          weekday: number
          send_hour: number
          send_minute: number
          last_sent_at: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          tenant_id: string
          enabled?: boolean
          recipients?: string[]
          weekday?: number
          send_hour?: number
          send_minute?: number
          last_sent_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          sender_email?: string | null
          recipients?: string[]
          weekday?: number
          send_hour?: number
          send_minute?: number
          last_sent_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      sales_targets: {
        Row: {
          created_at: string
          created_by: string
          currency: string
          id: string
          note: string | null
          period_start: string
          target_minor: number
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          currency?: string
          id?: string
          note?: string | null
          period_start: string
          target_minor: number
          tenant_id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          currency?: string
          id?: string
          note?: string | null
          period_start?: string
          target_minor?: number
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_targets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_requests: {
        Row: {
          billing_interval: string
          created_at: string
          id: string
          note: string | null
          plan_code: string
          requested_at: string
          requested_by: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          billing_interval?: string
          created_at?: string
          id?: string
          note?: string | null
          plan_code: string
          requested_at?: string
          requested_by: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          billing_interval?: string
          created_at?: string
          id?: string
          note?: string | null
          plan_code?: string
          requested_at?: string
          requested_by?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          activated_at: string | null
          activated_by: string | null
          amount_minor: number | null
          billing_interval: string
          cancel_at_period_end: boolean
          canceled_at: string | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          notes: string | null
          payment_method: string | null
          payment_reference: string | null
          plan_code: string
          status: string
          tenant_id: string
          trial_ends_at: string | null
          updated_at: string
        }
        Insert: {
          activated_at?: string | null
          activated_by?: string | null
          amount_minor?: number | null
          billing_interval?: string
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          notes?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          plan_code: string
          status?: string
          tenant_id: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          activated_by?: string | null
          amount_minor?: number | null
          billing_interval?: string
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          notes?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          plan_code?: string
          status?: string
          tenant_id?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tenants: {
        Row: {
          address: string | null
          business_type: string
          city: string | null
          commercial_register: string | null
          created_at: string
          enabled_modules: string[]
          id: string
          industry: string | null
          logo_path: string | null
          name: string
          phone: string | null
          slug: string
          status: string
          tax_number: string | null
          updated_at: string
          vat_rate_bp: number
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          business_type?: string
          city?: string | null
          commercial_register?: string | null
          created_at?: string
          enabled_modules?: string[]
          id?: string
          industry?: string | null
          logo_path?: string | null
          name: string
          phone?: string | null
          slug: string
          status?: string
          tax_number?: string | null
          updated_at?: string
          vat_rate_bp?: number
        }
        Update: {
          address?: string | null
          business_type?: string
          city?: string | null
          commercial_register?: string | null
          created_at?: string
          enabled_modules?: string[]
          id?: string
          industry?: string | null
          logo_path?: string | null
          name?: string
          phone?: string | null
          slug?: string
          status?: string
          tax_number?: string | null
          updated_at?: string
          vat_rate_bp?: number
        }
        Relationships: []
      }
      unit_listings: {
        Row: {
          created_at: string
          created_by: string
          external_id: string | null
          id: string
          last_error: string | null
          last_synced_at: string | null
          listing_url: string | null
          portal: string
          published_photos: number | null
          published_price_minor: number | null
          published_title: string | null
          state: string
          tenant_id: string
          unit_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          external_id?: string | null
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          listing_url?: string | null
          published_photos?: number | null
          published_price_minor?: number | null
          published_title?: string | null
          state?: string
          updated_at?: string
          portal: string
          tenant_id?: string
          unit_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          external_id?: string | null
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          listing_url?: string | null
          portal?: string
          published_photos?: number | null
          published_price_minor?: number | null
          published_title?: string | null
          state?: string
          tenant_id?: string
          unit_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "unit_listings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_listings_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_photos: {
        Row: {
          created_at: string
          created_by: string
          id: string
          path: string
          position: number
          tenant_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          path: string
          position?: number
          tenant_id?: string
          unit_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          path?: string
          position?: number
          tenant_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "unit_photos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_photos_unit_same_tenant"
            columns: ["unit_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id", "tenant_id"]
          },
        ]
      }
      units: {
        Row: {
          area_sqm: number | null
          bathrooms: number | null
          bedrooms: number | null
          building: string | null
          code: string
          created_at: string
          created_by: string
          currency: string
          deal_id: string | null
          floor: string | null
          id: string
          notes: string | null
          price_minor: number
          project_id: string
          status: string
          status_changed_at: string
          tenant_id: string
          unit_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area_sqm?: number | null
          bathrooms?: number | null
          bedrooms?: number | null
          building?: string | null
          code: string
          created_at?: string
          created_by?: string
          currency?: string
          deal_id?: string | null
          floor?: string | null
          id?: string
          notes?: string | null
          price_minor?: number
          project_id: string
          status?: string
          status_changed_at?: string
          tenant_id?: string
          unit_type?: string
          updated_at?: string
        }
        Update: {
          area_sqm?: number | null
          bathrooms?: number | null
          bedrooms?: number | null
          building?: string | null
          code?: string
          created_at?: string
          created_by?: string
          currency?: string
          deal_id?: string | null
          floor?: string | null
          id?: string
          notes?: string | null
          price_minor?: number
          project_id?: string
          status?: string
          status_changed_at?: string
          tenant_id?: string
          unit_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "units_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "units_project_same_tenant"
            columns: ["project_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "units_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      brokers: {
        Row: {
          commission_amount_minor: number | null
          commission_percent: number | null
          commission_type: string
          company_name: string | null
          created_at: string
          created_by: string
          email: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          phone: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commission_amount_minor?: number | null
          commission_percent?: number | null
          commission_type?: string
          company_name?: string | null
          created_at?: string
          created_by?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          commission_amount_minor?: number | null
          commission_percent?: number | null
          commission_type?: string
          company_name?: string | null
          created_at?: string
          created_by?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      unit_holds: {
        Row: {
          contact_id: string | null
          created_at: string
          created_by: string
          customer_name: string | null
          customer_phone: string | null
          deal_id: string | null
          expires_at: string
          id: string
          lead_id: string | null
          note: string | null
          release_reason: string | null
          released_at: string | null
          status: string
          tenant_id: string
          unit_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          created_at?: string
          created_by?: string
          customer_name?: string | null
          customer_phone?: string | null
          deal_id?: string | null
          expires_at?: string
          id?: string
          lead_id?: string | null
          note?: string | null
          release_reason?: string | null
          released_at?: string | null
          status?: string
          tenant_id?: string
          unit_id?: string
          updated_at?: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          created_by?: string
          customer_name?: string | null
          customer_phone?: string | null
          deal_id?: string | null
          expires_at?: string
          id?: string
          lead_id?: string | null
          note?: string | null
          release_reason?: string | null
          released_at?: string | null
          status?: string
          tenant_id?: string
          unit_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      unit_visits: {
        Row: {
          activity_id: string | null
          assigned_to: string | null
          completed_at: string | null
          contact_id: string | null
          created_at: string
          created_by: string
          duration_minutes: number
          id: string
          lead_id: string
          notes: string | null
          outcome: string | null
          scheduled_at: string
          status: string
          tenant_id: string
          title: string | null
          unit_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_id?: string | null
          assigned_to?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          duration_minutes?: number
          id?: string
          lead_id?: string
          notes?: string | null
          outcome?: string | null
          scheduled_at?: string
          status?: string
          tenant_id?: string
          title?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Update: {
          activity_id?: string | null
          assigned_to?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          duration_minutes?: number
          id?: string
          lead_id?: string
          notes?: string | null
          outcome?: string | null
          scheduled_at?: string
          status?: string
          tenant_id?: string
          title?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      purchase_order_lines: {
        Row: {
          created_at: string
          created_by: string
          description: string
          id: string
          line_total_minor: number
          position: number
          purchase_order_id: string
          quantity_milli: number
          stock_item_id: string
          tenant_id: string
          unit_cost_minor: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          line_total_minor?: number
          position?: number
          purchase_order_id: string
          quantity_milli: number
          stock_item_id: string
          tenant_id?: string
          unit_cost_minor: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          line_total_minor?: number
          position?: number
          purchase_order_id?: string
          quantity_milli?: number
          stock_item_id?: string
          tenant_id?: string
          unit_cost_minor?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_lines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_lines_purchase_order_id_tenant_id_fkey"
            columns: ["purchase_order_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "purchase_order_lines_stock_item_id_tenant_id_fkey"
            columns: ["stock_item_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id", "tenant_id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string
          created_by: string
          expected_date: string | null
          id: string
          notes: string | null
          number: string
          order_date: string
          received_at: string | null
          received_by: string | null
          serial_no: number
          serial_year: number
          status: string
          status_changed_at: string
          subtotal_minor: number
          supplier_company_id: string | null
          supplier_name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          expected_date?: string | null
          id?: string
          notes?: string | null
          number?: string
          order_date?: string
          received_at?: string | null
          received_by?: string | null
          serial_no?: number
          serial_year?: number
          status?: string
          status_changed_at?: string
          subtotal_minor?: number
          supplier_company_id?: string | null
          supplier_name?: string
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expected_date?: string | null
          id?: string
          notes?: string | null
          number?: string
          order_date?: string
          received_at?: string | null
          received_by?: string | null
          serial_no?: number
          serial_year?: number
          status?: string
          status_changed_at?: string
          subtotal_minor?: number
          supplier_company_id?: string | null
          supplier_name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_company_id_fkey"
            columns: ["supplier_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_items: {
        Row: {
          category: string | null
          code: string
          cost_price_minor: number
          created_at: string
          created_by: string
          id: string
          is_active: boolean
          name: string
          notes: string | null
          reorder_level_milli: number
          sale_price_minor: number
          tenant_id: string
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          code: string
          cost_price_minor?: number
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          reorder_level_milli?: number
          sale_price_minor?: number
          tenant_id?: string
          unit: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          code?: string
          cost_price_minor?: number
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          reorder_level_milli?: number
          sale_price_minor?: number
          tenant_id?: string
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          created_at: string
          created_by: string
          id: string
          invoice_id: string | null
          invoice_line_id: string | null
          kind: string
          movement_key: string | null
          occurred_at: string
          purchase_order_id: string | null
          purchase_order_line_id: string | null
          quantity_milli: number
          reason: string | null
          stock_item_id: string
          tenant_id: string
          unit_cost_minor: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          invoice_id?: string | null
          invoice_line_id?: string | null
          kind: string
          movement_key?: string | null
          occurred_at?: string
          purchase_order_id?: string | null
          purchase_order_line_id?: string | null
          quantity_milli: number
          reason?: string | null
          stock_item_id: string
          tenant_id?: string
          unit_cost_minor?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          invoice_id?: string | null
          invoice_line_id?: string | null
          kind?: string
          movement_key?: string | null
          occurred_at?: string
          purchase_order_id?: string | null
          purchase_order_line_id?: string | null
          quantity_milli?: number
          reason?: string | null
          stock_item_id?: string
          tenant_id?: string
          unit_cost_minor?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_stock_item_id_tenant_id_fkey"
            columns: ["stock_item_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "stock_movements_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          actor_role: string | null
          after_values: Json | null
          before_values: Json | null
          changed_fields: string[]
          id: number
          occurred_at: string
          record_id: string
          table_name: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          actor_role?: string | null
          after_values?: Json | null
          before_values?: Json | null
          changed_fields?: string[]
          id?: never
          occurred_at?: string
          record_id: string
          table_name: string
          tenant_id: string
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          actor_role?: string | null
          after_values?: Json | null
          before_values?: Json | null
          changed_fields?: string[]
          id?: never
          occurred_at?: string
          record_id?: string
          table_name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      stock_items_with_stock: {
        Row: {
          category: string | null
          code: string
          cost_price_minor: number
          created_at: string
          id: string
          is_active: boolean
          is_low_stock: boolean
          name: string
          notes: string | null
          on_hand_milli: number
          reorder_level_milli: number
          sale_price_minor: number
          tenant_id: string
          unit: string
          updated_at: string
        }
        Relationships: []
      }
    }
    Functions: {
      rep_call_performance: {
        Args: { p_from: string; p_to: string }
        Returns: {
          rep_id: string
          rep_name: string
          calls_total: number
          calls_analysed: number
          avg_duration_seconds: number | null
          avg_talk_ratio: number | null
          avg_questions: number | null
          objections_total: number
          objections_answered: number
          avg_intent_score: number | null
          leads_called: number
          leads_won: number
        }[]
      }
      receive_purchase_order: {
        Args: { p_purchase_order_id: string }
        Returns: Database["public"]["Tables"]["purchase_orders"]["Row"]
      }
      void_invoice: {
        Args: { p_invoice_id: string; p_reason: string }
        Returns: {
          buyer_address: string | null
          buyer_name: string
          buyer_tax_number: string | null
          company_id: string | null
          contact_id: string | null
          created_at: string
          created_by: string
          currency: string
          deal_id: string | null
          discount_minor: number
          due_date: string | null
          eta_status: string
          eta_submitted_at: string | null
          eta_uuid: string | null
          id: string
          issue_date: string
          notes: string | null
          number: string
          owner_id: string | null
          paid_at: string | null
          quotation_id: string | null
          seller_address: string | null
          seller_name: string
          seller_tax_number: string | null
          serial_no: number
          serial_year: number
          status: string
          subtotal_minor: number
          tenant_id: string
          total_minor: number
          updated_at: string
          vat_minor: number
          vat_rate_bp: number
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
      }
      assign_lead_owner: { Args: { p_lead_id: string }; Returns: string }
      issue_installment_invoices: {
        Args: {
          p_down_line_template: string
          p_horizon_days: number
          p_line_template: string
          p_plan_id: string
        }
        Returns: number
      }
      list_distribution_members: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          role: Database["public"]["Enums"]["member_role"]
          rotation_position: number
          user_id: string
        }[]
      }
      replace_payment_plan: {
        Args: {
          p_down_line_template: string
          p_down_payment_minor: number
          p_frequency: string
          p_installments: number
          p_line_template: string
          p_notes: string
          p_plan_id: string
          p_start_date: string
          p_total_minor: number
          p_vat_rate_bp: number
        }
        Returns: string
      }
      set_custom_field_values: {
        Args: { p_entity: string; p_record_id: string; p_values: Json }
        Returns: number
      }
      set_custom_field_values_bulk: {
        Args: { p_entity: string; p_items: Json }
        Returns: number
      }
      convert_lead_to_contact: {
        Args: {
          p_create_company?: boolean
          p_create_deal?: boolean
          p_deal_amount_minor?: number
          p_deal_title?: string
          p_lead_id: string
        }
        Returns: string
      }
      connect_portal: {
        Args: {
          p_account_ref?: string
          p_api_key: string
          p_api_secret?: string
          p_portal: string
        }
        Returns: {
          account_ref: string | null
          connected_at: string | null
          connected_by: string | null
          created_at: string
          id: string
          last_error: string | null
          last_synced_at: string | null
          portal: string
          state: string
          tenant_id: string
          updated_at: string
        }
      }
      disconnect_portal: {
        Args: { p_portal: string }
        Returns: {
          account_ref: string | null
          connected_at: string | null
          connected_by: string | null
          created_at: string
          id: string
          last_error: string | null
          last_synced_at: string | null
          portal: string
          state: string
          tenant_id: string
          updated_at: string
        }
      }
      convert_quotation_to_invoice: {
        Args: { p_quotation_id: string }
        Returns: string
      }
      create_payment_plan: {
        Args: {
          p_deal_id: string
          p_down_line_template: string
          p_down_payment_minor: number
          p_frequency: string
          p_installments: number
          p_line_template: string
          p_notes: string
          p_start_date: string
          p_total_minor: number
          p_vat_rate_bp: number
        }
        Returns: string
      }
      create_tenant: {
        Args: { p_name: string; p_business_type?: string; p_plan_code?: string }
        Returns: string
      }
      module_catalog: { Args: Record<PropertyKey, never>; Returns: string[] }
      modules_for_business_type: {
        Args: { p_business_type: string }
        Returns: string[]
      }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      delete_payment_plan: {
        Args: { p_plan_id: string }
        Returns: undefined
      }
      ensure_default_pipeline_stages: {
        Args: Record<PropertyKey, never>
        Returns: {
          color: string
          created_at: string
          created_by: string
          id: string
          is_lost: boolean
          is_won: boolean
          name: string
          position: number
          probability: number
          tenant_id: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "pipeline_stages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      invite_member: {
        Args: {
          p_email: string
          p_role: Database["public"]["Enums"]["member_role"]
        }
        Returns: string
      }
      list_team_members: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          display_name: string | null
          email: string
          id: string
          role: Database["public"]["Enums"]["member_role"]
          status: string
          tenant_id: string
          user_id: string
        }[]
      }
      set_member_display_name: {
        Args: { p_membership_id: string; p_display_name: string }
        Returns: undefined
      }
      create_unit_hold: {
        Args: {
          p_unit_id: string
          p_hours: number
          p_lead_id?: string | null
          p_contact_id?: string | null
          p_customer_name?: string | null
          p_customer_phone?: string | null
          p_note?: string | null
        }
        Returns: Database["public"]["Tables"]["unit_holds"]["Row"]
      }
      release_unit_hold: {
        Args: { p_hold_id: string; p_reason?: string | null }
        Returns: Database["public"]["Tables"]["unit_holds"]["Row"]
      }
      expire_unit_holds: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      activity_log_actors: {
        Args: Record<PropertyKey, never>
        Returns: {
          actor_id: string
          actor_email: string
          events: number
        }[]
      }
      bootstrap_platform_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_platform_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      my_subscription: {
        Args: Record<PropertyKey, never>
        Returns: {
          billing_interval: string
          cancel_at_period_end: boolean
          current_period_end: string | null
          days_left: number | null
          effective_status: string
          max_leads: number | null
          max_users: number | null
          pending_billing_interval: string | null
          pending_note: string | null
          pending_plan_code: string | null
          pending_request_id: string | null
          pending_requested_at: string | null
          plan_code: string
          plan_modules: string[]
          price_month_minor: number
          price_year_minor: number
          status: string
          tenant_id: string
          trial_days: number
          trial_ends_at: string | null
          used_leads: number
          used_users: number
        }[]
      }
      platform_activate_subscription: {
        Args: {
          p_tenant: string
          p_plan_code: string
          p_billing_interval: string
          p_periods: number
          p_payment_method?: string | null
          p_payment_reference?: string | null
          p_note?: string | null
        }
        Returns: undefined
      }
      platform_extend_subscription: {
        Args: {
          p_tenant: string
          p_periods: number
          p_payment_method?: string | null
          p_payment_reference?: string | null
          p_note?: string | null
        }
        Returns: undefined
      }
      platform_list_tenants: {
        Args: Record<PropertyKey, never>
        Returns: {
          billing_interval: string
          business_type: string
          created_at: string
          current_period_end: string | null
          effective_status: string
          max_leads: number | null
          max_users: number | null
          name: string
          pending_billing_interval: string | null
          pending_note: string | null
          pending_plan_code: string | null
          pending_request_id: string | null
          pending_requested_at: string | null
          plan_code: string
          slug: string
          status: string
          tenant_id: string
          trial_ends_at: string | null
          used_leads: number
          used_users: number
        }[]
      }
      platform_reject_request: {
        Args: { p_request: string; p_note?: string | null }
        Returns: undefined
      }
      platform_resume_subscription: {
        Args: { p_tenant: string; p_note?: string | null }
        Returns: undefined
      }
      platform_save_plan: {
        Args: {
          p_code: string
          p_price_month_minor: number
          p_price_year_minor: number
          p_max_users: number | null
          p_max_leads: number | null
          p_is_active: boolean
        }
        Returns: undefined
      }
      platform_set_subscription_status: {
        Args: { p_tenant: string; p_status: string; p_note?: string | null }
        Returns: undefined
      }
      platform_tenant_activity: {
        Args: Record<PropertyKey, never>
        Returns: {
          events_30d: number
          last_activity_at: string | null
          tenant_id: string
        }[]
      }
      platform_tenant_billing: {
        Args: Record<PropertyKey, never>
        Returns: {
          activated_at: string | null
          amount_minor: number | null
          billing_interval: string
          cancel_at_period_end: boolean
          canceled_at: string | null
          current_period_end: string | null
          current_period_start: string | null
          notes: string | null
          payment_method: string | null
          payment_reference: string | null
          plan_code: string
          status: string
          tenant_id: string
          trial_ends_at: string | null
          updated_at: string
        }[]
      }
      public_plans: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          max_leads: number | null
          max_users: number | null
          module_count: number
          price_month_minor: number
          price_year_minor: number
          sort_order: number
          trial_days: number
        }[]
      }
      request_subscription_change: {
        Args: {
          p_plan_code: string
          p_billing_interval: string
          p_note?: string | null
        }
        Returns: string
      }

    }
    Enums: {
      member_role: "owner" | "admin" | "sales" | "support" | "viewer" | "marketing"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      member_role: ["owner", "admin", "sales", "support", "viewer", "marketing"],
    },
  },
} as const
