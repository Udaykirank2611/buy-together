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
      action_limits: {
        Row: {
          action: string
          actor: string
          bucket: number
          hits: number
        }
        Insert: {
          action: string
          actor: string
          bucket: number
          hits: number
        }
        Update: {
          action?: string
          actor?: string
          bucket?: number
          hits?: number
        }
        Relationships: [
          {
            foreignKeyName: "action_limits_actor_fkey"
            columns: ["actor"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_logs: {
        Row: {
          body: string
          createdAt: string
          id: string
          userId: string | null
        }
        Insert: {
          body: string
          createdAt?: string
          id?: string
          userId?: string | null
        }
        Update: {
          body?: string
          createdAt?: string
          id?: string
          userId?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_logs_userId_fkey"
            columns: ["userId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_audit_logs: {
        Row: {
          action: string
          actorId: string | null
          createdAt: string
          id: string
          targetId: string | null
        }
        Insert: {
          action: string
          actorId?: string | null
          createdAt?: string
          id?: string
          targetId?: string | null
        }
        Update: {
          action?: string
          actorId?: string | null
          createdAt?: string
          id?: string
          targetId?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_audit_logs_actorId_fkey"
            columns: ["actorId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      buying_group_members: {
        Row: {
          createdAt: string
          groupId: string
          userId: string
        }
        Insert: {
          createdAt?: string
          groupId: string
          userId: string
        }
        Update: {
          createdAt?: string
          groupId?: string
          userId?: string
        }
        Relationships: [
          {
            foreignKeyName: "buying_group_members_groupId_fkey"
            columns: ["groupId"]
            isOneToOne: false
            referencedRelation: "buying_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "buying_group_members_userId_fkey"
            columns: ["userId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      buying_groups: {
        Row: {
          area: string
          brand: string
          budget: number
          capacity: number
          category: string
          city: string
          color: string
          condition: string
          createdAt: string
          description: string
          flexible: boolean
          fuel: string
          id: string
          image: string
          joined: number
          lat: number | null
          lng: number | null
          ownerId: string | null
          radius: number
          spec: string
          status: string
          targetDiscount: number
          title: string
          transmission: string
          updatedAt: string
          variant: string
          windowDays: number
        }
        Insert: {
          area?: string
          brand?: string
          budget: number
          capacity: number
          category: string
          city: string
          color?: string
          condition?: string
          createdAt?: string
          description?: string
          flexible?: boolean
          fuel?: string
          id?: string
          image?: string
          joined?: number
          lat?: number | null
          lng?: number | null
          ownerId?: string | null
          radius?: number
          spec?: string
          status?: string
          targetDiscount: number
          title: string
          transmission?: string
          updatedAt?: string
          variant?: string
          windowDays: number
        }
        Update: {
          area?: string
          brand?: string
          budget?: number
          capacity?: number
          category?: string
          city?: string
          color?: string
          condition?: string
          createdAt?: string
          description?: string
          flexible?: boolean
          fuel?: string
          id?: string
          image?: string
          joined?: number
          lat?: number | null
          lng?: number | null
          ownerId?: string | null
          radius?: number
          spec?: string
          status?: string
          targetDiscount?: number
          title?: string
          transmission?: string
          updatedAt?: string
          variant?: string
          windowDays?: number
        }
        Relationships: [
          {
            foreignKeyName: "buying_groups_category_fkey"
            columns: ["category"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["name"]
          },
          {
            foreignKeyName: "buying_groups_ownerId_fkey"
            columns: ["ownerId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_members: {
        Row: {
          conversationId: string
          lastRead: string
          userId: string
        }
        Insert: {
          conversationId: string
          lastRead?: string
          userId: string
        }
        Update: {
          conversationId?: string
          lastRead?: string
          userId?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversationId_fkey"
            columns: ["conversationId"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_members_userId_fkey"
            columns: ["userId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          createdAt: string
          directKey: string | null
          id: string
          kind: string
          targetId: string
          title: string
        }
        Insert: {
          createdAt?: string
          directKey?: string | null
          id?: string
          kind: string
          targetId: string
          title: string
        }
        Update: {
          createdAt?: string
          directKey?: string | null
          id?: string
          kind?: string
          targetId?: string
          title?: string
        }
        Relationships: []
      }
      dealer_quotes: {
        Row: {
          basePrice: number
          charges: number
          createdAt: string
          dealerId: string
          dealerName: string
          discount: number
          finalAmount: number | null
          groupId: string
          id: string
          insurance: number
          location: string
          minimumBuyers: number
          product: string
          taxes: number
          terms: string
          validUntil: string
        }
        Insert: {
          basePrice: number
          charges?: number
          createdAt?: string
          dealerId: string
          dealerName: string
          discount: number
          finalAmount?: number | null
          groupId: string
          id?: string
          insurance?: number
          location: string
          minimumBuyers: number
          product: string
          taxes?: number
          terms: string
          validUntil: string
        }
        Update: {
          basePrice?: number
          charges?: number
          createdAt?: string
          dealerId?: string
          dealerName?: string
          discount?: number
          finalAmount?: number | null
          groupId?: string
          id?: string
          insurance?: number
          location?: string
          minimumBuyers?: number
          product?: string
          taxes?: number
          terms?: string
          validUntil?: string
        }
        Relationships: [
          {
            foreignKeyName: "dealer_quotes_dealerId_fkey"
            columns: ["dealerId"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealer_quotes_groupId_fkey"
            columns: ["groupId"]
            isOneToOne: false
            referencedRelation: "buying_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      dealerships: {
        Row: {
          createdAt: string
          id: string
          location: string
          name: string
          status: string
        }
        Insert: {
          createdAt?: string
          id?: string
          location: string
          name: string
          status?: string
        }
        Update: {
          createdAt?: string
          id?: string
          location?: string
          name?: string
          status?: string
        }
        Relationships: []
      }
      group_member_contacts: {
        Row: {
          groupId: string
          phone: string
          updatedAt: string
          userId: string
        }
        Insert: {
          groupId: string
          phone: string
          updatedAt?: string
          userId: string
        }
        Update: {
          groupId?: string
          phone?: string
          updatedAt?: string
          userId?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_member_contacts_groupId_userId_fkey"
            columns: ["groupId", "userId"]
            isOneToOne: true
            referencedRelation: "buying_group_members"
            referencedColumns: ["groupId", "userId"]
          },
        ]
      }
      messages: {
        Row: {
          attachment: string
          body: string
          conversationId: string
          createdAt: string
          id: string
          senderId: string
        }
        Insert: {
          attachment?: string
          body?: string
          conversationId: string
          createdAt?: string
          id?: string
          senderId: string
        }
        Update: {
          attachment?: string
          body?: string
          conversationId?: string
          createdAt?: string
          id?: string
          senderId?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversationId_fkey"
            columns: ["conversationId"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_senderId_fkey"
            columns: ["senderId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_files: {
        Row: {
          created_at: string
          decision: string
          sha256: string
        }
        Insert: {
          created_at?: string
          decision: string
          sha256: string
        }
        Update: {
          created_at?: string
          decision?: string
          sha256?: string
        }
        Relationships: []
      }
      notice_deliveries: {
        Row: {
          kind: string
          offerId: string
          userId: string
        }
        Insert: {
          kind: string
          offerId: string
          userId: string
        }
        Update: {
          kind?: string
          offerId?: string
          userId?: string
        }
        Relationships: [
          {
            foreignKeyName: "notice_deliveries_offerId_fkey"
            columns: ["offerId"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notice_deliveries_userId_fkey"
            columns: ["userId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          createdAt: string
          id: string
          link: string
          read: boolean
          title: string
          userId: string
        }
        Insert: {
          body: string
          createdAt?: string
          id?: string
          link: string
          read?: boolean
          title: string
          userId: string
        }
        Update: {
          body?: string
          createdAt?: string
          id?: string
          link?: string
          read?: boolean
          title?: string
          userId?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_userId_fkey"
            columns: ["userId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_items: {
        Row: {
          amount: number
          id: string
          offerId: string
          originalPrice: number
          title: string
        }
        Insert: {
          amount: number
          id?: string
          offerId: string
          originalPrice: number
          title: string
        }
        Update: {
          amount?: number
          id?: string
          offerId?: string
          originalPrice?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_items_offerId_fkey"
            columns: ["offerId"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_participants: {
        Row: {
          createdAt: string
          offerId: string
          userId: string
        }
        Insert: {
          createdAt?: string
          offerId: string
          userId: string
        }
        Update: {
          createdAt?: string
          offerId?: string
          userId?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_participants_offerId_fkey"
            columns: ["offerId"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_participants_userId_fkey"
            columns: ["userId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          area: string
          brand: string
          capacity: number
          category: string
          city: string
          createdAt: string
          description: string
          expiresAt: string
          id: string
          image: string
          joined: number
          lat: number | null
          lng: number | null
          meetingArea: string
          minParticipants: number
          offerType: string
          originalPrice: number
          ownerId: string
          quantity: number
          status: string
          store: string
          title: string
          totalPrice: number
          updatedAt: string
        }
        Insert: {
          area?: string
          brand?: string
          capacity: number
          category: string
          city: string
          createdAt?: string
          description?: string
          expiresAt: string
          id?: string
          image?: string
          joined?: number
          lat?: number | null
          lng?: number | null
          meetingArea?: string
          minParticipants?: number
          offerType?: string
          originalPrice: number
          ownerId: string
          quantity: number
          status?: string
          store: string
          title: string
          totalPrice: number
          updatedAt?: string
        }
        Update: {
          area?: string
          brand?: string
          capacity?: number
          category?: string
          city?: string
          createdAt?: string
          description?: string
          expiresAt?: string
          id?: string
          image?: string
          joined?: number
          lat?: number | null
          lng?: number | null
          meetingArea?: string
          minParticipants?: number
          offerType?: string
          originalPrice?: number
          ownerId?: string
          quantity?: number
          status?: string
          store?: string
          title?: string
          totalPrice?: number
          updatedAt?: string
        }
        Relationships: [
          {
            foreignKeyName: "offers_category_fkey"
            columns: ["category"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["name"]
          },
          {
            foreignKeyName: "offers_ownerId_fkey"
            columns: ["ownerId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      product_categories: {
        Row: {
          name: string
        }
        Insert: {
          name: string
        }
        Update: {
          name?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar: string
          city: string
          completed: number
          createdAt: string
          id: string
          name: string
          status: string
          updatedAt: string
          verified: boolean
        }
        Insert: {
          avatar?: string
          city?: string
          completed?: number
          createdAt?: string
          id: string
          name: string
          status?: string
          updatedAt?: string
          verified?: boolean
        }
        Update: {
          avatar?: string
          city?: string
          completed?: number
          createdAt?: string
          id?: string
          name?: string
          status?: string
          updatedAt?: string
          verified?: boolean
        }
        Relationships: []
      }
      quote_interests: {
        Row: {
          quoteId: string
          userId: string
        }
        Insert: {
          quoteId: string
          userId: string
        }
        Update: {
          quoteId?: string
          userId?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_interests_quoteId_fkey"
            columns: ["quoteId"]
            isOneToOne: false
            referencedRelation: "dealer_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_interests_userId_fkey"
            columns: ["userId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          createdAt: string
          id: string
          kind: string
          reason: string
          status: string
          targetId: string
          userId: string
        }
        Insert: {
          createdAt?: string
          id?: string
          kind: string
          reason: string
          status?: string
          targetId: string
          userId: string
        }
        Update: {
          createdAt?: string
          id?: string
          kind?: string
          reason?: string
          status?: string
          targetId?: string
          userId?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_userId_fkey"
            columns: ["userId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_groups: {
        Row: {
          groupId: string
          userId: string
        }
        Insert: {
          groupId: string
          userId: string
        }
        Update: {
          groupId?: string
          userId?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_groups_groupId_fkey"
            columns: ["groupId"]
            isOneToOne: false
            referencedRelation: "buying_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_groups_userId_fkey"
            columns: ["userId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_offers: {
        Row: {
          offerId: string
          userId: string
        }
        Insert: {
          offerId: string
          userId: string
        }
        Update: {
          offerId?: string
          userId?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_offers_offerId_fkey"
            columns: ["offerId"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_offers_userId_fkey"
            columns: ["userId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          targetId: string
          userId: string
        }
        Insert: {
          targetId: string
          userId: string
        }
        Update: {
          targetId?: string
          userId?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_blocks_targetId_fkey"
            columns: ["targetId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_userId_fkey"
            columns: ["userId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          interests: string[]
          preferences: Json
          state: string
          userId: string
        }
        Insert: {
          interests?: string[]
          preferences?: Json
          state?: string
          userId: string
        }
        Update: {
          interests?: string[]
          preferences?: Json
          state?: string
          userId?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_preferences_userId_fkey"
            columns: ["userId"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          role: string
          userId: string
        }
        Insert: {
          role: string
          userId: string
        }
        Update: {
          role?: string
          userId?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_userId_fkey"
            columns: ["userId"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_records: {
        Row: {
          createdAt: string
          dealerId: string | null
          evidence: string
          id: string
          reviewerId: string | null
          userId: string | null
        }
        Insert: {
          createdAt?: string
          dealerId?: string | null
          evidence: string
          id?: string
          reviewerId?: string | null
          userId?: string | null
        }
        Update: {
          createdAt?: string
          dealerId?: string | null
          evidence?: string
          id?: string
          reviewerId?: string | null
          userId?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "verification_records_dealerId_fkey"
            columns: ["dealerId"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verification_records_reviewerId_fkey"
            columns: ["reviewerId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verification_records_userId_fkey"
            columns: ["userId"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_car_interests: {
        Args: { p_group_id: string }
        Returns: {
          city: string
          name: string
          phone: string
          userId: string
        }[]
      }
      admin_match_metrics: { Args: never; Returns: Json }
      assert_safe_market_payload: { Args: { value: Json }; Returns: undefined }
      deliver_notice: {
        Args: { detail: string; heading: string; route: string; who: string }
        Returns: undefined
      }
      is_active: { Args: never; Returns: boolean }
      is_admin: { Args: never; Returns: boolean }
      is_member: { Args: { kind: string; target: string }; Returns: boolean }
      market_action: { Args: { action: string; payload: Json }; Returns: Json }
      market_action_unmoderated: {
        Args: { action: string; payload: Json }
        Returns: Json
      }
      moderate: { Args: { action: string; payload: Json }; Returns: undefined }
      moderate_unmoderated: {
        Args: { action: string; payload: Json }
        Returns: undefined
      }
      nearby_listings: {
        Args: {
          origin_lat: number
          origin_lng: number
          radius_km: number
          search_city: string
        }
        Returns: {
          id: string
          kind: string
          km: number
        }[]
      }
      notify_expiring_offers: { Args: never; Returns: number }
      rate_limit: {
        Args: { max_hits: number; op: string; seconds: number; who: string }
        Returns: undefined
      }
      safe_market_text: { Args: { value: string }; Returns: boolean }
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
