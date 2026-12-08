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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ad_campaigns: {
        Row: {
          advertiser_tenant_id: string | null
          body: string | null
          created_at: string
          cta_label: string
          cta_url: string
          daily_cap: number | null
          ends_at: string | null
          headline: string
          id: string
          image_path: string | null
          kind: string
          name: string
          placements: string[]
          starts_at: string | null
          status: string
          updated_at: string
          weight: number
        }
        Insert: {
          advertiser_tenant_id?: string | null
          body?: string | null
          created_at?: string
          cta_label: string
          cta_url: string
          daily_cap?: number | null
          ends_at?: string | null
          headline: string
          id?: string
          image_path?: string | null
          kind: string
          name: string
          placements: string[]
          starts_at?: string | null
          status?: string
          updated_at?: string
          weight?: number
        }
        Update: {
          advertiser_tenant_id?: string | null
          body?: string | null
          created_at?: string
          cta_label?: string
          cta_url?: string
          daily_cap?: number | null
          ends_at?: string | null
          headline?: string
          id?: string
          image_path?: string | null
          kind?: string
          name?: string
          placements?: string[]
          starts_at?: string | null
          status?: string
          updated_at?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "ad_campaigns_advertiser_tenant_id_fkey"
            columns: ["advertiser_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_impressions: {
        Row: {
          campaign_id: string
          clicked_at: string | null
          id: string
          placement: string
          shown_at: string
          surface: string
          viewer_tenant_id: string | null
          viewer_user_id: string
        }
        Insert: {
          campaign_id: string
          clicked_at?: string | null
          id?: string
          placement: string
          shown_at?: string
          surface?: string
          viewer_tenant_id?: string | null
          viewer_user_id: string
        }
        Update: {
          campaign_id?: string
          clicked_at?: string | null
          id?: string
          placement?: string
          shown_at?: string
          surface?: string
          viewer_tenant_id?: string | null
          viewer_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_impressions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "ad_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_impressions_viewer_tenant_id_fkey"
            columns: ["viewer_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_notice_acks: {
        Row: {
          acknowledged_at: string
          policy_version: string
          tenant_id: string | null
          user_id: string
        }
        Insert: {
          acknowledged_at?: string
          policy_version: string
          tenant_id?: string | null
          user_id: string
        }
        Update: {
          acknowledged_at?: string
          policy_version?: string
          tenant_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_notice_acks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_policy: {
        Row: {
          id: boolean
          notice_version: string
          updated_at: string
          viewer_daily_cap: number | null
        }
        Insert: {
          id?: boolean
          notice_version?: string
          updated_at?: string
          viewer_daily_cap?: number | null
        }
        Update: {
          id?: boolean
          notice_version?: string
          updated_at?: string
          viewer_daily_cap?: number | null
        }
        Relationships: []
      }
      address_book: {
        Row: {
          agent_target_version: string | null
          agent_token_hash: string | null
          agent_version: string | null
          alias: string | null
          approved_at: string | null
          approved_by: string | null
          client_id: string | null
          created_at: string
          created_by: string | null
          deactivated_at: string | null
          deactivated_by: string | null
          device_group: string | null
          enrolled_via_secret_id: string | null
          enrollment_status: Database["public"]["Enums"]["enrollment_status"]
          id: string
          ignorar_presenca: boolean
          is_active: boolean
          last_online: string | null
          observacoes: string | null
          os: string | null
          privado: boolean
          privado_em: string | null
          privado_por: string | null
          rustdesk_id: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          agent_target_version?: string | null
          agent_token_hash?: string | null
          agent_version?: string | null
          alias?: string | null
          approved_at?: string | null
          approved_by?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          deactivated_at?: string | null
          deactivated_by?: string | null
          device_group?: string | null
          enrolled_via_secret_id?: string | null
          enrollment_status?: Database["public"]["Enums"]["enrollment_status"]
          id?: string
          ignorar_presenca?: boolean
          is_active?: boolean
          last_online?: string | null
          observacoes?: string | null
          os?: string | null
          privado?: boolean
          privado_em?: string | null
          privado_por?: string | null
          rustdesk_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          agent_target_version?: string | null
          agent_token_hash?: string | null
          agent_version?: string | null
          alias?: string | null
          approved_at?: string | null
          approved_by?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          deactivated_at?: string | null
          deactivated_by?: string | null
          device_group?: string | null
          enrolled_via_secret_id?: string | null
          enrollment_status?: Database["public"]["Enums"]["enrollment_status"]
          id?: string
          ignorar_presenca?: boolean
          is_active?: boolean
          last_online?: string | null
          observacoes?: string | null
          os?: string | null
          privado?: boolean
          privado_em?: string | null
          privado_por?: string | null
          rustdesk_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "address_book_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "address_book_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "address_book_deactivated_by_fkey"
            columns: ["deactivated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "address_book_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_releases: {
        Row: {
          created_at: string
          notes: string | null
          platform: string
          sha256: string
          signature: string
          url: string
          version: string
        }
        Insert: {
          created_at?: string
          notes?: string | null
          platform?: string
          sha256: string
          signature: string
          url: string
          version: string
        }
        Update: {
          created_at?: string
          notes?: string | null
          platform?: string
          sha256?: string
          signature?: string
          url?: string
          version?: string
        }
        Relationships: []
      }
      agent_update_policy: {
        Row: {
          id: boolean
          target_version: string | null
          updated_at: string
        }
        Insert: {
          id?: boolean
          target_version?: string | null
          updated_at?: string
        }
        Update: {
          id?: boolean
          target_version?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_update_policy_target_version_fkey"
            columns: ["target_version"]
            isOneToOne: false
            referencedRelation: "agent_releases"
            referencedColumns: ["version"]
          },
        ]
      }
      asaas_events: {
        Row: {
          environment: string
          event_id: string
          event_type: string
          external_reference: string | null
          id: string
          payload: Json
          payment_id: string | null
          processed: boolean
          processed_at: string | null
          processing_result: string | null
          received_at: string
          subscription_id: string | null
        }
        Insert: {
          environment?: string
          event_id: string
          event_type: string
          external_reference?: string | null
          id?: string
          payload: Json
          payment_id?: string | null
          processed?: boolean
          processed_at?: string | null
          processing_result?: string | null
          received_at?: string
          subscription_id?: string | null
        }
        Update: {
          environment?: string
          event_id?: string
          event_type?: string
          external_reference?: string | null
          id?: string
          payload?: Json
          payment_id?: string | null
          processed?: boolean
          processed_at?: string | null
          processing_result?: string | null
          received_at?: string
          subscription_id?: string | null
        }
        Relationships: []
      }
      atendimentos: {
        Row: {
          address_book_id: string | null
          charged: boolean
          connection_log_id: string | null
          created_at: string
          ended_at: string | null
          hard_cap_at: string | null
          id: string
          origin: string
          peer_ip: unknown
          rustdesk_id: string
          source: Database["public"]["Enums"]["atendimento_source"]
          started_at: string
          technician_id: string | null
          tenant_id: string
          window_expires_at: string
        }
        Insert: {
          address_book_id?: string | null
          charged?: boolean
          connection_log_id?: string | null
          created_at?: string
          ended_at?: string | null
          hard_cap_at?: string | null
          id?: string
          origin?: string
          peer_ip?: unknown
          rustdesk_id: string
          source: Database["public"]["Enums"]["atendimento_source"]
          started_at?: string
          technician_id?: string | null
          tenant_id: string
          window_expires_at: string
        }
        Update: {
          address_book_id?: string | null
          charged?: boolean
          connection_log_id?: string | null
          created_at?: string
          ended_at?: string | null
          hard_cap_at?: string | null
          id?: string
          origin?: string
          peer_ip?: unknown
          rustdesk_id?: string
          source?: Database["public"]["Enums"]["atendimento_source"]
          started_at?: string
          technician_id?: string | null
          tenant_id?: string
          window_expires_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "atendimentos_address_book_id_fkey"
            columns: ["address_book_id"]
            isOneToOne: false
            referencedRelation: "address_book"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atendimentos_connection_log_id_fkey"
            columns: ["connection_log_id"]
            isOneToOne: false
            referencedRelation: "connection_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atendimentos_technician_id_fkey"
            columns: ["technician_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atendimentos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          created_at: string
          created_by: string | null
          document: string | null
          document_type: Database["public"]["Enums"]["document_type"] | null
          id: string
          is_active: boolean
          name: string
          observacoes: string | null
          phone: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          document?: string | null
          document_type?: Database["public"]["Enums"]["document_type"] | null
          id?: string
          is_active?: boolean
          name: string
          observacoes?: string | null
          phone?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          document?: string | null
          document_type?: Database["public"]["Enums"]["document_type"] | null
          id?: string
          is_active?: boolean
          name?: string
          observacoes?: string | null
          phone?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      connection_logs: {
        Row: {
          address_book_id: string | null
          controlador_device_id: string | null
          controlador_status: string | null
          controlador_visto_em: string | null
          controller_rustdesk_id: string | null
          created_at: string
          duration_seconds: number | null
          id: string
          last_heartbeat_at: string | null
          notes: string | null
          rustdesk_id: string
          session_end: string | null
          session_start: string
          status: Database["public"]["Enums"]["session_status"]
          technician_email: string | null
          technician_id: string | null
          technician_ip: unknown
          tenant_id: string
        }
        Insert: {
          address_book_id?: string | null
          controlador_device_id?: string | null
          controlador_status?: string | null
          controlador_visto_em?: string | null
          controller_rustdesk_id?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          last_heartbeat_at?: string | null
          notes?: string | null
          rustdesk_id: string
          session_end?: string | null
          session_start?: string
          status?: Database["public"]["Enums"]["session_status"]
          technician_email?: string | null
          technician_id?: string | null
          technician_ip?: unknown
          tenant_id: string
        }
        Update: {
          address_book_id?: string | null
          controlador_device_id?: string | null
          controlador_status?: string | null
          controlador_visto_em?: string | null
          controller_rustdesk_id?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          last_heartbeat_at?: string | null
          notes?: string | null
          rustdesk_id?: string
          session_end?: string | null
          session_start?: string
          status?: Database["public"]["Enums"]["session_status"]
          technician_email?: string | null
          technician_id?: string | null
          technician_ip?: unknown
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "connection_logs_address_book_id_fkey"
            columns: ["address_book_id"]
            isOneToOne: false
            referencedRelation: "address_book"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connection_logs_controlador_device_id_fkey"
            columns: ["controlador_device_id"]
            isOneToOne: false
            referencedRelation: "address_book"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connection_logs_technician_id_fkey"
            columns: ["technician_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connection_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_ledger: {
        Row: {
          asaas_event_id: string | null
          atendimento_id: string | null
          created_at: string
          created_by: string | null
          credits: number
          entry_type: Database["public"]["Enums"]["credit_entry_type"]
          id: string
          note: string | null
          package_code: string | null
          tenant_id: string
        }
        Insert: {
          asaas_event_id?: string | null
          atendimento_id?: string | null
          created_at?: string
          created_by?: string | null
          credits: number
          entry_type: Database["public"]["Enums"]["credit_entry_type"]
          id?: string
          note?: string | null
          package_code?: string | null
          tenant_id: string
        }
        Update: {
          asaas_event_id?: string | null
          atendimento_id?: string | null
          created_at?: string
          created_by?: string | null
          credits?: number
          entry_type?: Database["public"]["Enums"]["credit_entry_type"]
          id?: string
          note?: string | null
          package_code?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_ledger_asaas_event_id_fkey"
            columns: ["asaas_event_id"]
            isOneToOne: false
            referencedRelation: "asaas_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_ledger_atendimento_fk"
            columns: ["atendimento_id"]
            isOneToOne: false
            referencedRelation: "atendimentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_ledger_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_ledger_package_code_fkey"
            columns: ["package_code"]
            isOneToOne: false
            referencedRelation: "credit_packages"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "credit_ledger_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_packages: {
        Row: {
          code: string
          created_at: string
          credits: number
          id: string
          is_active: boolean
          price_cents: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          credits: number
          id?: string
          is_active?: boolean
          price_cents: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          credits?: number
          id?: string
          is_active?: boolean
          price_cents?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      daily_access: {
        Row: {
          access_date: string
          cap: number
          tenant_id: string
          updated_at: string
          used: number
        }
        Insert: {
          access_date: string
          cap?: number
          tenant_id: string
          updated_at?: string
          used?: number
        }
        Update: {
          access_date?: string
          cap?: number
          tenant_id?: string
          updated_at?: string
          used?: number
        }
        Relationships: [
          {
            foreignKeyName: "daily_access_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      dispositivo_privado_historico: {
        Row: {
          alterado_em: string
          alterado_por: string | null
          alterado_por_email: string | null
          alterado_por_papel: string | null
          device_id: string
          id: number
          observacao: string | null
          origem: string
          privado: boolean
          tenant_id: string
        }
        Insert: {
          alterado_em?: string
          alterado_por?: string | null
          alterado_por_email?: string | null
          alterado_por_papel?: string | null
          device_id: string
          id?: never
          observacao?: string | null
          origem: string
          privado: boolean
          tenant_id: string
        }
        Update: {
          alterado_em?: string
          alterado_por?: string | null
          alterado_por_email?: string | null
          alterado_por_papel?: string | null
          device_id?: string
          id?: never
          observacao?: string | null
          origem?: string
          privado?: boolean
          tenant_id?: string
        }
        Relationships: []
      }
      device_favorites: {
        Row: {
          created_at: string
          device_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          device_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          device_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_favorites_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "address_book"
            referencedColumns: ["id"]
          },
        ]
      }
      device_marker_assignments: {
        Row: {
          created_at: string
          created_by: string | null
          device_id: string
          marker_id: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          device_id: string
          marker_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          device_id?: string
          marker_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_marker_assignments_tenant_id_device_id_fkey"
            columns: ["tenant_id", "device_id"]
            isOneToOne: false
            referencedRelation: "address_book"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "device_marker_assignments_tenant_id_marker_id_fkey"
            columns: ["tenant_id", "marker_id"]
            isOneToOne: false
            referencedRelation: "device_markers"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      device_markers: {
        Row: {
          color: string | null
          created_at: string
          created_by: string | null
          id: string
          label: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_markers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      device_secret_shares: {
        Row: {
          device_id: string | null
          id: string
          rustdesk_id: string
          shared_at: string
          shared_by: string | null
          shared_by_email: string | null
          source_device_id: string | null
          source_tenant_id: string | null
          source_tenant_name: string | null
          target_tenant_id: string | null
          target_tenant_name: string | null
        }
        Insert: {
          device_id?: string | null
          id?: string
          rustdesk_id: string
          shared_at?: string
          shared_by?: string | null
          shared_by_email?: string | null
          source_device_id?: string | null
          source_tenant_id?: string | null
          source_tenant_name?: string | null
          target_tenant_id?: string | null
          target_tenant_name?: string | null
        }
        Update: {
          device_id?: string | null
          id?: string
          rustdesk_id?: string
          shared_at?: string
          shared_by?: string | null
          shared_by_email?: string | null
          source_device_id?: string | null
          source_tenant_id?: string | null
          source_tenant_name?: string | null
          target_tenant_id?: string | null
          target_tenant_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "device_secret_shares_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "address_book"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_secret_shares_shared_by_fkey"
            columns: ["shared_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_secret_shares_source_device_id_fkey"
            columns: ["source_device_id"]
            isOneToOne: false
            referencedRelation: "address_book"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_secret_shares_source_tenant_id_fkey"
            columns: ["source_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_secret_shares_target_tenant_id_fkey"
            columns: ["target_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      doctorsaas_conversation_links: {
        Row: {
          client_id: string
          conversation_id: string
          created_at: string
          created_by: string | null
          id: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          client_id: string
          conversation_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          conversation_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "doctorsaas_conversation_links_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doctorsaas_conversation_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doctorsaas_conversation_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      features: {
        Row: {
          created_at: string
          description: string | null
          is_default: boolean
          is_internal: boolean
          key: string
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          is_default?: boolean
          is_internal?: boolean
          key: string
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          is_default?: boolean
          is_internal?: boolean
          key?: string
          name?: string
        }
        Relationships: []
      }
      integration_keys: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          nome: string | null
          provider: string
          revoked_at: string | null
          revoked_by: string | null
          tenant_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          nome?: string | null
          provider?: string
          revoked_at?: string | null
          revoked_by?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          nome?: string | null
          provider?: string
          revoked_at?: string | null
          revoked_by?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_keys_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_keys_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_keys_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_settings: {
        Row: {
          provider: string
          reactivate_on_sync: boolean
          share_metrics: boolean
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          provider?: string
          reactivate_on_sync?: boolean
          share_metrics?: boolean
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          provider?: string
          reactivate_on_sync?: boolean
          share_metrics?: boolean
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "integration_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      join_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decided_role: Database["public"]["Enums"]["user_role"] | null
          email: string
          full_name: string | null
          id: string
          status: Database["public"]["Enums"]["join_request_status"]
          tenant_id: string
          tenant_name: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decided_role?: Database["public"]["Enums"]["user_role"] | null
          email: string
          full_name?: string | null
          id?: string
          status?: Database["public"]["Enums"]["join_request_status"]
          tenant_id: string
          tenant_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decided_role?: Database["public"]["Enums"]["user_role"] | null
          email?: string
          full_name?: string | null
          id?: string
          status?: Database["public"]["Enums"]["join_request_status"]
          tenant_id?: string
          tenant_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "join_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      launch_offer: {
        Row: {
          created_at: string
          discount_percent: number
          id: boolean
          is_active: boolean
          manual_taken: number
          slots_total: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          discount_percent?: number
          id?: boolean
          is_active?: boolean
          manual_taken?: number
          slots_total?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          discount_percent?: number
          id?: boolean
          is_active?: boolean
          manual_taken?: number
          slots_total?: number
          updated_at?: string
        }
        Relationships: []
      }
      leads: {
        Row: {
          company: string | null
          consent: boolean
          created_at: string
          email: string
          id: string
          message: string | null
          name: string
          phone: string | null
          segment: string | null
          source: string
          status: Database["public"]["Enums"]["lead_status"]
          team_size: string | null
          updated_at: string
        }
        Insert: {
          company?: string | null
          consent?: boolean
          created_at?: string
          email: string
          id?: string
          message?: string | null
          name: string
          phone?: string | null
          segment?: string | null
          source?: string
          status?: Database["public"]["Enums"]["lead_status"]
          team_size?: string | null
          updated_at?: string
        }
        Update: {
          company?: string | null
          consent?: boolean
          created_at?: string
          email?: string
          id?: string
          message?: string | null
          name?: string
          phone?: string | null
          segment?: string | null
          source?: string
          status?: Database["public"]["Enums"]["lead_status"]
          team_size?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      plans: {
        Row: {
          code: string
          created_at: string
          is_active: boolean
          is_custom: boolean
          max_concurrent_per_tech: number | null
          max_users: number | null
          name: string
          price_month_cents: number | null
          price_year_cents: number | null
          sort_order: number
        }
        Insert: {
          code: string
          created_at?: string
          is_active?: boolean
          is_custom?: boolean
          max_concurrent_per_tech?: number | null
          max_users?: number | null
          name: string
          price_month_cents?: number | null
          price_year_cents?: number | null
          sort_order?: number
        }
        Update: {
          code?: string
          created_at?: string
          is_active?: boolean
          is_custom?: boolean
          max_concurrent_per_tech?: number | null
          max_users?: number | null
          name?: string
          price_month_cents?: number | null
          price_year_cents?: number | null
          sort_order?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          is_active: boolean
          onboarding_done_at: string | null
          role: Database["public"]["Enums"]["user_role"]
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          is_active?: boolean
          onboarding_done_at?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          is_active?: boolean
          onboarding_done_at?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_code_redemptions: {
        Row: {
          admin_email: string | null
          applied_by: string | null
          applied_discount_months: number | null
          applied_discount_percent: number | null
          applied_extra_trial_days: number
          code: string
          consumed_at: string | null
          consumed_intent_id: string | null
          doc_hash: string | null
          id: string
          promo_code_id: string
          redeemed_at: string
          signup_intent_id: string | null
          source: string
          tenant_id: string | null
        }
        Insert: {
          admin_email?: string | null
          applied_by?: string | null
          applied_discount_months?: number | null
          applied_discount_percent?: number | null
          applied_extra_trial_days?: number
          code: string
          consumed_at?: string | null
          consumed_intent_id?: string | null
          doc_hash?: string | null
          id?: string
          promo_code_id: string
          redeemed_at?: string
          signup_intent_id?: string | null
          source?: string
          tenant_id?: string | null
        }
        Update: {
          admin_email?: string | null
          applied_by?: string | null
          applied_discount_months?: number | null
          applied_discount_percent?: number | null
          applied_extra_trial_days?: number
          code?: string
          consumed_at?: string | null
          consumed_intent_id?: string | null
          doc_hash?: string | null
          id?: string
          promo_code_id?: string
          redeemed_at?: string
          signup_intent_id?: string | null
          source?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "promo_code_redemptions_applied_by_fkey"
            columns: ["applied_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_code_redemptions_consumed_intent_id_fkey"
            columns: ["consumed_intent_id"]
            isOneToOne: false
            referencedRelation: "signup_intents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_code_redemptions_promo_code_id_fkey"
            columns: ["promo_code_id"]
            isOneToOne: false
            referencedRelation: "promo_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_code_redemptions_signup_intent_id_fkey"
            columns: ["signup_intent_id"]
            isOneToOne: false
            referencedRelation: "signup_intents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_code_redemptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_codes: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          discount_months: number | null
          discount_percent: number | null
          extra_trial_days: number
          id: string
          is_active: boolean
          max_redemptions: number | null
          plan_codes: string[] | null
          redemptions_count: number
          updated_at: string
          valid_from: string
          valid_until: string | null
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          discount_months?: number | null
          discount_percent?: number | null
          extra_trial_days?: number
          id?: string
          is_active?: boolean
          max_redemptions?: number | null
          plan_codes?: string[] | null
          redemptions_count?: number
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          discount_months?: number | null
          discount_percent?: number | null
          extra_trial_days?: number
          id?: string
          is_active?: boolean
          max_redemptions?: number | null
          plan_codes?: string[] | null
          redemptions_count?: number
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "promo_codes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_subscription_windows: {
        Row: {
          asaas_subscription_id: string | null
          attempts: number
          created_at: string
          discount_months: number
          discounted_value_cents: number
          environment: string
          full_value_cents: number
          id: string
          last_error: string | null
          payments_counted: number
          redemption_id: string
          restored_at: string | null
          signup_intent_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          asaas_subscription_id?: string | null
          attempts?: number
          created_at?: string
          discount_months: number
          discounted_value_cents: number
          environment?: string
          full_value_cents: number
          id?: string
          last_error?: string | null
          payments_counted?: number
          redemption_id: string
          restored_at?: string | null
          signup_intent_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          asaas_subscription_id?: string | null
          attempts?: number
          created_at?: string
          discount_months?: number
          discounted_value_cents?: number
          environment?: string
          full_value_cents?: number
          id?: string
          last_error?: string | null
          payments_counted?: number
          redemption_id?: string
          restored_at?: string | null
          signup_intent_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "promo_subscription_windows_redemption_id_fkey"
            columns: ["redemption_id"]
            isOneToOne: false
            referencedRelation: "promo_code_redemptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_subscription_windows_signup_intent_id_fkey"
            columns: ["signup_intent_id"]
            isOneToOne: false
            referencedRelation: "signup_intents"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_window_payments: {
        Row: {
          asaas_payment_id: string
          counted_at: string
          window_id: string
        }
        Insert: {
          asaas_payment_id: string
          counted_at?: string
          window_id: string
        }
        Update: {
          asaas_payment_id?: string
          counted_at?: string
          window_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "promo_window_payments_window_id_fkey"
            columns: ["window_id"]
            isOneToOne: false
            referencedRelation: "promo_subscription_windows"
            referencedColumns: ["id"]
          },
        ]
      }
      signup_intents: {
        Row: {
          admin_email: string
          amount_cents: number
          asaas_checkout_id: string | null
          asaas_customer_id: string | null
          asaas_payment_id: string | null
          asaas_subscription_id: string | null
          billing_cycle: string
          cnpj: string | null
          company_name: string
          consent: boolean
          created_at: string
          environment: string
          failure_reason: string | null
          id: string
          phone: string | null
          plan_code: string
          provisioned_at: string | null
          status: string
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          admin_email: string
          amount_cents: number
          asaas_checkout_id?: string | null
          asaas_customer_id?: string | null
          asaas_payment_id?: string | null
          asaas_subscription_id?: string | null
          billing_cycle: string
          cnpj?: string | null
          company_name: string
          consent?: boolean
          created_at?: string
          environment?: string
          failure_reason?: string | null
          id?: string
          phone?: string | null
          plan_code: string
          provisioned_at?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          admin_email?: string
          amount_cents?: number
          asaas_checkout_id?: string | null
          asaas_customer_id?: string | null
          asaas_payment_id?: string | null
          asaas_subscription_id?: string | null
          billing_cycle?: string
          cnpj?: string | null
          company_name?: string
          consent?: boolean
          created_at?: string
          environment?: string
          failure_reason?: string | null
          id?: string
          phone?: string | null
          plan_code?: string
          provisioned_at?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "signup_intents_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "signup_intents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sugestoes: {
        Row: {
          autor_id: string
          categoria: string
          created_at: string
          descricao: string
          id: string
          respondida_em: string | null
          respondida_por: string | null
          resposta: string | null
          status: string
          tenant_id: string
          titulo: string
          updated_at: string
        }
        Insert: {
          autor_id?: string
          categoria?: string
          created_at?: string
          descricao: string
          id?: string
          respondida_em?: string | null
          respondida_por?: string | null
          resposta?: string | null
          status?: string
          tenant_id?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          autor_id?: string
          categoria?: string
          created_at?: string
          descricao?: string
          id?: string
          respondida_em?: string | null
          respondida_por?: string | null
          resposta?: string | null
          status?: string
          tenant_id?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sugestoes_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sugestoes_respondida_por_fkey"
            columns: ["respondida_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sugestoes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_features: {
        Row: {
          enabled: boolean
          enabled_by: string | null
          feature_key: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          enabled?: boolean
          enabled_by?: string | null
          feature_key: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          enabled_by?: string | null
          feature_key?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_features_enabled_by_fkey"
            columns: ["enabled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_features_feature_key_fkey"
            columns: ["feature_key"]
            isOneToOne: false
            referencedRelation: "features"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "tenant_features_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_settings: {
        Row: {
          agent_target_version: string | null
          alert_email: string | null
          created_at: string
          display_name: string | null
          horario_acesso: Json
          horario_acesso_ativo: boolean
          horario_acesso_encerra_sessoes: boolean
          log_retention_days: number
          logo_atualizada_em: string | null
          logo_path: string | null
          notify_relay_quota: boolean
          prefs: Json
          tenant_id: string
          timezone: string
          updated_at: string
        }
        Insert: {
          agent_target_version?: string | null
          alert_email?: string | null
          created_at?: string
          display_name?: string | null
          horario_acesso?: Json
          horario_acesso_ativo?: boolean
          horario_acesso_encerra_sessoes?: boolean
          log_retention_days?: number
          logo_atualizada_em?: string | null
          logo_path?: string | null
          notify_relay_quota?: boolean
          prefs?: Json
          tenant_id: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          agent_target_version?: string | null
          alert_email?: string | null
          created_at?: string
          display_name?: string | null
          horario_acesso?: Json
          horario_acesso_ativo?: boolean
          horario_acesso_encerra_sessoes?: boolean
          log_retention_days?: number
          logo_atualizada_em?: string | null
          logo_path?: string | null
          notify_relay_quota?: boolean
          prefs?: Json
          tenant_id?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          asaas_customer_id: string | null
          asaas_subscription_id: string | null
          billing_email: string | null
          billing_exempt: boolean
          billing_exempt_reason: string | null
          billing_exempt_until: string | null
          billing_invoice_url: string | null
          billing_mode: Database["public"]["Enums"]["billing_mode"]
          billing_status: string
          cnpj: string | null
          created_at: string
          id: string
          is_active: boolean
          is_trial: boolean
          max_concurrent_per_tech: number | null
          name: string
          past_due_since: string | null
          plan_code: string | null
          plan_expires_at: string | null
          relay_quota_gb: number
          seat_limit: number
          slug: string | null
          updated_at: string
        }
        Insert: {
          asaas_customer_id?: string | null
          asaas_subscription_id?: string | null
          billing_email?: string | null
          billing_exempt?: boolean
          billing_exempt_reason?: string | null
          billing_exempt_until?: string | null
          billing_invoice_url?: string | null
          billing_mode?: Database["public"]["Enums"]["billing_mode"]
          billing_status?: string
          cnpj?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          is_trial?: boolean
          max_concurrent_per_tech?: number | null
          name: string
          past_due_since?: string | null
          plan_code?: string | null
          plan_expires_at?: string | null
          relay_quota_gb?: number
          seat_limit?: number
          slug?: string | null
          updated_at?: string
        }
        Update: {
          asaas_customer_id?: string | null
          asaas_subscription_id?: string | null
          billing_email?: string | null
          billing_exempt?: boolean
          billing_exempt_reason?: string | null
          billing_exempt_until?: string | null
          billing_invoice_url?: string | null
          billing_mode?: Database["public"]["Enums"]["billing_mode"]
          billing_status?: string
          cnpj?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          is_trial?: boolean
          max_concurrent_per_tech?: number | null
          name?: string
          past_due_since?: string | null
          plan_code?: string | null
          plan_expires_at?: string | null
          relay_quota_gb?: number
          seat_limit?: number
          slug?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenants_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
        ]
      }
      trials: {
        Row: {
          cnpj: string
          converted_at: string | null
          created_at: string
          ends_at: string
          has_card: boolean
          id: string
          plan_code: string
          starts_at: string
          state: Database["public"]["Enums"]["trial_state"]
          tenant_id: string
          updated_at: string
        }
        Insert: {
          cnpj: string
          converted_at?: string | null
          created_at?: string
          ends_at: string
          has_card?: boolean
          id?: string
          plan_code: string
          starts_at?: string
          state?: Database["public"]["Enums"]["trial_state"]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          cnpj?: string
          converted_at?: string | null
          created_at?: string
          ends_at?: string
          has_card?: boolean
          id?: string
          plan_code?: string
          starts_at?: string
          state?: Database["public"]["Enums"]["trial_state"]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trials_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "trials_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      voucher_requests: {
        Row: {
          company: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          phone: string | null
          plan_code: string | null
          reason: string
          status: Database["public"]["Enums"]["voucher_request_status"]
          tenant_id: string
        }
        Insert: {
          company: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          phone?: string | null
          plan_code?: string | null
          reason: string
          status?: Database["public"]["Enums"]["voucher_request_status"]
          tenant_id: string
        }
        Update: {
          company?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          phone?: string | null
          plan_code?: string | null
          reason?: string
          status?: Database["public"]["Enums"]["voucher_request_status"]
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voucher_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voucher_requests_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "voucher_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      vouchers: {
        Row: {
          applied_at: string | null
          applied_by: string | null
          applied_to_tenant: string | null
          cnpj: string
          code: string
          created_at: string
          created_by: string | null
          days: number
          id: string
          state: Database["public"]["Enums"]["voucher_state"]
        }
        Insert: {
          applied_at?: string | null
          applied_by?: string | null
          applied_to_tenant?: string | null
          cnpj: string
          code: string
          created_at?: string
          created_by?: string | null
          days: number
          id?: string
          state?: Database["public"]["Enums"]["voucher_state"]
        }
        Update: {
          applied_at?: string | null
          applied_by?: string | null
          applied_to_tenant?: string | null
          cnpj?: string
          code?: string
          created_at?: string
          created_by?: string | null
          days?: number
          id?: string
          state?: Database["public"]["Enums"]["voucher_state"]
        }
        Relationships: [
          {
            foreignKeyName: "vouchers_applied_by_fkey"
            columns: ["applied_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vouchers_applied_to_tenant_fkey"
            columns: ["applied_to_tenant"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vouchers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vps_metrics: {
        Row: {
          active_sessions: number | null
          captured_at: string
          cpu_iowait_pct: number | null
          cpu_pct: number | null
          cpu_steal_pct: number | null
          disk_pct: number | null
          disk_total_gb: number | null
          disk_used_gb: number | null
          hbbr_up: boolean | null
          hbbs_up: boolean | null
          host: string
          id: string
          load1: number | null
          load15: number | null
          load5: number | null
          mem_available_mb: number | null
          mem_pct: number | null
          mem_total_mb: number | null
          ncpu: number | null
          net_rx_bytes: number | null
          net_tx_bytes: number | null
          relay_mbps: number | null
          swap_used_mb: number | null
          uptime_seconds: number | null
        }
        Insert: {
          active_sessions?: number | null
          captured_at?: string
          cpu_iowait_pct?: number | null
          cpu_pct?: number | null
          cpu_steal_pct?: number | null
          disk_pct?: number | null
          disk_total_gb?: number | null
          disk_used_gb?: number | null
          hbbr_up?: boolean | null
          hbbs_up?: boolean | null
          host?: string
          id?: string
          load1?: number | null
          load15?: number | null
          load5?: number | null
          mem_available_mb?: number | null
          mem_pct?: number | null
          mem_total_mb?: number | null
          ncpu?: number | null
          net_rx_bytes?: number | null
          net_tx_bytes?: number | null
          relay_mbps?: number | null
          swap_used_mb?: number | null
          uptime_seconds?: number | null
        }
        Update: {
          active_sessions?: number | null
          captured_at?: string
          cpu_iowait_pct?: number | null
          cpu_pct?: number | null
          cpu_steal_pct?: number | null
          disk_pct?: number | null
          disk_total_gb?: number | null
          disk_used_gb?: number | null
          hbbr_up?: boolean | null
          hbbs_up?: boolean | null
          host?: string
          id?: string
          load1?: number | null
          load15?: number | null
          load5?: number | null
          mem_available_mb?: number | null
          mem_pct?: number | null
          mem_total_mb?: number | null
          ncpu?: number | null
          net_rx_bytes?: number | null
          net_tx_bytes?: number | null
          relay_mbps?: number | null
          swap_used_mb?: number | null
          uptime_seconds?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      v_dispositivo_status: {
        Row: {
          agent_target_version: string | null
          agent_version: string | null
          alias: string | null
          cliente_documento: string | null
          cliente_documento_tipo: string | null
          cliente_nome: string | null
          cliente_telefone: string | null
          client_id: string | null
          created_at: string | null
          device_group: string | null
          empresa_nome: string | null
          enrollment_status: Database["public"]["Enums"]["enrollment_status"] | null
          id: string | null
          ignorar_presenca: boolean | null
          is_active: boolean | null
          last_online: string | null
          observacoes: string | null
          os: string | null
          privado: boolean | null
          rotacao_modo: string | null
          rotacao_modo_efetivo: string | null
          rustdesk_id: string | null
          status_presenca: string | null
          tenant_id: string | null
          updated_at: string | null
        }
        Relationships: []
      }
      v_agent_health: {
        Row: {
          abertas_agora: number | null
          address_book_id: string | null
          agente_vivo_24h: boolean | null
          falhas: number | null
          rustdesk_id: string | null
          sessoes_reais: number | null
          tenant_id: string | null
          tentativas_totais: number | null
          ultima_atividade: string | null
          ultimo_heartbeat: string | null
        }
        Relationships: [
          {
            foreignKeyName: "connection_logs_address_book_id_fkey"
            columns: ["address_book_id"]
            isOneToOne: false
            referencedRelation: "address_book"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connection_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      v_external_access: {
        Row: {
          address_book_id: string | null
          created_at: string | null
          duration_seconds: number | null
          last_heartbeat_at: string | null
          rustdesk_id: string | null
          session_end: string | null
          session_start: string | null
          technician_ip: unknown
          tenant_id: string | null
        }
        Insert: {
          address_book_id?: string | null
          created_at?: string | null
          duration_seconds?: number | null
          last_heartbeat_at?: string | null
          rustdesk_id?: string | null
          session_end?: string | null
          session_start?: string | null
          technician_ip?: unknown
          tenant_id?: string | null
        }
        Update: {
          address_book_id?: string | null
          created_at?: string | null
          duration_seconds?: number | null
          last_heartbeat_at?: string | null
          rustdesk_id?: string | null
          session_end?: string | null
          session_start?: string | null
          technician_ip?: unknown
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "connection_logs_address_book_id_fkey"
            columns: ["address_book_id"]
            isOneToOne: false
            referencedRelation: "address_book"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connection_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      v_horario_acesso: {
        Row: {
          abre_em: string | null
          ativo: boolean | null
          fecha_em: string | null
          fora: boolean | null
          tenant_id: string | null
          timezone: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      v_sessions_summary: {
        Row: {
          acessos_externos: number | null
          dia: string | null
          dur_media_s: number | null
          dur_p50_s: number | null
          dur_p95_s: number | null
          fim_limpo: number | null
          quedas: number | null
          sessoes: number | null
          tenant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "connection_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      ad_notice_ack: { Args: never; Returns: undefined }
      ad_notice_status: {
        Args: never
        Returns: {
          deve_exibir: boolean
          version: string
        }[]
      }
      ad_pick_for_viewer: {
        Args: {
          p_placement: string
          p_viewer_tenant: string
          p_viewer_user: string
        }
        Returns: {
          body: string
          cta_label: string
          cta_url: string
          headline: string
          id: string
          image_path: string
          kind: string
        }[]
      }
      ad_stats_campanha: {
        Args: { p_dias?: number }
        Returns: {
          campanha: string
          cliques: number
          ctr: number
          espectadores: number
          exibicoes: number
          kind: string
          status: string
          ultima: string
        }[]
      }
      ad_stats_diario: {
        Args: { p_dias?: number }
        Returns: {
          acessos_gratuitos: number
          cliques: number
          dia: string
          espectadores: number
          exibicoes: number
          exibicoes_embed: number
          exibicoes_painel: number
        }[]
      }
      ad_stats_superficie: {
        Args: { p_dias?: number }
        Returns: {
          cliques: number
          ctr: number
          exibicoes: number
          placement: string
          surface: string
        }[]
      }
      apply_paid_plan: { Args: { p_intent_id: string }; Returns: string }
      apply_promo_code_to_tenant: {
        Args: { p_code: string; p_tenant_id: string }
        Returns: {
          dias_aplicados: number
          discount_months: number
          discount_percent: number
          novo_vencimento: string
          ok: boolean
          reason: string
          redemption_id: string
        }[]
      }
      approve_device: { Args: { p_device_id: string }; Returns: undefined }
      approve_join_request: {
        Args: {
          p_actor: string
          p_request_id: string
          p_role: Database["public"]["Enums"]["user_role"]
        }
        Returns: undefined
      }
      assign_member: {
        Args: {
          p_role: Database["public"]["Enums"]["user_role"]
          p_tenant_id: string
          p_user_id: string
        }
        Returns: undefined
      }
      assign_plan: {
        Args: {
          p_code: string
          p_conc_override?: number
          p_seat_override?: number
          p_tenant: string
        }
        Returns: {
          current_users: number
          max_concurrent_per_tech: number
          over_limit: boolean
          plan_code: string
          seat_limit: number
        }[]
      }
      attach_trial_tenant: {
        Args: { p_doc_hash: string; p_tenant_id: string }
        Returns: boolean
      }
      auto_adopt_direct: {
        Args: {
          p_agent_token_hash: string
          p_controller_rustdesk_id: string
          p_rustdesk_id: string
        }
        Returns: {
          adopted: boolean
          device_id: string
          reason: string
          tenant_id: string
        }[]
      }
      billing_eligibility: {
        Args: { p_actor: string; p_device_id: string }
        Returns: {
          active_sessions: number
          auto_source: string
          billing_status: string
          blocked_reason: string
          credit_balance: number
          free_remaining: number
          is_reconnect: boolean
          mode: string
          needs_choice: boolean
        }[]
      }
      buscar_clientes: {
        Args: {
          p_busca?: string
          p_empresa?: string
          p_limite?: number
          p_so_ativos?: boolean
        }
        Returns: {
          document: string
          document_type: string
          id: string
          name: string
          tenant_id: string
          total: number
        }[]
      }
      cancel_pending_promo: {
        Args: { p_redemption_id: string }
        Returns: {
          ok: boolean
          reason: string
        }[]
      }
      cancelar_pagamento_manual: {
        Args: { p_id: string; p_motivo: string }
        Returns: undefined
      }
      claim_poll: {
        Args: { p_nonce_hash: string; p_rustdesk_id: string }
        Returns: string
      }
      claim_register: {
        Args: {
          p_agent_token_hash: string
          p_hostname?: string
          p_nonce_hash: string
          p_os?: string
          p_rustdesk_id: string
        }
        Returns: string
      }
      claim_trial_document: {
        Args: { p_doc_hash: string; p_doc_type: string; p_tenant_id?: string }
        Returns: boolean
      }
      close_stale_sessions: { Args: never; Returns: number }
      conceder_dias_gratis: {
        Args: { p_dias: number; p_tenant: string }
        Returns: string
      }
      conta_ja_contratou: { Args: never; Returns: boolean }
      create_access_grant: {
        Args: {
          p_actor: string
          p_device_id: string
          p_source?: string
          p_technician_email?: string
          p_technician_ip?: string
        }
        Returns: {
          active_before: number
          atendimento_id: string
          charged: boolean
          effective_limit: number
          grant_id: string
          reutilizado: boolean
          rustdesk_id: string
          source: string
          tenant_id: string
        }[]
      }
      create_enrollment_secret: {
        Args: { p_label?: string; p_tenant_id: string }
        Returns: {
          plaintext: string
          secret_id: string
        }[]
      }
      create_join_request: {
        Args: {
          p_email?: string
          p_full_name?: string
          p_tenant_id: string
          p_user_id: string
        }
        Returns: string
      }
      create_promo_code: {
        Args: {
          p_code: string
          p_description?: string
          p_discount_months?: number
          p_discount_percent?: number
          p_extra_trial_days?: number
          p_max_redemptions?: number
          p_plan_codes?: string[]
          p_valid_until?: string
        }
        Returns: {
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          discount_months: number | null
          discount_percent: number | null
          extra_trial_days: number
          id: string
          is_active: boolean
          max_redemptions: number | null
          plan_codes: string[] | null
          redemptions_count: number
          updated_at: string
          valid_from: string
          valid_until: string | null
        }
        SetofOptions: {
          from: "*"
          to: "promo_codes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_tenant: {
        Args: { p_confirm_name: string; p_tenant: string }
        Returns: undefined
      }
      desvincular_indicacao: {
        Args: { p_indicacao_id: string }
        Returns: undefined
      }
      editar_pagamento_manual: {
        Args: {
          p_forma: string
          p_id: string
          p_observacao: string
          p_pago_em: string
          p_referencia: string
          p_valor_cents: number
          p_vence_em: string
        }
        Returns: undefined
      }
      find_tenant_by_document: {
        Args: { p_cnpj?: string; p_doc_hash: string }
        Returns: {
          active_users: number
          doc_reservado: boolean
          seat_limit: number
          tenant_id: string
          tenant_name: string
        }[]
      }
      get_device_secret: {
        Args: { p_device_id: string }
        Returns: {
          ciphertext: string
          iv: string
          key_version: number
        }[]
      }
      grupos_dispositivos: {
        Args: {
          p_busca?: string
          p_empresa?: string
          p_inativos?: boolean
          p_limite?: number
          p_marcadores?: string[]
          p_offset?: number
          p_so_desconhecidos?: boolean
          p_so_favoritos?: boolean
        }
        Returns: {
          atendimento: number
          chave: string
          dispositivos: number
          documento: string
          documento_tipo: string
          offline: number
          online: number
          rotulo: string
          sem_status: number
          total: number
          ultimo: string
        }[]
      }
      indicacoes_do_revendedor: {
        Args: { p_revendedor_id: string }
        Returns: {
          aguardando_pagamento: boolean
          comissao_cents: number | null
          comissao_paga_em: string | null
          comissao_percentual: number | null
          competencia: string | null
          created_at: string
          em_teste: boolean
          empresa: string
          gratis: boolean
          id: string
          origem: string
          tenant_id: string | null
          valor_venda_cents: number | null
          venda_em: string | null
        }[]
      }
      indicacoes_resumo: {
        Args: { p_fim?: string; p_inicio?: string }
        Returns: {
          a_pagar_cents: number
          ativo: boolean
          cadastros: number
          chave_painel: string
          cliques: number
          codigo: string
          comissao_cents: number
          comissao_percentual: number | null
          comissao_tipo: string
          created_at: string
          id: string
          nome: string
          origem: string
          pago_cents: number
          pix: string | null
          situacao: string
          telefone: string | null
          tem_senha: boolean
          vendas: number
        }[]
      }
      integracao_atendimentos: {
        Args: {
          p_apos_id?: string
          p_apos_inicio?: string
          p_ate?: string
          p_de: string
          p_limite?: number
          p_tenant: string
        }
        Returns: {
          barrado_horario_acesso: boolean
          cliente_documento: string
          cliente_id: string
          cliente_nome: string
          dispositivo_apelido: string
          dispositivo_id: string
          duracao_s: number
          fim: string
          fora_horario_comercial: boolean
          id: string
          inicio: string
          origem: string
          rustdesk_id: string
          status: string
          tecnico_email: string
          tecnico_id: string
          tecnico_nome: string
          ultimo_sinal: string
        }[]
      }
      launch_offer_status: {
        Args: never
        Returns: {
          discount_months: number | null
          discount_percent: number
          is_active: boolean
          slots_left: number
          slots_taken: number
          slots_total: number
        }[]
      }
      listar_dispositivos: {
        Args: {
          p_busca?: string
          p_empresa?: string
          p_grupo?: string
          p_inativos?: boolean
          p_limite?: number
          p_marcadores?: string[]
          p_offset?: number
          p_so_desconhecidos?: boolean
          p_so_favoritos?: boolean
        }
        Returns: {
          agent_version: string
          alias: string
          client_id: string
          cliente_documento: string
          cliente_documento_tipo: string
          cliente_nome: string
          cliente_telefone: string
          created_at: string
          device_group: string
          empresa_nome: string
          id: string
          ignorar_presenca: boolean
          is_active: boolean
          last_online: string
          observacoes: string
          os: string
          privado: boolean
          rustdesk_id: string
          status_presenca: string
          tenant_id: string
          total: number
        }[]
      }
      marcar_comissao_paga: {
        Args: { p_competencia: string; p_paga?: boolean; p_revendedor_id: string }
        Returns: number
      }
      meter_external_session: {
        Args: {
          p_connection_log_id: string
          p_peer_ip?: string
          p_rustdesk_id: string
        }
        Returns: {
          atendimento_id: string
          blocked: boolean
          hard_cap_at: string
          reason: string
          source: string
        }[]
      }
      ops_empresas: {
        Args: never
        Returns: {
          acessos_30d: number
          id: string
          nome: string
        }[]
      }
      ops_por_dia: {
        Args: { p_dias?: number; p_tenant?: string }
        Returns: {
          acessos: number
          dia: string
          dispositivos: number
          horas: number
          tecnicos: number
        }[]
      }
      ops_por_dispositivo: {
        Args: { p_dias?: number; p_tenant?: string }
        Returns: {
          acessos: number
          cliente: string
          dispositivo: string
          horas: number
          reacessos: number
          rustdesk_id: string
          tecnicos: number
          ultimo: string
        }[]
      }
      ops_por_tecnico: {
        Args: { p_dias?: number; p_tenant?: string }
        Returns: {
          acessos: number
          clientes: number
          dispositivos: number
          duracao_media_s: number
          fora_horario: number
          horas: number
          tecnico: string
          ultimo: string
        }[]
      }
      ops_resumo: {
        Args: { p_dias?: number; p_tenant?: string }
        Returns: {
          acessos: number
          acessos_anterior: number
          clientes_atendidos: number
          dispositivos_acessados: number
          dispositivos_ativos: number
          dispositivos_novos: number
          duracao_media_s: number
          duracao_mediana_s: number
          duracao_p90_s: number
          em_andamento: number
          fora_horario: number
          horas: number
          limite_plano: number
          pico_simultaneo: number
          reacessos_24h: number
          tecnicos: number
        }[]
      }
      pagamentos_manuais_lista: {
        Args: never
        Returns: {
          asaas_payment_id: string | null
          cancelado_em: string | null
          cancelado_por: string | null
          empresa: string
          forma: string
          id: string
          motivo_cancelamento: string | null
          observacao: string | null
          pago_em: string
          plan_code: string
          pode_desfazer: boolean
          referencia: string | null
          registrado_em: string
          registrado_por: string | null
          status: string
          tenant_id: string
          vagas: number | null
          valor_cents: number
          vencimento_anterior: string | null
          vencimento_novo: string
        }[]
      }
      pagamentos_plataforma: {
        Args: never
        Returns: {
          assinatura_id: string | null
          atualizado_em: string
          credito_em: string | null
          evento: string
          forma: string | null
          liquido_cents: number | null
          origem: string
          pago_em: string | null
          parcela: number | null
          parcelamento_id: string | null
          parcelas: number | null
          payment_id: string
          status: string | null
          tenant_id: string
          valor_cents: number | null
          vencimento: string | null
        }[]
      }
      pix_sem_vinculo: {
        Args: never
        Returns: {
          comprovante_url: string | null
          pago_em: string
          payment_id: string
          recebido_em: string
          valor_cents: number
        }[]
      }
      promo_code_attach_tenant: {
        Args: { p_redemption_id: string; p_tenant_id: string }
        Returns: undefined
      }
      promo_code_preview: {
        Args: { p_code: string; p_plan_code?: string }
        Returns: {
          code: string
          description: string
          discount_months: number
          discount_percent: number
          extra_trial_days: number
          ok: boolean
          reason: string
        }[]
      }
      promo_code_preview_tenant: {
        Args: { p_code: string; p_tenant_id: string }
        Returns: {
          code: string
          description: string
          dias_aplicaveis: boolean
          discount_months: number
          discount_percent: number
          extra_trial_days: number
          novo_vencimento: string
          ok: boolean
          plan_codes: string[]
          reason: string
        }[]
      }
      promo_window_mark_failed: {
        Args: { p_error: string; p_max_attempts?: number; p_window_id: string }
        Returns: undefined
      }
      promo_window_mark_restored: {
        Args: { p_window_id: string }
        Returns: undefined
      }
      promo_window_open: {
        Args: {
          p_discount_months: number
          p_discounted_value_cents: number
          p_environment?: string
          p_full_value_cents: number
          p_redemption_id: string
          p_signup_intent_id: string
        }
        Returns: string
      }
      promo_window_register_payment: {
        Args: {
          p_payment_id: string
          p_signup_intent_id: string
          p_subscription_id: string
        }
        Returns: {
          full_value_cents: number
          needs_restore: boolean
          window_id: string
        }[]
      }
      promo_windows_due_restore: {
        Args: { p_limit?: number }
        Returns: {
          asaas_subscription_id: string
          attempts: number
          full_value_cents: number
          window_id: string
        }[]
      }
      provision_from_intent: {
        Args: { p_admin_user_id: string; p_intent_id: string }
        Returns: string
      }
      provision_tenant: {
        Args: { p_admin_user_id: string; p_name: string; p_seat_limit?: number }
        Returns: string
      }
      provision_trial_from_intent: {
        Args: {
          p_admin_user_id: string
          p_intent_id: string
          p_trial_days?: number
        }
        Returns: string
      }
      purge_old_join_requests: { Args: never; Returns: number }
      redeem_claim: {
        Args: {
          p_actor: string
          p_alias?: string
          p_rustdesk_id: string
          p_tenant_id: string
        }
        Returns: {
          r_device_id: string
          r_hostname: string
          r_os: string
          r_was_inserted: boolean
        }[]
      }
      redeem_enrollment: {
        Args: {
          p_agent_token_hash: string
          p_alias?: string
          p_os?: string
          p_rustdesk_id: string
          p_secret_hash: string
        }
        Returns: {
          r_device_id: string
          r_status: Database["public"]["Enums"]["enrollment_status"]
          r_tenant_id: string
        }[]
      }
      redeem_promo_code: {
        Args: {
          p_admin_email?: string
          p_code: string
          p_doc_hash?: string
          p_plan_code?: string
          p_signup_intent_id?: string
        }
        Returns: {
          discount_months: number
          discount_percent: number
          extra_trial_days: number
          ok: boolean
          reason: string
          redemption_id: string
        }[]
      }
      registrar_clique_revendedor: {
        Args: { p_codigo: string; p_visitante: string }
        Returns: boolean
      }
      registrar_indicacao: {
        Args: { p_codigo: string; p_signup_intent_id: string; p_tenant_id?: string }
        Returns: boolean
      }
      registrar_pagamento_manual: {
        Args: {
          p_asaas_payment_id?: string
          p_forma?: string
          p_observacao?: string
          p_pago_em?: string
          p_plan_code: string
          p_referencia?: string
          p_tenant: string
          p_vagas?: number
          p_valor_cents?: number
          p_vence_em?: string
        }
        Returns: string
      }
      registrar_venda_indicada: {
        Args: { p_payment_id: string; p_signup_intent_id: string; p_tenant_id: string }
        Returns: boolean
      }
      reject_device: { Args: { p_device_id: string }; Returns: undefined }
      reject_join_request: {
        Args: { p_actor: string; p_request_id: string }
        Returns: undefined
      }
      release_promo_code: {
        Args: { p_redemption_id: string }
        Returns: undefined
      }
      release_trial_document: { Args: { p_doc_hash: string }; Returns: boolean }
      reopen_join_request: { Args: { p_user_id: string }; Returns: string }
      resolve_agent_update: {
        Args: { p_current_version: string; p_device_id: string }
        Returns: {
          sha256: string
          signature: string
          url: string
          version: string
        }[]
      }
      resumo_dispositivos: { Args: { p_empresa?: string }; Returns: Json }
      revendedor_cadastrar: {
        Args: {
          p_aceite: boolean
          p_nome: string
          p_pix: string
          p_senha: string
          p_telefone: string
        }
        Returns: {
          chave: string
          codigo: string
          erro: string
        }[]
      }
      revendedor_decidir: {
        Args: { p_aprovar: boolean; p_id: string }
        Returns: undefined
      }
      revendedor_definir_senha: {
        Args: { p_chave: string; p_senha: string }
        Returns: string
      }
      revendedor_entrar: {
        Args: { p_senha: string; p_telefone: string }
        Returns: {
          chave: string
          erro: string
        }[]
      }
      revendedor_novo_acesso: { Args: { p_id: string }; Returns: string }
      revendedor_painel: {
        Args: { p_chave: string }
        Returns: {
          ativo: boolean
          codigo: string
          meses: Json
          nome: string
          pix: string
          situacao: string
          telefone: string
          tem_senha: boolean
          vendas_mes: number
          vendas_total: number
        }[]
      }
      revendedores_pendentes: { Args: never; Returns: number }
      revoke_access_grant: { Args: { p_grant_id: string }; Returns: undefined }
      revoke_enrollment_secret: {
        Args: { p_secret_id: string }
        Returns: undefined
      }
      rl_hit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number }
        Returns: boolean
      }
      salvar_revendedor: {
        Args: {
          p_ativo?: boolean
          p_codigo?: string
          p_comissao_cents?: number
          p_comissao_percentual?: number
          p_comissao_tipo?: string
          p_id?: string
          p_nome: string
          p_pix?: string
          p_telefone?: string
        }
        Returns: string
      }
      set_device_active: {
        Args: { p_active: boolean; p_device_id: string }
        Returns: undefined
      }
      set_device_secret: {
        Args: {
          p_actor: string
          p_ciphertext: string
          p_device_id: string
          p_iv: string
          p_key_version: number
        }
        Returns: undefined
      }
      set_launch_offer: {
        Args: {
          p_discount_percent?: number
          p_is_active?: boolean
          p_manual_taken?: number
          p_slots_total?: number
        }
        Returns: {
          created_at: string
          discount_percent: number
          id: boolean
          is_active: boolean
          manual_taken: number
          slots_total: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "launch_offer"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_promo_code_active: {
        Args: { p_active: boolean; p_id: string }
        Returns: undefined
      }
      set_tenant_active: {
        Args: { p_active: boolean; p_tenant: string }
        Returns: undefined
      }
      set_user_active: {
        Args: { p_active: boolean; p_user_id: string }
        Returns: undefined
      }
      suspend_expired_plans: { Args: never; Returns: number }
      suspend_overdue_tenants: {
        Args: { p_grace_days?: number }
        Returns: number
      }
      tenant_has_feature: {
        Args: { p_feature_key: string; p_tenant_id: string }
        Returns: boolean
      }
      tenant_pending_promo: {
        Args: { p_tenant_id: string }
        Returns: {
          code: string
          description: string
          discount_months: number
          discount_percent: number
          plan_codes: string[]
          redeemed_at: string
          redemption_id: string
        }[]
      }
      tenant_seat_usage: {
        Args: { p_tenant: string }
        Returns: {
          can_add: boolean
          limit_users: number
          used: number
        }[]
      }
      update_tenant: {
        Args: {
          p_billing_email?: string
          p_cnpj?: string
          p_name: string
          p_tenant: string
        }
        Returns: undefined
      }
      valor_contratado: {
        Args: never
        Returns: {
          billing_cycle: string
          cobrancas_com_desconto: number | null
          valor_cents: number
        }[]
      }
      valores_contratados_plataforma: {
        Args: never
        Returns: {
          billing_cycle: string
          cobrancas_com_desconto: number | null
          tenant_id: string
          valor_cents: number
        }[]
      }
      vincular_indicacao: {
        Args: {
          p_ja_pagou?: boolean
          p_revendedor_id: string
          p_tenant_id: string
          p_valor_cents?: number
        }
        Returns: string
      }
      vps_metrics_series: {
        Args: { p_bucket?: string; p_since?: string }
        Returns: {
          amostras: number
          bucket: string
          cpu_avg: number
          cpu_max: number
          disk_pct_max: number
          load1_avg: number
          load1_max: number
          mem_avail_min_mb: number
          mem_pct_max: number
          net_avg_mbps: number
          steal_avg: number
          steal_max: number
        }[]
      }
    }
    Enums: {
      atendimento_source: "free" | "credit" | "plan"
      billing_mode: "free" | "credits" | "plan"
      billing_status:
        | "active"
        | "trialing"
        | "dunning"
        | "blocked_trial"
        | "blocked_billing"
      credit_entry_type: "purchase" | "consume" | "adjust" | "refund" | "expire"
      document_type: "cnpj" | "cpf"
      enrollment_status: "pending" | "approved" | "rejected"
      join_request_status: "pending" | "approved" | "rejected"
      lead_status: "novo" | "em_contato" | "qualificado" | "ganho" | "perdido"
      session_status: "active" | "ended" | "failed"
      trial_state: "trialing" | "converted" | "expired" | "blocked"
      user_role: "super_admin" | "admin" | "head" | "tech"
      voucher_request_status: "pending" | "approved" | "rejected"
      voucher_state: "issued" | "applied" | "void"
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
      atendimento_source: ["free", "credit", "plan"],
      billing_mode: ["free", "credits", "plan"],
      billing_status: [
        "active",
        "trialing",
        "dunning",
        "blocked_trial",
        "blocked_billing",
      ],
      credit_entry_type: ["purchase", "consume", "adjust", "refund", "expire"],
      document_type: ["cnpj", "cpf"],
      enrollment_status: ["pending", "approved", "rejected"],
      join_request_status: ["pending", "approved", "rejected"],
      lead_status: ["novo", "em_contato", "qualificado", "ganho", "perdido"],
      session_status: ["active", "ended", "failed"],
      trial_state: ["trialing", "converted", "expired", "blocked"],
      user_role: ["super_admin", "admin", "head", "tech"],
      voucher_request_status: ["pending", "approved", "rejected"],
      voucher_state: ["issued", "applied", "void"],
    },
  },
} as const
