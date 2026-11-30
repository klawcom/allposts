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
  public: {
    Tables: {
      ai_generations: {
        Row: {
          created_at: string
          id: string
          kind: string
          model: string | null
          output: Json
          product_id: string | null
          prompt: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          kind: string
          model?: string | null
          output?: Json
          product_id?: string | null
          prompt?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          model?: string | null
          output?: Json
          product_id?: string | null
          prompt?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_generations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_groups: {
        Row: {
          campaign_id: string
          created_at: string
          group_id: string
          id: string
          user_id: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          group_id: string
          id?: string
          user_id?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          group_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_groups_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_groups_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_products: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          product_id: string
          user_id: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          id?: string
          product_id: string
          user_id?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          product_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_products_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          created_at: string
          facebook_profile_id: string | null
          id: string
          name: string
          notes: string | null
          planned_at: string | null
          selected_media_ids: string[]
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          facebook_profile_id?: string | null
          id?: string
          name: string
          notes?: string | null
          planned_at?: string | null
          selected_media_ids?: string[]
          status?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          facebook_profile_id?: string | null
          id?: string
          name?: string
          notes?: string | null
          planned_at?: string | null
          selected_media_ids?: string[]
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_facebook_profile_id_fkey"
            columns: ["facebook_profile_id"]
            isOneToOne: false
            referencedRelation: "facebook_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      facebook_profiles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          last_checked_at: string | null
          name: string
          notes: string | null
          profile_url: string | null
          status: string
          updated_at: string
          usage_preferences: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          last_checked_at?: string | null
          name: string
          notes?: string | null
          profile_url?: string | null
          status?: string
          updated_at?: string
          usage_preferences?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          last_checked_at?: string | null
          name?: string
          notes?: string | null
          profile_url?: string | null
          status?: string
          updated_at?: string
          usage_preferences?: string | null
          user_id?: string
        }
        Relationships: []
      }
      group_rules: {
        Row: {
          created_at: string
          group_id: string
          id: string
          rule: string
          user_id: string
          verified: boolean
          verified_at: string | null
        }
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          rule: string
          user_id?: string
          verified?: boolean
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          rule?: string
          user_id?: string
          verified?: boolean
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "group_rules_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          category: string | null
          commercial_allowed: boolean
          created_at: string
          description: string | null
          facebook_profile_id: string | null
          id: string
          member_count: number | null
          name: string
          niche_id: string | null
          notes: string | null
          post_frequency: string | null
          recommended_times: string | null
          rules: string | null
          rules_verified: boolean
          status: string
          updated_at: string
          url: string | null
          user_id: string
        }
        Insert: {
          category?: string | null
          commercial_allowed?: boolean
          created_at?: string
          description?: string | null
          facebook_profile_id?: string | null
          id?: string
          member_count?: number | null
          name: string
          niche_id?: string | null
          notes?: string | null
          post_frequency?: string | null
          recommended_times?: string | null
          rules?: string | null
          rules_verified?: boolean
          status?: string
          updated_at?: string
          url?: string | null
          user_id?: string
        }
        Update: {
          category?: string | null
          commercial_allowed?: boolean
          created_at?: string
          description?: string | null
          facebook_profile_id?: string | null
          id?: string
          member_count?: number | null
          name?: string
          niche_id?: string | null
          notes?: string | null
          post_frequency?: string | null
          recommended_times?: string | null
          rules?: string | null
          rules_verified?: boolean
          status?: string
          updated_at?: string
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_facebook_profile_id_fkey"
            columns: ["facebook_profile_id"]
            isOneToOne: false
            referencedRelation: "facebook_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_niche_id_fkey"
            columns: ["niche_id"]
            isOneToOne: false
            referencedRelation: "niches"
            referencedColumns: ["id"]
          },
        ]
      }
      media: {
        Row: {
          campaign_id: string | null
          category: string | null
          created_at: string
          id: string
          mime_type: string | null
          name: string
          product_id: string | null
          size_bytes: number | null
          storage_path: string
          tags: string[]
          user_id: string
        }
        Insert: {
          campaign_id?: string | null
          category?: string | null
          created_at?: string
          id?: string
          mime_type?: string | null
          name: string
          product_id?: string | null
          size_bytes?: number | null
          storage_path: string
          tags?: string[]
          user_id?: string
        }
        Update: {
          campaign_id?: string | null
          category?: string | null
          created_at?: string
          id?: string
          mime_type?: string | null
          name?: string
          product_id?: string | null
          size_bytes?: number | null
          storage_path?: string
          tags?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      niches: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          user_id: string | null
        }
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          name: string
          user_id?: string | null
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      performance_metrics: {
        Row: {
          clicks: number | null
          comments: number | null
          commission: number | null
          created_at: string
          id: string
          likes: number | null
          publication_log_id: string | null
          sales: number | null
          shares: number | null
          source: string
          user_id: string
        }
        Insert: {
          clicks?: number | null
          comments?: number | null
          commission?: number | null
          created_at?: string
          id?: string
          likes?: number | null
          publication_log_id?: string | null
          sales?: number | null
          shares?: number | null
          source?: string
          user_id?: string
        }
        Update: {
          clicks?: number | null
          comments?: number | null
          commission?: number | null
          created_at?: string
          id?: string
          likes?: number | null
          publication_log_id?: string | null
          sales?: number | null
          shares?: number | null
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "performance_metrics_publication_log_id_fkey"
            columns: ["publication_log_id"]
            isOneToOne: false
            referencedRelation: "publication_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          body: string
          campaign_id: string | null
          created_at: string
          id: string
          niche: string | null
          product_id: string | null
          source: string
          title: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          campaign_id?: string | null
          created_at?: string
          id?: string
          niche?: string | null
          product_id?: string | null
          source?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          body?: string
          campaign_id?: string | null
          created_at?: string
          id?: string
          niche?: string | null
          product_id?: string | null
          source?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          affiliate_url: string | null
          category: string | null
          created_at: string
          description: string | null
          discount_percent: number | null
          features: string | null
          id: string
          image_url: string | null
          name: string
          niche_id: string | null
          notes: string | null
          original_price: number | null
          product_url: string | null
          promo_price: number | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          affiliate_url?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          discount_percent?: number | null
          features?: string | null
          id?: string
          image_url?: string | null
          name: string
          niche_id?: string | null
          notes?: string | null
          original_price?: number | null
          product_url?: string | null
          promo_price?: number | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          affiliate_url?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          discount_percent?: number | null
          features?: string | null
          id?: string
          image_url?: string | null
          name?: string
          niche_id?: string | null
          notes?: string | null
          original_price?: number | null
          product_url?: string | null
          promo_price?: number | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_niche_id_fkey"
            columns: ["niche_id"]
            isOneToOne: false
            referencedRelation: "niches"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      publication_logs: {
        Row: {
          campaign_id: string | null
          created_at: string
          facebook_profile_id: string | null
          group_id: string | null
          id: string
          notes: string | null
          product_id: string | null
          published_url: string | null
          status: string
          task_id: string | null
          user_id: string
        }
        Insert: {
          campaign_id?: string | null
          created_at?: string
          facebook_profile_id?: string | null
          group_id?: string | null
          id?: string
          notes?: string | null
          product_id?: string | null
          published_url?: string | null
          status: string
          task_id?: string | null
          user_id?: string
        }
        Update: {
          campaign_id?: string | null
          created_at?: string
          facebook_profile_id?: string | null
          group_id?: string | null
          id?: string
          notes?: string | null
          product_id?: string | null
          published_url?: string | null
          status?: string
          task_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "publication_logs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "publication_logs_facebook_profile_id_fkey"
            columns: ["facebook_profile_id"]
            isOneToOne: false
            referencedRelation: "facebook_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "publication_logs_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "publication_logs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "publication_logs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "scheduled_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_tasks: {
        Row: {
          campaign_id: string | null
          created_at: string
          group_id: string | null
          id: string
          position: number
          post_id: string | null
          product_id: string | null
          scheduled_for: string | null
          selected_media_ids: string[] | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          campaign_id?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          position?: number
          post_id?: string | null
          product_id?: string | null
          scheduled_for?: string | null
          selected_media_ids?: string[] | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          campaign_id?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          position?: number
          post_id?: string | null
          product_id?: string | null
          scheduled_for?: string | null
          selected_media_ids?: string[] | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_tasks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_tasks_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_tasks_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_tasks_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          ai_model: string
          notifications_enabled: boolean
          preferences: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          ai_model?: string
          notifications_enabled?: boolean
          preferences?: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_model?: string
          notifications_enabled?: boolean
          preferences?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
