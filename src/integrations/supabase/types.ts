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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      agency_events: {
        Row: {
          brand_id: string | null
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          event_date: string
          event_time: string | null
          id: string
          notes: string | null
          organization_id: string | null
          responsible: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          brand_id?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_date: string
          event_time?: string | null
          id?: string
          notes?: string | null
          organization_id?: string | null
          responsible?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_date?: string
          event_time?: string | null
          id?: string
          notes?: string | null
          organization_id?: string | null
          responsible?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_events_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          cancelled_at: string | null
          created_at: string
          email: string
          expires_at: string | null
          id: string
          invited_by: string | null
          job_title: string | null
          last_error: string | null
          name: string | null
          organization_id: string | null
          permissions: string[]
          role: Database["public"]["Enums"]["app_role"]
          send_count: number
          sent_at: string | null
          status: string
          team_member_id: string | null
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          cancelled_at?: string | null
          created_at?: string
          email: string
          expires_at?: string | null
          id?: string
          invited_by?: string | null
          job_title?: string | null
          last_error?: string | null
          name?: string | null
          organization_id?: string | null
          permissions?: string[]
          role?: Database["public"]["Enums"]["app_role"]
          send_count?: number
          sent_at?: string | null
          status?: string
          team_member_id?: string | null
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          cancelled_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string | null
          id?: string
          invited_by?: string | null
          job_title?: string | null
          last_error?: string | null
          name?: string | null
          organization_id?: string | null
          permissions?: string[]
          role?: Database["public"]["Enums"]["app_role"]
          send_count?: number
          sent_at?: string | null
          status?: string
          team_member_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_invites_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_invites_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_post_acks: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_post_acks_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "agency_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_posts: {
        Row: {
          content: string | null
          created_at: string
          created_by: string | null
          id: string
          kind: string
          organization_id: string | null
          pinned: boolean
          title: string
          updated_at: string
        }
        Insert: {
          content?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          organization_id?: string | null
          pinned?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          content?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          organization_id?: string | null
          pinned?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_posts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          accent_color: string | null
          agency_address: string | null
          agency_description: string | null
          agency_email: string | null
          agency_name: string | null
          agency_phone: string | null
          agency_site: string | null
          created_at: string
          default_base: string
          default_path: string
          default_theme: string
          favicon_url: string | null
          icon_url: string | null
          id: string
          invite_cliente_body: string | null
          invite_cliente_subject: string | null
          invite_colaborador_body: string | null
          invite_colaborador_subject: string | null
          like_defaults: Json
          loading_image_url: string | null
          logo_offset_x: number
          logo_offset_y: number
          logo_scale: number
          logo_secondary_url: string | null
          logo_url: string | null
          organization_id: string | null
          primary_color: string | null
          updated_at: string
        }
        Insert: {
          accent_color?: string | null
          agency_address?: string | null
          agency_description?: string | null
          agency_email?: string | null
          agency_name?: string | null
          agency_phone?: string | null
          agency_site?: string | null
          created_at?: string
          default_base?: string
          default_path?: string
          default_theme?: string
          favicon_url?: string | null
          icon_url?: string | null
          id?: string
          invite_cliente_body?: string | null
          invite_cliente_subject?: string | null
          invite_colaborador_body?: string | null
          invite_colaborador_subject?: string | null
          like_defaults?: Json
          loading_image_url?: string | null
          logo_offset_x?: number
          logo_offset_y?: number
          logo_scale?: number
          logo_secondary_url?: string | null
          logo_url?: string | null
          organization_id?: string | null
          primary_color?: string | null
          updated_at?: string
        }
        Update: {
          accent_color?: string | null
          agency_address?: string | null
          agency_description?: string | null
          agency_email?: string | null
          agency_name?: string | null
          agency_phone?: string | null
          agency_site?: string | null
          created_at?: string
          default_base?: string
          default_path?: string
          default_theme?: string
          favicon_url?: string | null
          icon_url?: string | null
          id?: string
          invite_cliente_body?: string | null
          invite_cliente_subject?: string | null
          invite_colaborador_body?: string | null
          invite_colaborador_subject?: string | null
          like_defaults?: Json
          loading_image_url?: string | null
          logo_offset_x?: number
          logo_offset_y?: number
          logo_scale?: number
          logo_secondary_url?: string | null
          logo_url?: string | null
          organization_id?: string | null
          primary_color?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      biblioteca_categorias: {
        Row: {
          brand_id: string
          color: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          order_index: number
          pilar_id: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          order_index?: number
          pilar_id: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          order_index?: number
          pilar_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "biblioteca_categorias_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "biblioteca_categorias_pilar_id_fkey"
            columns: ["pilar_id"]
            isOneToOne: false
            referencedRelation: "biblioteca_pilares"
            referencedColumns: ["id"]
          },
        ]
      }
      biblioteca_ideias: {
        Row: {
          attachments: Json
          brand_id: string
          campaign_id: string | null
          categoria_id: string | null
          created_at: string
          description: string | null
          due_date: string | null
          format: string | null
          id: string
          image_url: string | null
          initiative_id: string | null
          link: string | null
          notes: string | null
          order_index: number
          priority: string
          refs: Json
          responsible: string | null
          starred: boolean
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          attachments?: Json
          brand_id: string
          campaign_id?: string | null
          categoria_id?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          format?: string | null
          id?: string
          image_url?: string | null
          initiative_id?: string | null
          link?: string | null
          notes?: string | null
          order_index?: number
          priority?: string
          refs?: Json
          responsible?: string | null
          starred?: boolean
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          attachments?: Json
          brand_id?: string
          campaign_id?: string | null
          categoria_id?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          format?: string | null
          id?: string
          image_url?: string | null
          initiative_id?: string | null
          link?: string | null
          notes?: string | null
          order_index?: number
          priority?: string
          refs?: Json
          responsible?: string | null
          starred?: boolean
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "biblioteca_ideias_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "biblioteca_ideias_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "espaco360_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "biblioteca_ideias_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "biblioteca_categorias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "biblioteca_ideias_initiative_id_fkey"
            columns: ["initiative_id"]
            isOneToOne: false
            referencedRelation: "espaco360_initiatives"
            referencedColumns: ["id"]
          },
        ]
      }
      biblioteca_pilares: {
        Row: {
          brand_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          order_index: number
          updated_at: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          order_index?: number
          updated_at?: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          order_index?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "biblioteca_pilares_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_access_logs: {
        Row: {
          brand_id: string
          context: string | null
          created_at: string
          event: string
          id: string
          status: string
          user_email: string | null
          user_id: string | null
        }
        Insert: {
          brand_id: string
          context?: string | null
          created_at?: string
          event?: string
          id?: string
          status?: string
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          brand_id?: string
          context?: string | null
          created_at?: string
          event?: string
          id?: string
          status?: string
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brand_access_logs_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_access_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_home_sections: {
        Row: {
          brand_id: string
          created_at: string
          fields: Json
          id: string
          order_index: number
          section_key: string
          stage: string
          title: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          fields?: Json
          id?: string
          order_index?: number
          section_key: string
          stage: string
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          fields?: Json
          id?: string
          order_index?: number
          section_key?: string
          stage?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_home_sections_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_identity_channel_color_refs: {
        Row: {
          channel_id: string
          color_id: string
        }
        Insert: {
          channel_id: string
          color_id: string
        }
        Update: {
          channel_id?: string
          color_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_identity_channel_color_refs_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "brand_identity_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_identity_channel_color_refs_color_id_fkey"
            columns: ["color_id"]
            isOneToOne: false
            referencedRelation: "brand_identity_colors"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_identity_channels: {
        Row: {
          active: boolean
          brand_id: string
          created_at: string
          general_prompt: string | null
          id: string
          key: string
          name: string
          order_index: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          brand_id: string
          created_at?: string
          general_prompt?: string | null
          id?: string
          key: string
          name: string
          order_index?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          brand_id?: string
          created_at?: string
          general_prompt?: string | null
          id?: string
          key?: string
          name?: string
          order_index?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_identity_channels_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_identity_colors: {
        Row: {
          brand_id: string
          category: string
          channel_id: string | null
          cmyk: string | null
          created_at: string
          hex: string | null
          id: string
          name: string
          note: string | null
          order_index: number
          pantone: string | null
          rgb: string | null
          source: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          category?: string
          channel_id?: string | null
          cmyk?: string | null
          created_at?: string
          hex?: string | null
          id?: string
          name: string
          note?: string | null
          order_index?: number
          pantone?: string | null
          rgb?: string | null
          source?: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          category?: string
          channel_id?: string | null
          cmyk?: string | null
          created_at?: string
          hex?: string | null
          id?: string
          name?: string
          note?: string | null
          order_index?: number
          pantone?: string | null
          rgb?: string | null
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_identity_colors_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_identity_colors_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "brand_identity_channels"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_identity_master: {
        Row: {
          brand_id: string
          created_at: string
          general_rules: string | null
          graphic_elements: string | null
          icon_style: string | null
          manual_attachments: Json
          photo_direction: string | null
          typography: string | null
          updated_at: string
          visual_direction: string | null
        }
        Insert: {
          brand_id: string
          created_at?: string
          general_rules?: string | null
          graphic_elements?: string | null
          icon_style?: string | null
          manual_attachments?: Json
          photo_direction?: string | null
          typography?: string | null
          updated_at?: string
          visual_direction?: string | null
        }
        Update: {
          brand_id?: string
          created_at?: string
          general_rules?: string | null
          graphic_elements?: string | null
          icon_style?: string | null
          manual_attachments?: Json
          photo_direction?: string | null
          typography?: string | null
          updated_at?: string
          visual_direction?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brand_identity_master_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: true
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_identity_models: {
        Row: {
          attachments: Json
          carousel_cover_structure: string | null
          carousel_cta: string | null
          carousel_final_page: string | null
          carousel_forbidden_elements: string | null
          carousel_hierarchy: string | null
          carousel_page_count: string | null
          carousel_pages_structure: string | null
          carousel_required_elements: string | null
          carousel_text_treatment: string | null
          carousel_title_treatment: string | null
          category: string | null
          channel_id: string
          created_at: string
          description: string | null
          format: string | null
          id: string
          name: string
          naming_pattern: string | null
          objective: string | null
          order_index: number
          preset_id: string | null
          prompt: string | null
          status: string
          structure: string | null
          updated_at: string
          visual_direction: string | null
        }
        Insert: {
          attachments?: Json
          carousel_cover_structure?: string | null
          carousel_cta?: string | null
          carousel_final_page?: string | null
          carousel_forbidden_elements?: string | null
          carousel_hierarchy?: string | null
          carousel_page_count?: string | null
          carousel_pages_structure?: string | null
          carousel_required_elements?: string | null
          carousel_text_treatment?: string | null
          carousel_title_treatment?: string | null
          category?: string | null
          channel_id: string
          created_at?: string
          description?: string | null
          format?: string | null
          id?: string
          name: string
          naming_pattern?: string | null
          objective?: string | null
          order_index?: number
          preset_id?: string | null
          prompt?: string | null
          status?: string
          structure?: string | null
          updated_at?: string
          visual_direction?: string | null
        }
        Update: {
          attachments?: Json
          carousel_cover_structure?: string | null
          carousel_cta?: string | null
          carousel_final_page?: string | null
          carousel_forbidden_elements?: string | null
          carousel_hierarchy?: string | null
          carousel_page_count?: string | null
          carousel_pages_structure?: string | null
          carousel_required_elements?: string | null
          carousel_text_treatment?: string | null
          carousel_title_treatment?: string | null
          category?: string | null
          channel_id?: string
          created_at?: string
          description?: string | null
          format?: string | null
          id?: string
          name?: string
          naming_pattern?: string | null
          objective?: string | null
          order_index?: number
          preset_id?: string | null
          prompt?: string | null
          status?: string
          structure?: string | null
          updated_at?: string
          visual_direction?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brand_identity_models_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "brand_identity_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_identity_models_preset_id_fkey"
            columns: ["preset_id"]
            isOneToOne: false
            referencedRelation: "brand_identity_presets"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_identity_presets: {
        Row: {
          active: boolean
          attachments: Json
          channel_id: string
          composition_rules: string | null
          created_at: string
          dimension: string | null
          format: string | null
          graphic_elements: string | null
          hierarchy: string | null
          id: string
          image_treatment: string | null
          logo_position: string | null
          margins: string | null
          name: string
          notes: string | null
          order_index: number
          safe_area: string | null
          text_sizes: string | null
          typography: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          attachments?: Json
          channel_id: string
          composition_rules?: string | null
          created_at?: string
          dimension?: string | null
          format?: string | null
          graphic_elements?: string | null
          hierarchy?: string | null
          id?: string
          image_treatment?: string | null
          logo_position?: string | null
          margins?: string | null
          name: string
          notes?: string | null
          order_index?: number
          safe_area?: string | null
          text_sizes?: string | null
          typography?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          attachments?: Json
          channel_id?: string
          composition_rules?: string | null
          created_at?: string
          dimension?: string | null
          format?: string | null
          graphic_elements?: string | null
          hierarchy?: string | null
          id?: string
          image_treatment?: string | null
          logo_position?: string | null
          margins?: string | null
          name?: string
          notes?: string | null
          order_index?: number
          safe_area?: string | null
          text_sizes?: string | null
          typography?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_identity_presets_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "brand_identity_channels"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_invites: {
        Row: {
          accepted_at: string | null
          brand_id: string
          created_at: string
          email: string
          id: string
          invited_by: string | null
          is_admin: boolean
          member_role: string
          name: string | null
          organization_id: string | null
          permissions: string[]
          status: string
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          brand_id: string
          created_at?: string
          email: string
          id?: string
          invited_by?: string | null
          is_admin?: boolean
          member_role?: string
          name?: string | null
          organization_id?: string | null
          permissions?: string[]
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          brand_id?: string
          created_at?: string
          email?: string
          id?: string
          invited_by?: string | null
          is_admin?: boolean
          member_role?: string
          name?: string | null
          organization_id?: string | null
          permissions?: string[]
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_invites_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_invites_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_invites_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_maps: {
        Row: {
          archived: boolean
          brand_id: string
          created_at: string
          description: string
          document: Json
          id: string
          title: string
          updated_at: string
          version: number
          visibility: string
        }
        Insert: {
          archived?: boolean
          brand_id: string
          created_at?: string
          description?: string
          document?: Json
          id?: string
          title: string
          updated_at?: string
          version?: number
          visibility?: string
        }
        Update: {
          archived?: boolean
          brand_id?: string
          created_at?: string
          description?: string
          document?: Json
          id?: string
          title?: string
          updated_at?: string
          version?: number
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_maps_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_members: {
        Row: {
          brand_id: string
          created_at: string
          is_admin: boolean
          member_role: string
          permissions: string[]
          user_id: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          is_admin?: boolean
          member_role?: string
          permissions?: string[]
          user_id: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          is_admin?: boolean
          member_role?: string
          permissions?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_members_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_plan_documents: {
        Row: {
          brand_id: string
          document: Json
          published_at: string | null
          updated_at: string
          version: number
        }
        Insert: {
          brand_id: string
          document: Json
          published_at?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          brand_id?: string
          document?: Json
          published_at?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "brand_plan_documents_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: true
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_plan_events: {
        Row: {
          author_id: string
          author_name: string
          body: string
          brand_id: string
          created_at: string
          id: string
          kind: string
          section_id: string | null
        }
        Insert: {
          author_id?: string
          author_name: string
          body: string
          brand_id: string
          created_at?: string
          id?: string
          kind: string
          section_id?: string | null
        }
        Update: {
          author_id?: string
          author_name?: string
          body?: string
          brand_id?: string
          created_at?: string
          id?: string
          kind?: string
          section_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brand_plan_events_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_plan_publications: {
        Row: {
          brand_id: string
          document: Json
          published_at: string
          updated_at: string
          version: number
        }
        Insert: {
          brand_id: string
          document: Json
          published_at?: string
          updated_at?: string
          version: number
        }
        Update: {
          brand_id?: string
          document?: Json
          published_at?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "brand_plan_publications_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: true
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_section_comments: {
        Row: {
          author_id: string | null
          author_name: string | null
          body: string
          brand_id: string
          created_at: string
          id: string
          section_id: string
        }
        Insert: {
          author_id?: string | null
          author_name?: string | null
          body: string
          brand_id: string
          created_at?: string
          id?: string
          section_id: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          body?: string
          brand_id?: string
          created_at?: string
          id?: string
          section_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_section_comments_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_section_comments_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "brand_home_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_section_versions: {
        Row: {
          after_value: string | null
          author_id: string | null
          author_name: string | null
          before_value: string | null
          brand_id: string
          created_at: string
          field_key: string
          field_label: string | null
          id: string
          section_id: string
        }
        Insert: {
          after_value?: string | null
          author_id?: string | null
          author_name?: string | null
          before_value?: string | null
          brand_id: string
          created_at?: string
          field_key: string
          field_label?: string | null
          id?: string
          section_id: string
        }
        Update: {
          after_value?: string | null
          author_id?: string | null
          author_name?: string | null
          before_value?: string | null
          brand_id?: string
          created_at?: string
          field_key?: string
          field_label?: string | null
          id?: string
          section_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_section_versions_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_section_versions_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "brand_home_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_workflow_settings: {
        Row: {
          brand_id: string
          client_hidden: string[]
          coverage_until: string | null
          reviewer_id: string | null
          visible_sections: string[]
          welcome: string
        }
        Insert: {
          brand_id: string
          client_hidden?: string[]
          coverage_until?: string | null
          reviewer_id?: string | null
          visible_sections?: string[]
          welcome?: string
        }
        Update: {
          brand_id?: string
          client_hidden?: string[]
          coverage_until?: string | null
          reviewer_id?: string | null
          visible_sections?: string[]
          welcome?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_workflow_settings_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: true
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_workflow_settings_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brands: {
        Row: {
          accent_color: string | null
          avatar_url: string | null
          contact_email: string | null
          contact_name: string | null
          contract_type: string | null
          cover_frame: Json | null
          cover_url: string | null
          created_at: string
          description: string | null
          favicon_url: string | null
          id: string
          is_example: boolean
          logo_frame: Json | null
          logo_url: string | null
          modules: Json
          name: string
          notes: string | null
          organization_id: string | null
          plan_kind: string
          primary_color: string | null
          segment: string | null
          slug: string
          status: string
          suggested_palettes: Json | null
          updated_at: string
          workspace_client_id: string | null
          workspace_connected: boolean
          workspace_url: string | null
        }
        Insert: {
          accent_color?: string | null
          avatar_url?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contract_type?: string | null
          cover_frame?: Json | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          favicon_url?: string | null
          id?: string
          is_example?: boolean
          logo_frame?: Json | null
          logo_url?: string | null
          modules?: Json
          name: string
          notes?: string | null
          organization_id?: string | null
          plan_kind?: string
          primary_color?: string | null
          segment?: string | null
          slug: string
          status?: string
          suggested_palettes?: Json | null
          updated_at?: string
          workspace_client_id?: string | null
          workspace_connected?: boolean
          workspace_url?: string | null
        }
        Update: {
          accent_color?: string | null
          avatar_url?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contract_type?: string | null
          cover_frame?: Json | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          favicon_url?: string | null
          id?: string
          is_example?: boolean
          logo_frame?: Json | null
          logo_url?: string | null
          modules?: Json
          name?: string
          notes?: string | null
          organization_id?: string | null
          plan_kind?: string
          primary_color?: string | null
          segment?: string | null
          slug?: string
          status?: string
          suggested_palettes?: Json | null
          updated_at?: string
          workspace_client_id?: string | null
          workspace_connected?: boolean
          workspace_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brands_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_dates: {
        Row: {
          brand_id: string | null
          created_at: string
          day: number
          id: string
          kind: string
          month: number
          notes: string | null
          organization_id: string | null
          span: string
          title: string
          updated_at: string
          year: number | null
        }
        Insert: {
          brand_id?: string | null
          created_at?: string
          day: number
          id?: string
          kind?: string
          month: number
          notes?: string | null
          organization_id?: string | null
          span?: string
          title: string
          updated_at?: string
          year?: number | null
        }
        Update: {
          brand_id?: string | null
          created_at?: string
          day?: number
          id?: string
          kind?: string
          month?: number
          notes?: string | null
          organization_id?: string | null
          span?: string
          title?: string
          updated_at?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "calendar_dates_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_dates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_entries: {
        Row: {
          brand_id: string
          briefing: string | null
          campaign_id: string | null
          caption: string | null
          channel: string | null
          checklist: Json
          color: string | null
          created_at: string
          created_by: string | null
          cta: string | null
          end_date: string | null
          files: Json
          format: string | null
          hashtags: string | null
          id: string
          kind: string
          like_item_id: string | null
          notes: string | null
          organization_id: string | null
          owner_id: string | null
          owner_name: string | null
          position: number
          start_date: string
          status: string
          time: string | null
          title: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          briefing?: string | null
          campaign_id?: string | null
          caption?: string | null
          channel?: string | null
          checklist?: Json
          color?: string | null
          created_at?: string
          created_by?: string | null
          cta?: string | null
          end_date?: string | null
          files?: Json
          format?: string | null
          hashtags?: string | null
          id?: string
          kind: string
          like_item_id?: string | null
          notes?: string | null
          organization_id?: string | null
          owner_id?: string | null
          owner_name?: string | null
          position?: number
          start_date: string
          status?: string
          time?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          briefing?: string | null
          campaign_id?: string | null
          caption?: string | null
          channel?: string | null
          checklist?: Json
          color?: string | null
          created_at?: string
          created_by?: string | null
          cta?: string | null
          end_date?: string | null
          files?: Json
          format?: string | null
          hashtags?: string | null
          id?: string
          kind?: string
          like_item_id?: string | null
          notes?: string | null
          organization_id?: string | null
          owner_id?: string | null
          owner_name?: string | null
          position?: number
          start_date?: string
          status?: string
          time?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_entries_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_entries_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "calendar_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_entries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_entries_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_months: {
        Row: {
          brand_id: string
          created_at: string
          goal: string | null
          id: string
          month: string
          notes: string | null
          organization_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sent_at: string | null
          sent_by: string | null
          status: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          goal?: string | null
          id?: string
          month: string
          notes?: string | null
          organization_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sent_at?: string | null
          sent_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          goal?: string | null
          id?: string
          month?: string
          notes?: string | null
          organization_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sent_at?: string | null
          sent_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_months_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_months_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_months_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_months_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_settings: {
        Row: {
          birthday: string | null
          birthday_span: string
          brand_id: string | null
          disabled_keys: string[]
          id: string
          organization_id: string | null
          segments: string[]
          show_commercial: boolean
          show_holidays: boolean
          updated_at: string
        }
        Insert: {
          birthday?: string | null
          birthday_span?: string
          brand_id?: string | null
          disabled_keys?: string[]
          id?: string
          organization_id?: string | null
          segments?: string[]
          show_commercial?: boolean
          show_holidays?: boolean
          updated_at?: string
        }
        Update: {
          birthday?: string | null
          birthday_span?: string
          brand_id?: string | null
          disabled_keys?: string[]
          id?: string
          organization_id?: string | null
          segments?: string[]
          show_commercial?: boolean
          show_holidays?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_settings_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      client_note_comments: {
        Row: {
          body: string
          brand_id: string
          created_at: string
          created_by: string | null
          id: string
          note_id: string
        }
        Insert: {
          body: string
          brand_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          note_id: string
        }
        Update: {
          body?: string
          brand_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          note_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_note_comments_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_note_comments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_note_comments_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "client_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      client_notes: {
        Row: {
          body: string | null
          brand_id: string
          created_at: string
          created_by: string | null
          format: string
          id: string
          items: Json
          kind: string
          pinned: boolean
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          body?: string | null
          brand_id: string
          created_at?: string
          created_by?: string | null
          format?: string
          id?: string
          items?: Json
          kind?: string
          pinned?: boolean
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string | null
          brand_id?: string
          created_at?: string
          created_by?: string | null
          format?: string
          id?: string
          items?: Json
          kind?: string
          pinned?: boolean
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_notes_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_notes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      content_schedule: {
        Row: {
          brand_id: string
          collab_brand_ids: string[]
          created_at: string
          created_by: string | null
          day: string
          event_time: string | null
          id: string
          kind: string
          line: string
          note: string | null
          position: number
          status: string
          task_id: string | null
          updated_at: string
        }
        Insert: {
          brand_id: string
          collab_brand_ids?: string[]
          created_at?: string
          created_by?: string | null
          day: string
          event_time?: string | null
          id?: string
          kind: string
          line?: string
          note?: string | null
          position?: number
          status?: string
          task_id?: string | null
          updated_at?: string
        }
        Update: {
          brand_id?: string
          collab_brand_ids?: string[]
          created_at?: string
          created_by?: string | null
          day?: string
          event_time?: string | null
          id?: string
          kind?: string
          line?: string
          note?: string | null
          position?: number
          status?: string
          task_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_schedule_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_schedule_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_schedule_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "workspace_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      content_schedule_lines: {
        Row: {
          brand_id: string
          created_at: string
          id: string
          name: string
          position: number
        }
        Insert: {
          brand_id: string
          created_at?: string
          id?: string
          name: string
          position?: number
        }
        Update: {
          brand_id?: string
          created_at?: string
          id?: string
          name?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "content_schedule_lines_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      content_schedule_order: {
        Row: {
          brand_id: string
          position: number
          updated_at: string
        }
        Insert: {
          brand_id: string
          position?: number
          updated_at?: string
        }
        Update: {
          brand_id?: string
          position?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_schedule_order_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: true
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      conteudos: {
        Row: {
          attachments: Json
          brand_id: string
          briefing: string | null
          campaign_id: string | null
          canal: string | null
          created_at: string
          cta: string | null
          formato: string | null
          id: string
          ideia_id: string | null
          image_url: string | null
          legenda: string | null
          notes: string | null
          publish_date: string | null
          published_link: string | null
          responsible: string | null
          roteiro: string | null
          status: string
          task_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          attachments?: Json
          brand_id: string
          briefing?: string | null
          campaign_id?: string | null
          canal?: string | null
          created_at?: string
          cta?: string | null
          formato?: string | null
          id?: string
          ideia_id?: string | null
          image_url?: string | null
          legenda?: string | null
          notes?: string | null
          publish_date?: string | null
          published_link?: string | null
          responsible?: string | null
          roteiro?: string | null
          status?: string
          task_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          attachments?: Json
          brand_id?: string
          briefing?: string | null
          campaign_id?: string | null
          canal?: string | null
          created_at?: string
          cta?: string | null
          formato?: string | null
          id?: string
          ideia_id?: string | null
          image_url?: string | null
          legenda?: string | null
          notes?: string | null
          publish_date?: string | null
          published_link?: string | null
          responsible?: string | null
          roteiro?: string | null
          status?: string
          task_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conteudos_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conteudos_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "espaco360_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conteudos_ideia_id_fkey"
            columns: ["ideia_id"]
            isOneToOne: false
            referencedRelation: "biblioteca_ideias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conteudos_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "espaco360_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      deliveries: {
        Row: {
          brand_id: string
          campaign_id: string | null
          created_at: string
          delivered_at: string | null
          delivery_type: string | null
          description: string | null
          due_date: string | null
          file_url: string | null
          id: string
          status: string
          task_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          campaign_id?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_type?: string | null
          description?: string | null
          due_date?: string | null
          file_url?: string | null
          id?: string
          status?: string
          task_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          campaign_id?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_type?: string | null
          description?: string | null
          due_date?: string | null
          file_url?: string | null
          id?: string
          status?: string
          task_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deliveries_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "espaco360_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "espaco360_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      espaco360_calendar_events: {
        Row: {
          brand_id: string
          campaign_id: string | null
          created_at: string
          delivery_date: string | null
          delivery_title: string | null
          description: string | null
          end_time: string | null
          event_date: string
          event_type: string
          id: string
          like_item_id: string | null
          responsible: string | null
          start_time: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          campaign_id?: string | null
          created_at?: string
          delivery_date?: string | null
          delivery_title?: string | null
          description?: string | null
          end_time?: string | null
          event_date: string
          event_type?: string
          id?: string
          like_item_id?: string | null
          responsible?: string | null
          start_time?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          campaign_id?: string | null
          created_at?: string
          delivery_date?: string | null
          delivery_title?: string | null
          description?: string | null
          end_time?: string | null
          event_date?: string
          event_type?: string
          id?: string
          like_item_id?: string | null
          responsible?: string | null
          start_time?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "espaco360_calendar_events_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "espaco360_calendar_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "espaco360_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "espaco360_calendar_events_like_item_id_fkey"
            columns: ["like_item_id"]
            isOneToOne: false
            referencedRelation: "like_items"
            referencedColumns: ["id"]
          },
        ]
      }
      espaco360_campaigns: {
        Row: {
          brand_id: string
          channels: string[]
          context: string | null
          created_at: string
          description: string | null
          end_date: string | null
          id: string
          initiative_id: string | null
          learnings: Json
          materials: Json
          message: string | null
          objective_id: string | null
          offer: string | null
          opportunity: string | null
          priority: string
          products: string | null
          quarter: string | null
          responsible: string | null
          stage: string
          start_date: string | null
          status: string
          target_audience: string | null
          title: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          channels?: string[]
          context?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          initiative_id?: string | null
          learnings?: Json
          materials?: Json
          message?: string | null
          objective_id?: string | null
          offer?: string | null
          opportunity?: string | null
          priority?: string
          products?: string | null
          quarter?: string | null
          responsible?: string | null
          stage?: string
          start_date?: string | null
          status?: string
          target_audience?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          channels?: string[]
          context?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          initiative_id?: string | null
          learnings?: Json
          materials?: Json
          message?: string | null
          objective_id?: string | null
          offer?: string | null
          opportunity?: string | null
          priority?: string
          products?: string | null
          quarter?: string | null
          responsible?: string | null
          stage?: string
          start_date?: string | null
          status?: string
          target_audience?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "espaco360_campaigns_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "espaco360_campaigns_initiative_id_fkey"
            columns: ["initiative_id"]
            isOneToOne: false
            referencedRelation: "espaco360_initiatives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "espaco360_campaigns_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "objectives"
            referencedColumns: ["id"]
          },
        ]
      }
      espaco360_channels: {
        Row: {
          brand_id: string
          channel_type: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          order_index: number
          status: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          channel_type?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          order_index?: number
          status?: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          channel_type?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          order_index?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "espaco360_channels_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      espaco360_initiatives: {
        Row: {
          brand_id: string
          created_at: string
          description: string | null
          id: string
          objective_id: string | null
          order_index: number
          priority: string
          semester: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          description?: string | null
          id?: string
          objective_id?: string | null
          order_index?: number
          priority?: string
          semester?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          description?: string | null
          id?: string
          objective_id?: string | null
          order_index?: number
          priority?: string
          semester?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "espaco360_initiatives_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "espaco360_initiatives_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "objectives"
            referencedColumns: ["id"]
          },
        ]
      }
      espaco360_meeting_tasks: {
        Row: {
          assignee: string | null
          brand_id: string
          created_at: string
          description: string
          due_date: string | null
          id: string
          meeting_id: string
          status: string
        }
        Insert: {
          assignee?: string | null
          brand_id: string
          created_at?: string
          description: string
          due_date?: string | null
          id?: string
          meeting_id: string
          status?: string
        }
        Update: {
          assignee?: string | null
          brand_id?: string
          created_at?: string
          description?: string
          due_date?: string | null
          id?: string
          meeting_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "espaco360_meeting_tasks_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "espaco360_meeting_tasks_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "espaco360_meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      espaco360_meetings: {
        Row: {
          brand_id: string
          created_at: string
          id: string
          meeting_date: string
          notes: string | null
          participants: Json
          title: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          id?: string
          meeting_date: string
          notes?: string | null
          participants?: Json
          title: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          id?: string
          meeting_date?: string
          notes?: string | null
          participants?: Json
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "espaco360_meetings_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      espaco360_monthly_tracking: {
        Row: {
          brand_id: string
          created_at: string
          decisoes_tomadas: string | null
          id: string
          insights: string | null
          month_ref: string
          ponto_atencao: string | null
          resultados_internos: string | null
          updated_at: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          decisoes_tomadas?: string | null
          id?: string
          insights?: string | null
          month_ref: string
          ponto_atencao?: string | null
          resultados_internos?: string | null
          updated_at?: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          decisoes_tomadas?: string | null
          id?: string
          insights?: string | null
          month_ref?: string
          ponto_atencao?: string | null
          resultados_internos?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "espaco360_monthly_tracking_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      espaco360_notes: {
        Row: {
          brand_id: string
          content: string | null
          created_at: string
          created_by: string | null
          id: string
          kind: string
          note_date: string | null
          pinned: boolean
          title: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          content?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          note_date?: string | null
          pinned?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          content?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          note_date?: string | null
          pinned?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "espaco360_notes_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "espaco360_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      espaco360_tasks: {
        Row: {
          assignee_id: string | null
          brand_id: string
          campaign_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          initiative_id: string | null
          is_required: boolean
          owner_scope: string
          priority: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          assignee_id?: string | null
          brand_id: string
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          initiative_id?: string | null
          is_required?: boolean
          owner_scope?: string
          priority?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          brand_id?: string
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          initiative_id?: string | null
          is_required?: boolean
          owner_scope?: string
          priority?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "espaco360_tasks_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "espaco360_tasks_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "espaco360_tasks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "espaco360_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "espaco360_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "espaco360_tasks_initiative_id_fkey"
            columns: ["initiative_id"]
            isOneToOne: false
            referencedRelation: "espaco360_initiatives"
            referencedColumns: ["id"]
          },
        ]
      }
      kpis: {
        Row: {
          brand_id: string
          campaign_id: string | null
          created_at: string
          id: string
          name: string
          objective_id: string | null
          period_label: string | null
          responsible: string | null
          source: string
          target_value: number | null
          unit: string | null
          updated_at: string
          value: number
        }
        Insert: {
          brand_id: string
          campaign_id?: string | null
          created_at?: string
          id?: string
          name: string
          objective_id?: string | null
          period_label?: string | null
          responsible?: string | null
          source?: string
          target_value?: number | null
          unit?: string | null
          updated_at?: string
          value?: number
        }
        Update: {
          brand_id?: string
          campaign_id?: string | null
          created_at?: string
          id?: string
          name?: string
          objective_id?: string | null
          period_label?: string | null
          responsible?: string | null
          source?: string
          target_value?: number | null
          unit?: string | null
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "kpis_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kpis_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "espaco360_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kpis_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "objectives"
            referencedColumns: ["id"]
          },
        ]
      }
      like_activity: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          brand_id: string
          created_at: string
          event: string
          id: string
          item_id: string | null
          payload: Json
          round_id: string | null
        }
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          brand_id: string
          created_at?: string
          event: string
          id?: string
          item_id?: string | null
          payload?: Json
          round_id?: string | null
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          brand_id?: string
          created_at?: string
          event?: string
          id?: string
          item_id?: string | null
          payload?: Json
          round_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "like_activity_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_activity_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "like_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_activity_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "like_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      like_approvers: {
        Row: {
          brand_id: string
          created_at: string
          id: string
          order_index: number
          role: string
          user_id: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          id?: string
          order_index?: number
          role?: string
          user_id: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          id?: string
          order_index?: number
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "like_approvers_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      like_comments: {
        Row: {
          anchor: Json | null
          author_id: string | null
          author_kind: string
          author_name: string | null
          body: string
          brand_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          guest_email: string | null
          id: string
          internal: boolean
          item_id: string
          mentions: string[]
          parent_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          version_id: string | null
        }
        Insert: {
          anchor?: Json | null
          author_id?: string | null
          author_kind?: string
          author_name?: string | null
          body: string
          brand_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          guest_email?: string | null
          id?: string
          internal?: boolean
          item_id: string
          mentions?: string[]
          parent_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          version_id?: string | null
        }
        Update: {
          anchor?: Json | null
          author_id?: string | null
          author_kind?: string
          author_name?: string | null
          body?: string
          brand_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          guest_email?: string | null
          id?: string
          internal?: boolean
          item_id?: string
          mentions?: string[]
          parent_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          version_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "like_comments_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_comments_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "like_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "like_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_comments_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "like_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      like_decisions: {
        Row: {
          brand_id: string
          created_at: string
          decided_by: string | null
          decider_kind: string
          decider_name: string | null
          decision: string
          guest_email: string | null
          id: string
          item_id: string
          justification: string | null
          note: string | null
          phrases: string[]
          prior_state: Json | null
          undoes: string | null
          version_id: string
          via: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          decided_by?: string | null
          decider_kind?: string
          decider_name?: string | null
          decision: string
          guest_email?: string | null
          id?: string
          item_id: string
          justification?: string | null
          note?: string | null
          phrases?: string[]
          prior_state?: Json | null
          undoes?: string | null
          version_id: string
          via?: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          decided_by?: string | null
          decider_kind?: string
          decider_name?: string | null
          decision?: string
          guest_email?: string | null
          id?: string
          item_id?: string
          justification?: string | null
          note?: string | null
          phrases?: string[]
          prior_state?: Json | null
          undoes?: string | null
          version_id?: string
          via?: string
        }
        Relationships: [
          {
            foreignKeyName: "like_decisions_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_decisions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "like_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_decisions_undoes_fkey"
            columns: ["undoes"]
            isOneToOne: false
            referencedRelation: "like_decisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_decisions_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "like_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      like_items: {
        Row: {
          brand_id: string
          campaign_id: string | null
          channel_id: string | null
          conteudo_id: string | null
          cover_tone: string | null
          created_at: string
          created_by: string | null
          current_version_id: string | null
          decided_at: string | null
          due_at: string | null
          front_id: string | null
          id: string
          is_example: boolean
          kind: string
          order_index: number
          organization_id: string | null
          preset_id: string | null
          priority: string
          publish_at: string | null
          published_link: string | null
          round_id: string | null
          sent_at: string | null
          solicitacao_id: string | null
          status: string
          task_id: string | null
          title: string
          updated_at: string
          work_order_id: string | null
        }
        Insert: {
          brand_id: string
          campaign_id?: string | null
          channel_id?: string | null
          conteudo_id?: string | null
          cover_tone?: string | null
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          decided_at?: string | null
          due_at?: string | null
          front_id?: string | null
          id?: string
          is_example?: boolean
          kind?: string
          order_index?: number
          organization_id?: string | null
          preset_id?: string | null
          priority?: string
          publish_at?: string | null
          published_link?: string | null
          round_id?: string | null
          sent_at?: string | null
          solicitacao_id?: string | null
          status?: string
          task_id?: string | null
          title: string
          updated_at?: string
          work_order_id?: string | null
        }
        Update: {
          brand_id?: string
          campaign_id?: string | null
          channel_id?: string | null
          conteudo_id?: string | null
          cover_tone?: string | null
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          decided_at?: string | null
          due_at?: string | null
          front_id?: string | null
          id?: string
          is_example?: boolean
          kind?: string
          order_index?: number
          organization_id?: string | null
          preset_id?: string | null
          priority?: string
          publish_at?: string | null
          published_link?: string | null
          round_id?: string | null
          sent_at?: string | null
          solicitacao_id?: string | null
          status?: string
          task_id?: string | null
          title?: string
          updated_at?: string
          work_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "like_items_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_items_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "espaco360_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_items_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "brand_identity_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_items_conteudo_id_fkey"
            columns: ["conteudo_id"]
            isOneToOne: false
            referencedRelation: "conteudos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_items_current_version_fk"
            columns: ["current_version_id"]
            isOneToOne: false
            referencedRelation: "like_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_items_front_id_fkey"
            columns: ["front_id"]
            isOneToOne: false
            referencedRelation: "workspace_fronts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_items_preset_id_fkey"
            columns: ["preset_id"]
            isOneToOne: false
            referencedRelation: "brand_identity_presets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_items_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "like_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_items_solicitacao_id_fkey"
            columns: ["solicitacao_id"]
            isOneToOne: false
            referencedRelation: "solicitacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_items_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "workspace_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_items_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "workspace_work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      like_link_codes: {
        Row: {
          attempts: number
          code_hash: string
          created_at: string
          email: string
          expires_at: string
          id: string
          link_id: string
          sent_at: string | null
          verified_at: string | null
        }
        Insert: {
          attempts?: number
          code_hash: string
          created_at?: string
          email: string
          expires_at: string
          id?: string
          link_id: string
          sent_at?: string | null
          verified_at?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          link_id?: string
          sent_at?: string | null
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "like_link_codes_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "like_share_links"
            referencedColumns: ["id"]
          },
        ]
      }
      like_rounds: {
        Row: {
          brand_id: string
          campaign_id: string | null
          created_at: string
          created_by: string | null
          due_at: string | null
          front_id: string | null
          id: string
          is_example: boolean
          message: string | null
          organization_id: string | null
          period_end: string | null
          period_start: string | null
          sent_at: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          due_at?: string | null
          front_id?: string | null
          id?: string
          is_example?: boolean
          message?: string | null
          organization_id?: string | null
          period_end?: string | null
          period_start?: string | null
          sent_at?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          due_at?: string | null
          front_id?: string | null
          id?: string
          is_example?: boolean
          message?: string | null
          organization_id?: string | null
          period_end?: string | null
          period_start?: string | null
          sent_at?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "like_rounds_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_rounds_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "espaco360_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_rounds_front_id_fkey"
            columns: ["front_id"]
            isOneToOne: false
            referencedRelation: "workspace_fronts"
            referencedColumns: ["id"]
          },
        ]
      }
      like_settings: {
        Row: {
          allow_download: boolean
          allow_share_links: boolean
          brand_id: string
          decision_days: number
          drive_folder_url: string | null
          remind_before: boolean
          remind_late: boolean
          remind_on_day: boolean
          require_comment_on_adjust: boolean
          rule: string
          timezone: string
          updated_at: string
          watermark: boolean
        }
        Insert: {
          allow_download?: boolean
          allow_share_links?: boolean
          brand_id: string
          decision_days?: number
          drive_folder_url?: string | null
          remind_before?: boolean
          remind_late?: boolean
          remind_on_day?: boolean
          require_comment_on_adjust?: boolean
          rule?: string
          timezone?: string
          updated_at?: string
          watermark?: boolean
        }
        Update: {
          allow_download?: boolean
          allow_share_links?: boolean
          brand_id?: string
          decision_days?: number
          drive_folder_url?: string | null
          remind_before?: boolean
          remind_late?: boolean
          remind_on_day?: boolean
          require_comment_on_adjust?: boolean
          rule?: string
          timezone?: string
          updated_at?: string
          watermark?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "like_settings_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: true
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      like_share_links: {
        Row: {
          brand_id: string
          can_comment: boolean
          can_decide: boolean
          can_view: boolean
          created_at: string
          created_by: string | null
          email: string | null
          expires_at: string
          failed_attempts: number
          id: string
          item_id: string | null
          label: string | null
          last_used_at: string | null
          revoked_at: string | null
          round_id: string | null
          token_hash: string
          uses: number
        }
        Insert: {
          brand_id: string
          can_comment?: boolean
          can_decide?: boolean
          can_view?: boolean
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at: string
          failed_attempts?: number
          id?: string
          item_id?: string | null
          label?: string | null
          last_used_at?: string | null
          revoked_at?: string | null
          round_id?: string | null
          token_hash: string
          uses?: number
        }
        Update: {
          brand_id?: string
          can_comment?: boolean
          can_decide?: boolean
          can_view?: boolean
          created_at?: string
          created_by?: string | null
          email?: string | null
          expires_at?: string
          failed_attempts?: number
          id?: string
          item_id?: string | null
          label?: string | null
          last_used_at?: string | null
          revoked_at?: string | null
          round_id?: string | null
          token_hash?: string
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "like_share_links_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_share_links_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "like_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_share_links_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "like_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      like_versions: {
        Row: {
          assets: Json
          brand_id: string
          caption: string | null
          changes_note: string | null
          created_at: string
          created_by: string | null
          cta: string | null
          hashtags: string | null
          id: string
          item_id: string
          number: number
          script: Json
          sent: boolean
          text_body: string | null
        }
        Insert: {
          assets?: Json
          brand_id: string
          caption?: string | null
          changes_note?: string | null
          created_at?: string
          created_by?: string | null
          cta?: string | null
          hashtags?: string | null
          id?: string
          item_id: string
          number: number
          script?: Json
          sent?: boolean
          text_body?: string | null
        }
        Update: {
          assets?: Json
          brand_id?: string
          caption?: string | null
          changes_note?: string | null
          created_at?: string
          created_by?: string | null
          cta?: string | null
          hashtags?: string | null
          id?: string
          item_id?: string
          number?: number
          script?: Json
          sent?: boolean
          text_body?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "like_versions_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_versions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "like_items"
            referencedColumns: ["id"]
          },
        ]
      }
      like_views: {
        Row: {
          brand_id: string
          first_seen_at: string
          item_id: string
          last_seen_at: string
          user_id: string
          version_id: string
        }
        Insert: {
          brand_id: string
          first_seen_at?: string
          item_id: string
          last_seen_at?: string
          user_id?: string
          version_id: string
        }
        Update: {
          brand_id?: string
          first_seen_at?: string
          item_id?: string
          last_seen_at?: string
          user_id?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "like_views_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_views_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "like_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_views_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "like_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_deliverables: {
        Row: {
          agreed_at: string | null
          brand_id: string
          created_at: string
          created_by: string | null
          done_at: string | null
          done_by: string | null
          due_date: string | null
          id: string
          kind: string
          month: string
          owner_id: string | null
          period_end: string | null
          period_start: string | null
          position: number
          title: string
          updated_at: string
          work_order_id: string | null
        }
        Insert: {
          agreed_at?: string | null
          brand_id: string
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          done_by?: string | null
          due_date?: string | null
          id?: string
          kind?: string
          month: string
          owner_id?: string | null
          period_end?: string | null
          period_start?: string | null
          position?: number
          title: string
          updated_at?: string
          work_order_id?: string | null
        }
        Update: {
          agreed_at?: string | null
          brand_id?: string
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          done_by?: string | null
          due_date?: string | null
          id?: string
          kind?: string
          month?: string
          owner_id?: string | null
          period_end?: string | null
          period_start?: string | null
          position?: number
          title?: string
          updated_at?: string
          work_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "monthly_deliverables_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_deliverables_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_deliverables_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_deliverables_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_deliverables_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "workspace_work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_prefs: {
        Row: {
          daily_digest: boolean
          email: boolean
          events: Json
          in_app: boolean
          quiet_end: string | null
          quiet_start: string | null
          timezone: string
          updated_at: string
          user_id: string
        }
        Insert: {
          daily_digest?: boolean
          email?: boolean
          events?: Json
          in_app?: boolean
          quiet_end?: string | null
          quiet_start?: string | null
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          daily_digest?: boolean
          email?: boolean
          events?: Json
          in_app?: boolean
          quiet_end?: string | null
          quiet_start?: string | null
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          brand_id: string | null
          created_at: string
          dedupe_key: string | null
          email_status: string
          id: string
          kind: string
          link: string | null
          payload: Json
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          brand_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          email_status?: string
          id?: string
          kind: string
          link?: string | null
          payload?: Json
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          brand_id?: string | null
          created_at?: string
          dedupe_key?: string | null
          email_status?: string
          id?: string
          kind?: string
          link?: string | null
          payload?: Json
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      objectives: {
        Row: {
          brand_id: string
          created_at: string
          current_value: number | null
          description: string | null
          id: string
          order_index: number
          period_label: string | null
          period_type: string
          status: string
          target_value: number | null
          title: string
          unit: string | null
          updated_at: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          current_value?: number | null
          description?: string | null
          id?: string
          order_index?: number
          period_label?: string | null
          period_type?: string
          status?: string
          target_value?: number | null
          title: string
          unit?: string | null
          updated_at?: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          current_value?: number | null
          description?: string | null
          id?: string
          order_index?: number
          period_label?: string | null
          period_type?: string
          status?: string
          target_value?: number | null
          title?: string
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "objectives_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string | null
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      plan_templates: {
        Row: {
          active: boolean
          audience: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          notes: string | null
          objective: string | null
          organization_id: string | null
          sections: Json
          type: string | null
          updated_at: string
          visual_document: Json | null
        }
        Insert: {
          active?: boolean
          audience?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          notes?: string | null
          objective?: string | null
          organization_id?: string | null
          sections?: Json
          type?: string | null
          updated_at?: string
          visual_document?: Json | null
        }
        Update: {
          active?: boolean
          audience?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          notes?: string | null
          objective?: string | null
          organization_id?: string | null
          sections?: Json
          type?: string | null
          updated_at?: string
          visual_document?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "plan_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_modules: {
        Row: {
          module: string
          reason: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          module: string
          reason?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          module?: string
          reason?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active: boolean
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          job_title: string | null
          organization_id: string | null
          role: string
          ui_angle: number
          ui_aura: number
          ui_base: string
          ui_mix: string
          ui_path: string
        }
        Insert: {
          active?: boolean
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          job_title?: string | null
          organization_id?: string | null
          role?: string
          ui_angle?: number
          ui_aura?: number
          ui_base?: string
          ui_mix?: string
          ui_path?: string
        }
        Update: {
          active?: boolean
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          job_title?: string | null
          organization_id?: string | null
          role?: string
          ui_angle?: number
          ui_aura?: number
          ui_base?: string
          ui_mix?: string
          ui_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      referencia_categorias: {
        Row: {
          created_at: string
          id: string
          name: string
          order_index: number
          organization_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          order_index?: number
          organization_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          order_index?: number
          organization_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referencia_categorias_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      referencias: {
        Row: {
          active: boolean
          attachments: Json
          brand_id: string | null
          category: string
          channel_id: string | null
          cover_url: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          links: Json
          model_id: string | null
          organization_id: string | null
          purpose: string | null
          tags: string[]
          title: string
          updated_at: string
          usage_notes: string | null
          when_to_use: string | null
        }
        Insert: {
          active?: boolean
          attachments?: Json
          brand_id?: string | null
          category?: string
          channel_id?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          links?: Json
          model_id?: string | null
          organization_id?: string | null
          purpose?: string | null
          tags?: string[]
          title: string
          updated_at?: string
          usage_notes?: string | null
          when_to_use?: string | null
        }
        Update: {
          active?: boolean
          attachments?: Json
          brand_id?: string | null
          category?: string
          channel_id?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          links?: Json
          model_id?: string | null
          organization_id?: string | null
          purpose?: string | null
          tags?: string[]
          title?: string
          updated_at?: string
          usage_notes?: string | null
          when_to_use?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referencias_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referencias_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "brand_identity_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referencias_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referencias_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "brand_identity_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referencias_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      solicitacoes: {
        Row: {
          brand_id: string
          campaign_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          initiative_id: string | null
          priority: string
          status: string
          task_id: string | null
          tipo: string | null
          title: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          initiative_id?: string | null
          priority?: string
          status?: string
          task_id?: string | null
          tipo?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          initiative_id?: string | null
          priority?: string
          status?: string
          task_id?: string | null
          tipo?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "solicitacoes_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "espaco360_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_initiative_id_fkey"
            columns: ["initiative_id"]
            isOneToOne: false
            referencedRelation: "espaco360_initiatives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "espaco360_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      team_day_items: {
        Row: {
          brand_id: string | null
          created_at: string
          created_by: string | null
          day: string
          done_at: string | null
          done_by: string | null
          event_time: string | null
          id: string
          organization_id: string
          owner_id: string | null
          position: number
          title: string
          updated_at: string
        }
        Insert: {
          brand_id?: string | null
          created_at?: string
          created_by?: string | null
          day: string
          done_at?: string | null
          done_by?: string | null
          event_time?: string | null
          id?: string
          organization_id: string
          owner_id?: string | null
          position?: number
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string | null
          created_at?: string
          created_by?: string | null
          day?: string
          done_at?: string | null
          done_by?: string | null
          event_time?: string | null
          id?: string
          organization_id?: string
          owner_id?: string | null
          position?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_day_items_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_day_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_day_items_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_day_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_day_items_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_days_off: {
        Row: {
          day: string
          label: string
          organization_id: string
        }
        Insert: {
          day: string
          label?: string
          organization_id: string
        }
        Update: {
          day?: string
          label?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_days_off_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          active: boolean
          avatar_url: string | null
          brand_id: string | null
          created_at: string
          email: string | null
          id: string
          is_leader: boolean
          job_title: string | null
          kind: string
          name: string
          organization_id: string | null
          palette: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          active?: boolean
          avatar_url?: string | null
          brand_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_leader?: boolean
          job_title?: string | null
          kind?: string
          name: string
          organization_id?: string | null
          palette?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          active?: boolean
          avatar_url?: string | null
          brand_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_leader?: boolean
          job_title?: string | null
          kind?: string
          name?: string
          organization_id?: string | null
          palette?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_members_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_routines: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          description: string | null
          duration_min: number | null
          frequency: string
          id: string
          month_day: number | null
          organization_id: string
          people: string[]
          start_date: string
          start_time: string | null
          title: string
          updated_at: string
          weekday: number | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_min?: number | null
          frequency: string
          id?: string
          month_day?: number | null
          organization_id: string
          people?: string[]
          start_date?: string
          start_time?: string | null
          title: string
          updated_at?: string
          weekday?: number | null
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_min?: number | null
          frequency?: string
          id?: string
          month_day?: number | null
          organization_id?: string
          people?: string[]
          start_date?: string
          start_time?: string | null
          title?: string
          updated_at?: string
          weekday?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "team_routines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_routines_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_calendar_links: {
        Row: {
          export_token: string
          google_ics_url: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          export_token?: string
          google_ics_url?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          export_token?: string
          google_ics_url?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_calendar_links_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_panel_blocks: {
        Row: {
          body: string | null
          created_at: string
          id: string
          image_url: string | null
          kind: string
          organization_id: string
          owner_id: string
          pages: string[]
          position: number
          scope: string
          title: string
          updated_at: string
          url: string | null
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          kind: string
          organization_id: string
          owner_id?: string
          pages?: string[]
          position?: number
          scope?: string
          title: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          kind?: string
          organization_id?: string
          owner_id?: string
          pages?: string[]
          position?: number
          scope?: string
          title?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_panel_blocks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_panel_blocks_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_permissions: {
        Row: {
          created_at: string
          id: string
          organization_id: string | null
          permission: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          organization_id?: string | null
          permission: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string | null
          permission?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_permissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          organization_id: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          organization_id?: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_client_task_owners: {
        Row: {
          brand_id: string
          created_at: string
          days_before: number | null
          id: string
          owner_id: string | null
          owner_name: string | null
          task_title: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          days_before?: number | null
          id?: string
          owner_id?: string | null
          owner_name?: string | null
          task_title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          days_before?: number | null
          id?: string
          owner_id?: string | null
          owner_name?: string | null
          task_title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_client_task_owners_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_client_task_owners_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_dispatches: {
        Row: {
          brand_id: string
          created_at: string
          created_by: string | null
          external_id: string | null
          id: string
          origin: string
          payload: Json
          response: string | null
          source_id: string | null
          source_table: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          created_by?: string | null
          external_id?: string | null
          id?: string
          origin?: string
          payload?: Json
          response?: string | null
          source_id?: string | null
          source_table?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          created_by?: string | null
          external_id?: string | null
          id?: string
          origin?: string
          payload?: Json
          response?: string | null
          source_id?: string | null
          source_table?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_dispatches_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_dispatches_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_fronts: {
        Row: {
          approved_until: string | null
          brand_id: string
          client_status: string | null
          client_status_at: string | null
          created_at: string
          id: string
          lead_days: number
          name: string
          one_off_date: string | null
          order_index: number
          pending_end: string | null
          pending_start: string | null
          recurrence: string
          team_done_until: string | null
          template_id: string | null
          updated_at: string
        }
        Insert: {
          approved_until?: string | null
          brand_id: string
          client_status?: string | null
          client_status_at?: string | null
          created_at?: string
          id?: string
          lead_days?: number
          name: string
          one_off_date?: string | null
          order_index?: number
          pending_end?: string | null
          pending_start?: string | null
          recurrence?: string
          team_done_until?: string | null
          template_id?: string | null
          updated_at?: string
        }
        Update: {
          approved_until?: string | null
          brand_id?: string
          client_status?: string | null
          client_status_at?: string | null
          created_at?: string
          id?: string
          lead_days?: number
          name?: string
          one_off_date?: string | null
          order_index?: number
          pending_end?: string | null
          pending_start?: string | null
          recurrence?: string
          team_done_until?: string | null
          template_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_fronts_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_fronts_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workspace_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_goal_occurrences: {
        Row: {
          completed: Json
          goal_id: string
          items: Json
          metric: string
          updated_at: string
          week_start: string
        }
        Insert: {
          completed?: Json
          goal_id: string
          items: Json
          metric: string
          updated_at?: string
          week_start: string
        }
        Update: {
          completed?: Json
          goal_id?: string
          items?: Json
          metric?: string
          updated_at?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_goal_occurrences_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "workspace_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_goals: {
        Row: {
          active: boolean
          brand_id: string | null
          checklist: Json
          created_at: string
          created_by: string | null
          id: string
          member_id: string | null
          member_name: string | null
          metric: string
          organization_id: string
          recurring: boolean
          reward: string | null
          scope: string
          target: number
          task_title: string | null
          title: string
          updated_at: string
          week_start: string
        }
        Insert: {
          active?: boolean
          brand_id?: string | null
          checklist?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          member_id?: string | null
          member_name?: string | null
          metric?: string
          organization_id: string
          recurring?: boolean
          reward?: string | null
          scope: string
          target: number
          task_title?: string | null
          title: string
          updated_at?: string
          week_start: string
        }
        Update: {
          active?: boolean
          brand_id?: string | null
          checklist?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          member_id?: string | null
          member_name?: string | null
          metric?: string
          organization_id?: string
          recurring?: boolean
          reward?: string | null
          scope?: string
          target?: number
          task_title?: string | null
          title?: string
          updated_at?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_goals_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_goals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_goals_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_goals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_notes: {
        Row: {
          author: string | null
          created_at: string
          created_by: string | null
          id: string
          likes: number
          organization_id: string | null
          text: string
          updated_at: string
        }
        Insert: {
          author?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          likes?: number
          organization_id?: string | null
          text: string
          updated_at?: string
        }
        Update: {
          author?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          likes?: number
          organization_id?: string | null
          text?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_notes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_review_availability: {
        Row: {
          ends_at: string
          id: string
          minutes_per_review: number
          starts_at: string
          user_id: string
        }
        Insert: {
          ends_at: string
          id?: string
          minutes_per_review?: number
          starts_at: string
          user_id?: string
        }
        Update: {
          ends_at?: string
          id?: string
          minutes_per_review?: number
          starts_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_review_availability_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_reviews: {
        Row: {
          brand_id: string
          checklist: Json
          comment: string | null
          created_at: string
          decision: string
          id: string
          phrases: string[]
          reviewer_id: string | null
          reviewer_name: string | null
          scope: string
          task_id: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          checklist?: Json
          comment?: string | null
          created_at?: string
          decision?: string
          id?: string
          phrases?: string[]
          reviewer_id?: string | null
          reviewer_name?: string | null
          scope?: string
          task_id: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          checklist?: Json
          comment?: string | null
          created_at?: string
          decision?: string
          id?: string
          phrases?: string[]
          reviewer_id?: string | null
          reviewer_name?: string | null
          scope?: string
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_reviews_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_reviews_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "workspace_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_sectors: {
        Row: {
          created_at: string
          id: string
          name: string
          order_index: number
          organization_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          order_index?: number
          organization_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          order_index?: number
          organization_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_sectors_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_task_owner_defaults: {
        Row: {
          days_before: number | null
          id: string
          organization_id: string
          owner_id: string | null
          owner_name: string | null
          task_key: string | null
          task_title: string
          updated_at: string
        }
        Insert: {
          days_before?: number | null
          id?: string
          organization_id: string
          owner_id?: string | null
          owner_name?: string | null
          task_key?: string | null
          task_title: string
          updated_at?: string
        }
        Update: {
          days_before?: number | null
          id?: string
          organization_id?: string
          owner_id?: string | null
          owner_name?: string | null
          task_key?: string | null
          task_title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_task_owner_defaults_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_task_owner_defaults_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_task_sources: {
        Row: {
          brand_id: string
          created_at: string
          id: string
          source_id: string
          source_module: string
          source_type: string
          source_url: string | null
          workspace_task_id: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          id?: string
          source_id: string
          source_module: string
          source_type: string
          source_url?: string | null
          workspace_task_id: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          id?: string
          source_id?: string
          source_module?: string
          source_type?: string
          source_url?: string | null
          workspace_task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_task_sources_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_task_sources_workspace_task_id_fkey"
            columns: ["workspace_task_id"]
            isOneToOne: false
            referencedRelation: "workspace_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_tasks: {
        Row: {
          archived_internal_step: boolean
          attachments: Json
          brand_id: string
          client_visible: boolean
          co_owner_ids: string[]
          completed_at: string | null
          created_at: string
          created_by: string | null
          day_position: number | null
          delivery_agreed_at: string | null
          delivery_agreed_by: string | null
          due_date: string | null
          event_time: string | null
          front_id: string | null
          highlighted: boolean
          id: string
          like_approval: boolean
          location: string | null
          material_type: string | null
          month: string | null
          note: string | null
          offline: boolean
          owner_id: string | null
          owner_name: string | null
          pinned: boolean
          priority: number
          requires_review: boolean
          review_at: string | null
          review_checklist: string | null
          review_owner_id: string | null
          review_position: number
          review_priority: number
          review_text: string | null
          sector: string | null
          source_template_id: string | null
          started_at: string | null
          status: string
          template_position: number | null
          title: string
          updated_at: string
          urgency: string | null
          work_order_id: string | null
        }
        Insert: {
          archived_internal_step?: boolean
          attachments?: Json
          brand_id: string
          client_visible?: boolean
          co_owner_ids?: string[]
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          day_position?: number | null
          delivery_agreed_at?: string | null
          delivery_agreed_by?: string | null
          due_date?: string | null
          event_time?: string | null
          front_id?: string | null
          highlighted?: boolean
          id?: string
          like_approval?: boolean
          location?: string | null
          material_type?: string | null
          month?: string | null
          note?: string | null
          offline?: boolean
          owner_id?: string | null
          owner_name?: string | null
          pinned?: boolean
          priority?: number
          requires_review?: boolean
          review_at?: string | null
          review_checklist?: string | null
          review_owner_id?: string | null
          review_position?: number
          review_priority?: number
          review_text?: string | null
          sector?: string | null
          source_template_id?: string | null
          started_at?: string | null
          status?: string
          template_position?: number | null
          title: string
          updated_at?: string
          urgency?: string | null
          work_order_id?: string | null
        }
        Update: {
          archived_internal_step?: boolean
          attachments?: Json
          brand_id?: string
          client_visible?: boolean
          co_owner_ids?: string[]
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          day_position?: number | null
          delivery_agreed_at?: string | null
          delivery_agreed_by?: string | null
          due_date?: string | null
          event_time?: string | null
          front_id?: string | null
          highlighted?: boolean
          id?: string
          like_approval?: boolean
          location?: string | null
          material_type?: string | null
          month?: string | null
          note?: string | null
          offline?: boolean
          owner_id?: string | null
          owner_name?: string | null
          pinned?: boolean
          priority?: number
          requires_review?: boolean
          review_at?: string | null
          review_checklist?: string | null
          review_owner_id?: string | null
          review_position?: number
          review_priority?: number
          review_text?: string | null
          sector?: string | null
          source_template_id?: string | null
          started_at?: string | null
          status?: string
          template_position?: number | null
          title?: string
          updated_at?: string
          urgency?: string | null
          work_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workspace_tasks_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_tasks_delivery_agreed_by_fkey"
            columns: ["delivery_agreed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_tasks_front_id_fkey"
            columns: ["front_id"]
            isOneToOne: false
            referencedRelation: "workspace_fronts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_tasks_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_tasks_review_owner_id_fkey"
            columns: ["review_owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_tasks_source_template_id_fkey"
            columns: ["source_template_id"]
            isOneToOne: false
            referencedRelation: "workspace_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_tasks_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "workspace_work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_templates: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          kind: string
          name: string
          organization_id: string | null
          tasks: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          name: string
          organization_id?: string | null
          tasks?: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          name?: string
          organization_id?: string | null
          tasks?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_templates_backup_20261011: {
        Row: {
          copied_at: string | null
          id: string | null
          name: string | null
          tasks: Json | null
        }
        Insert: {
          copied_at?: string | null
          id?: string | null
          name?: string | null
          tasks?: Json | null
        }
        Update: {
          copied_at?: string | null
          id?: string | null
          name?: string | null
          tasks?: Json | null
        }
        Relationships: []
      }
      workspace_work_order_sources: {
        Row: {
          brand_id: string
          created_at: string
          id: string
          source_id: string
          source_module: string
          source_type: string
          source_url: string | null
          work_order_id: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          id?: string
          source_id: string
          source_module: string
          source_type: string
          source_url?: string | null
          work_order_id: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          id?: string
          source_id?: string
          source_module?: string
          source_type?: string
          source_url?: string | null
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_work_order_sources_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_work_order_sources_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "workspace_work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_work_orders: {
        Row: {
          brand_id: string
          created_at: string
          created_by: string | null
          description: string | null
          front_id: string | null
          id: string
          internal_due_date: string | null
          kind: string
          period_end: string | null
          period_start: string | null
          priority: number
          requested_due_date: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          front_id?: string | null
          id?: string
          internal_due_date?: string | null
          kind?: string
          period_end?: string | null
          period_start?: string | null
          priority?: number
          requested_due_date?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          front_id?: string | null
          id?: string
          internal_due_date?: string | null
          kind?: string
          period_end?: string | null
          period_start?: string | null
          priority?: number
          requested_due_date?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_work_orders_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_work_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_work_orders_front_id_fkey"
            columns: ["front_id"]
            isOneToOne: false
            referencedRelation: "workspace_fronts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      brand_identity_channel_brand: {
        Args: { target_channel_id: string }
        Returns: string
      }
      can_read_visual_plan: { Args: { p_brand: string }; Returns: boolean }
      current_organization_id: { Args: never; Returns: string }
      dispatch_brand_item_to_work_order: {
        Args: {
          p_brand_id: string
          p_description?: string
          p_internal_due_date?: string
          p_kind?: string
          p_priority?: number
          p_requested_due_date?: string
          p_source_id: string
          p_source_module: string
          p_source_type: string
          p_source_url?: string
          p_title: string
        }
        Returns: {
          created: boolean
          work_order_id: string
        }[]
      }
      dispatch_brand_item_to_workspace: {
        Args: {
          p_brand_id: string
          p_description?: string
          p_due_date?: string
          p_note?: string
          p_owner_id?: string
          p_owner_name?: string
          p_priority?: number
          p_sector?: string
          p_source_id: string
          p_source_module: string
          p_source_type: string
          p_source_url?: string
          p_title: string
        }
        Returns: {
          created: boolean
          workspace_task_id: string
        }[]
      }
      echo_accept_agency_invite: { Args: { p_invite: string }; Returns: Json }
      echo_assign_request: {
        Args: {
          p_due_date?: string
          p_member_id?: string
          p_owner_id: string
          p_request_id: string
        }
        Returns: string
      }
      echo_client_area_visible: {
        Args: { p_area: string; p_brand: string }
        Returns: boolean
      }
      echo_client_section_visible: {
        Args: { p_brand: string; p_section: string }
        Returns: boolean
      }
      echo_client_workspace: {
        Args: { p_brand: string }
        Returns: {
          due_date: string
          id: string
          status: string
          title: string
        }[]
      }
      echo_decide_internal_review: {
        Args: {
          p_checklist: Json
          p_comment: string
          p_decision: string
          p_phrases: string[]
          p_task: string
        }
        Returns: string
      }
      echo_is_leadership: { Args: never; Returns: boolean }
      echo_my_invites: {
        Args: never
        Returns: {
          expired: boolean
          expires_at: string
          id: string
          job_title: string
          name: string
          organization_name: string
          role: string
        }[]
      }
      echo_needs_first_admin: { Args: never; Returns: boolean }
      echo_remind_task: { Args: { p_task: string }; Returns: number }
      echo_search: {
        Args: { p_limit?: number; p_q: string }
        Returns: {
          at: string
          brand_slug: string
          href: string
          id: string
          kind: string
          rank: number
          sub: string
          title: string
        }[]
      }
      echo_set_goal_item: {
        Args: {
          p_done: boolean
          p_goal: string
          p_item: string
          p_week: string
        }
        Returns: undefined
      }
      ensure_front_work_order: {
        Args: {
          p_front_id: string
          p_internal_due_date?: string
          p_period_end: string
          p_period_start: string
          p_title?: string
        }
        Returns: {
          created: boolean
          work_order_id: string
        }[]
      }
      has_brand_permission: {
        Args: { perm: string; target_brand_id: string }
        Returns: boolean
      }
      has_permission: {
        Args: { _permission: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_agency: { Args: never; Returns: boolean }
      is_agency_admin: { Args: never; Returns: boolean }
      is_agency_admin_org: { Args: { target_org_id: string }; Returns: boolean }
      is_agency_for_brand: {
        Args: { target_brand_id: string }
        Returns: boolean
      }
      is_agency_org: { Args: { target_org_id: string }; Returns: boolean }
      is_brand_admin: { Args: { target_brand_id: string }; Returns: boolean }
      is_brand_member: { Args: { target_brand_id: string }; Returns: boolean }
      is_client_admin_for_user: {
        Args: { target_user_id: string }
        Returns: boolean
      }
      like_apply_approval: {
        Args: { p_item: string; p_version: string }
        Returns: undefined
      }
      like_client_can_see: { Args: { p_item: string }; Returns: boolean }
      like_client_recipients: { Args: { p_brand: string }; Returns: string[] }
      like_decide: {
        Args: {
          p_decision: string
          p_item: string
          p_justification?: string
          p_note?: string
          p_phrases?: string[]
          p_version: string
          p_via?: string
        }
        Returns: string
      }
      like_drive_file_id: { Args: { p_url: string }; Returns: string }
      like_guest_comment: {
        Args: {
          p_anchor?: Json
          p_body: string
          p_code: string
          p_email: string
          p_item: string
          p_name: string
          p_token: string
        }
        Returns: string
      }
      like_guest_decide: {
        Args: {
          p_code: string
          p_decision: string
          p_email: string
          p_item: string
          p_name: string
          p_note?: string
          p_phrases?: string[]
          p_token: string
        }
        Returns: string
      }
      like_in_quiet: { Args: { p_user: string }; Returns: boolean }
      like_link_check: {
        Args: { p_token: string }
        Returns: {
          brand_id: string
          can_comment: boolean
          can_decide: boolean
          can_view: boolean
          created_at: string
          created_by: string | null
          email: string | null
          expires_at: string
          failed_attempts: number
          id: string
          item_id: string | null
          label: string | null
          last_used_at: string | null
          revoked_at: string | null
          round_id: string | null
          token_hash: string
          uses: number
        }
        SetofOptions: {
          from: "*"
          to: "like_share_links"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      like_link_create: {
        Args: {
          p_brand: string
          p_comment: boolean
          p_days?: number
          p_decide: boolean
          p_email?: string
          p_item: string
          p_label?: string
          p_round: string
        }
        Returns: Json
      }
      like_link_guest_ok: {
        Args: {
          l: Database["public"]["Tables"]["like_share_links"]["Row"]
          p_code: string
          p_email: string
        }
        Returns: boolean
      }
      like_link_open: { Args: { p_token: string }; Returns: Json }
      like_link_request_code: {
        Args: { p_email: string; p_token: string }
        Returns: string
      }
      like_link_revoke: { Args: { p_id: string }; Returns: undefined }
      like_mark_published: {
        Args: { p_item: string; p_link: string }
        Returns: undefined
      }
      like_notify: {
        Args: {
          p_body: string
          p_brand: string
          p_dedupe?: string
          p_kind: string
          p_link: string
          p_payload?: Json
          p_title: string
          p_users: string[]
        }
        Returns: number
      }
      like_recompute_front: {
        Args: { p_base: string; p_front: string }
        Returns: undefined
      }
      like_send_items: { Args: { p_items: string[] }; Returns: number }
      like_send_reminders: { Args: never; Returns: number }
      like_team_recipients: { Args: { p_item: string }; Returns: string[] }
      like_token_hash: { Args: { p_token: string }; Returns: string }
      like_undo: { Args: { p_decision: string }; Returns: string }
      like_wants: { Args: { p_kind: string; p_user: string }; Returns: boolean }
      module_suspended: { Args: { p_module: string }; Returns: boolean }
      provision_reach_client_roster: {
        Args: { p_organization_id: string }
        Returns: {
          clients_created: number
          fronts_created: number
          fronts_updated: number
        }[]
      }
      publish_visual_plan: {
        Args: { p_brand: string; p_version: number }
        Returns: Json
      }
      restore_fina_fragrancia_archive: {
        Args: { p_brand_id: string }
        Returns: Json
      }
      submit_client_request_to_workspace: {
        Args: {
          p_source_id: string
          p_source_type: string
          p_source_url?: string
        }
        Returns: {
          created: boolean
          work_order_id: string
        }[]
      }
      sync_work_order_completion: {
        Args: { p_work_order_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "agency_admin" | "agency_member" | "client"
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
  public: {
    Enums: {
      app_role: ["agency_admin", "agency_member", "client"],
    },
  },
} as const
