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
      audit_events: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: string
          created_at: string
          entity_id: string
          entity_type: string
          id: number
          metadata: NonNullable<Json>
          reason: string | null
          store_id: number | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_role: string
          created_at?: string
          entity_id: string
          entity_type: string
          id?: never
          metadata?: NonNullable<Json>
          reason?: string | null
          store_id?: number | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: string
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: never
          metadata?: NonNullable<Json>
          reason?: string | null
          store_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_events_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_categories: {
        Row: {
          created_at: string
          id: number
          is_active: boolean
          name_en: string
          name_fr: string
          scope: string
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          is_active?: boolean
          name_en: string
          name_fr: string
          scope: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: never
          is_active?: boolean
          name_en?: string
          name_fr?: string
          scope?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      catalog_items: {
        Row: {
          category_id: number
          created_at: string
          description_en: string | null
          description_fr: string | null
          id: number
          image_path: string | null
          is_available: boolean
          is_house_signature: boolean
          is_reward_eligible: boolean
          name_en: string
          name_fr: string
          price_centimes: number | null
          scope: string
          slug: string
          sort_order: number
          status: string
          tags: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id: number
          created_at?: string
          description_en?: string | null
          description_fr?: string | null
          id?: never
          image_path?: string | null
          is_available?: boolean
          is_house_signature?: boolean
          is_reward_eligible?: boolean
          name_en: string
          name_fr: string
          price_centimes?: number | null
          scope: string
          slug: string
          sort_order?: number
          status?: string
          tags?: string[]
          updated_at?: string
        }
        Update: {
          category_id?: number
          created_at?: string
          description_en?: string | null
          description_fr?: string | null
          id?: never
          image_path?: string | null
          is_available?: boolean
          is_house_signature?: boolean
          is_reward_eligible?: boolean
          name_en?: string
          name_fr?: string
          price_centimes?: number | null
          scope?: string
          slug?: string
          sort_order?: number
          status?: string
          tags?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "catalog_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "catalog_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_modifiers: {
        Row: {
          code: string
          created_at: string
          group_code: string
          id: number
          is_active: boolean
          is_draft: boolean
          name_en: string
          name_fr: string
          price_delta_centimes: number
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          group_code: string
          id?: never
          is_active?: boolean
          is_draft?: boolean
          name_en: string
          name_fr: string
          price_delta_centimes?: number
          sort_order?: number
        }
        Update: {
          code?: string
          created_at?: string
          group_code?: string
          id?: never
          is_active?: boolean
          is_draft?: boolean
          name_en?: string
          name_fr?: string
          price_delta_centimes?: number
          sort_order?: number
        }
        Relationships: []
      }
      catalog_variants: {
        Row: {
          created_at: string
          id: number
          is_available: boolean
          item_id: number
          label_en: string
          label_fr: string
          price_override_centimes: number | null
          sku: string
          sort_order: number
          stock_quantity: number
          track_inventory: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          is_available?: boolean
          item_id: number
          label_en: string
          label_fr: string
          price_override_centimes?: number | null
          sku: string
          sort_order?: number
          stock_quantity?: number
          track_inventory?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: never
          is_available?: boolean
          item_id?: number
          label_en?: string
          label_fr?: string
          price_override_centimes?: number | null
          sku?: string
          sort_order?: number
          stock_quantity?: number
          track_inventory?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "catalog_variants_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
        ]
      }
      consents: {
        Row: {
          consent_type: string
          created_at: string
          granted: boolean
          id: number
          ip_hash: string | null
          policy_version: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consent_type: string
          created_at?: string
          granted: boolean
          id?: never
          ip_hash?: string | null
          policy_version: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          consent_type?: string
          created_at?: string
          granted?: boolean
          id?: never
          ip_hash?: string | null
          policy_version?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_reservations: {
        Row: {
          cancelled_at: string | null
          created_at: string
          event_id: number
          id: number
          idempotency_key: string
          membership_id: number
          payment_status: string
          seats: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          event_id: number
          id?: never
          idempotency_key: string
          membership_id: number
          payment_status?: string
          seats?: number
          status?: string
          updated_at?: string
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          event_id?: number
          id?: never
          idempotency_key?: string
          membership_id?: number
          payment_status?: string
          seats?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_reservations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_reservations_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      event_tickets: {
        Row: {
          checked_in_at: string | null
          checked_in_by: string | null
          created_at: string
          id: number
          reservation_id: number
          ticket_code: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          checked_in_at?: string | null
          checked_in_by?: string | null
          created_at?: string
          id?: never
          reservation_id: number
          ticket_code: string
          token_hash: string
        }
        Update: {
          checked_in_at?: string | null
          checked_in_by?: string | null
          created_at?: string
          id?: never
          reservation_id?: number
          ticket_code?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_tickets_checked_in_by_fkey"
            columns: ["checked_in_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_tickets_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: true
            referencedRelation: "event_reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          capacity: number
          confirmed_count: number
          created_at: string
          created_by: string | null
          description_en: string
          description_fr: string
          ends_at: string
          id: number
          image_path: string | null
          price_centimes: number
          slug: string
          starts_at: string
          status: string
          store_id: number
          title_en: string
          title_fr: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity: number
          confirmed_count?: number
          created_at?: string
          created_by?: string | null
          description_en: string
          description_fr: string
          ends_at: string
          id?: never
          image_path?: string | null
          price_centimes?: number
          slug: string
          starts_at: string
          status?: string
          store_id: number
          title_en: string
          title_fr: string
          updated_at?: string
        }
        Update: {
          capacity?: number
          confirmed_count?: number
          created_at?: string
          created_by?: string | null
          description_en?: string
          description_fr?: string
          ends_at?: string
          id?: never
          image_path?: string | null
          price_centimes?: number
          slug?: string
          starts_at?: string
          status?: string
          store_id?: number
          title_en?: string
          title_fr?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_accounts: {
        Row: {
          id: number
          lifetime_points_earned: number
          membership_id: number
          negative_debt_points: number
          points_available: number
          points_held: number
          spend_carry_centimes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: never
          lifetime_points_earned?: number
          membership_id: number
          negative_debt_points?: number
          points_available?: number
          points_held?: number
          spend_carry_centimes?: number
          updated_at?: string
        }
        Update: {
          id?: never
          lifetime_points_earned?: number
          membership_id?: number
          negative_debt_points?: number
          points_available?: number
          points_held?: number
          spend_carry_centimes?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_accounts_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_ledger: {
        Row: {
          actor_id: string
          balance_after: number
          carry_after_centimes: number
          created_at: string
          entry_type: string
          id: number
          idempotency_key: string
          membership_id: number
          points_delta: number
          reason: string
          redemption_hold_id: number | null
          refund_id: number | null
          related_ledger_id: number | null
          rule_version_id: number
          sale_id: number | null
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          balance_after: number
          carry_after_centimes: number
          created_at?: string
          entry_type: string
          id?: never
          idempotency_key: string
          membership_id: number
          points_delta: number
          reason: string
          redemption_hold_id?: number | null
          refund_id?: number | null
          related_ledger_id?: number | null
          rule_version_id: number
          sale_id?: number | null
        }
        Update: {
          actor_id?: string
          balance_after?: number
          carry_after_centimes?: number
          created_at?: string
          entry_type?: string
          id?: never
          idempotency_key?: string
          membership_id?: number
          points_delta?: number
          reason?: string
          redemption_hold_id?: number | null
          refund_id?: number | null
          related_ledger_id?: number | null
          rule_version_id?: number
          sale_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_ledger_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_ledger_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_ledger_redemption_hold_id_fkey"
            columns: ["redemption_hold_id"]
            isOneToOne: false
            referencedRelation: "redemption_holds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_ledger_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "refunds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_ledger_related_ledger_id_fkey"
            columns: ["related_ledger_id"]
            isOneToOne: false
            referencedRelation: "loyalty_ledger"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_ledger_rule_version_id_fkey"
            columns: ["rule_version_id"]
            isOneToOne: false
            referencedRelation: "loyalty_rule_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_ledger_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_rule_versions: {
        Row: {
          activated_at: string | null
          allow_stacking: boolean
          carry_remainder: boolean
          created_at: string
          created_by: string | null
          id: number
          max_rewards_per_sale: number
          notes: string | null
          points_expiry_months: number | null
          points_per_step: number
          spend_step_centimes: number
          status: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          allow_stacking?: boolean
          carry_remainder?: boolean
          created_at?: string
          created_by?: string | null
          id?: never
          max_rewards_per_sale?: number
          notes?: string | null
          points_expiry_months?: number | null
          points_per_step?: number
          spend_step_centimes?: number
          status?: string
          version_number: number
        }
        Update: {
          activated_at?: string | null
          allow_stacking?: boolean
          carry_remainder?: boolean
          created_at?: string
          created_by?: string | null
          id?: never
          max_rewards_per_sale?: number
          notes?: string | null
          points_expiry_months?: number | null
          points_per_step?: number
          spend_step_centimes?: number
          status?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_rule_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      member_qr_tokens: {
        Row: {
          created_at: string
          expires_at: string
          id: number
          membership_id: number
          revoked_at: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: never
          membership_id: number
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: never
          membership_id?: number
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_qr_tokens_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          id: number
          joined_at: string
          member_code: string
          status: string
          tier_label: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: never
          joined_at?: string
          member_code: string
          status?: string
          tier_label?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          id?: never
          joined_at?: string
          member_code?: string
          status?: string
          tier_label?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          birthday_day: number | null
          birthday_month: number | null
          created_at: string
          full_name: string
          id: string
          phone: string | null
          preferred_locale: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birthday_day?: number | null
          birthday_month?: number | null
          created_at?: string
          full_name: string
          id: string
          phone?: string | null
          preferred_locale?: string
          updated_at?: string
        }
        Update: {
          birthday_day?: number | null
          birthday_month?: number | null
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
          preferred_locale?: string
          updated_at?: string
        }
        Relationships: []
      }
      redemption_holds: {
        Row: {
          consumed_by_sale_id: number | null
          created_at: string
          discount_centimes_snapshot: number
          eligible_scopes_snapshot: string[]
          expires_at: string
          id: number
          idempotency_key: string
          membership_id: number
          min_spend_centimes_snapshot: number
          points_reserved: number
          resolved_at: string | null
          reward_id: number
          rule_version_id: number
          status: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          consumed_by_sale_id?: number | null
          created_at?: string
          discount_centimes_snapshot: number
          eligible_scopes_snapshot: string[]
          expires_at: string
          id?: never
          idempotency_key: string
          membership_id: number
          min_spend_centimes_snapshot: number
          points_reserved: number
          resolved_at?: string | null
          reward_id: number
          rule_version_id: number
          status?: string
          token_hash: string
        }
        Update: {
          consumed_by_sale_id?: number | null
          created_at?: string
          discount_centimes_snapshot?: number
          eligible_scopes_snapshot?: string[]
          expires_at?: string
          id?: never
          idempotency_key?: string
          membership_id?: number
          min_spend_centimes_snapshot?: number
          points_reserved?: number
          resolved_at?: string | null
          reward_id?: number
          rule_version_id?: number
          status?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "redemption_holds_consumed_by_sale_id_fkey"
            columns: ["consumed_by_sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "redemption_holds_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "redemption_holds_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "rewards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "redemption_holds_rule_version_id_fkey"
            columns: ["rule_version_id"]
            isOneToOne: false
            referencedRelation: "loyalty_rule_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      refunds: {
        Row: {
          approved_by: string
          created_at: string
          debt_points_added: number
          external_refund_ref: string | null
          id: number
          idempotency_key: string
          points_restored: number
          points_reversed: number
          reason: string
          refunded_centimes: number
          sale_id: number
        }
        ComputedFields: never
        Insert: {
          approved_by: string
          created_at?: string
          debt_points_added?: number
          external_refund_ref?: string | null
          id?: never
          idempotency_key: string
          points_restored?: number
          points_reversed?: number
          reason: string
          refunded_centimes: number
          sale_id: number
        }
        Update: {
          approved_by?: string
          created_at?: string
          debt_points_added?: number
          external_refund_ref?: string | null
          id?: never
          idempotency_key?: string
          points_restored?: number
          points_reversed?: number
          reason?: string
          refunded_centimes?: number
          sale_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "refunds_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refunds_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      rewards: {
        Row: {
          code: string
          created_at: string
          description_en: string | null
          description_fr: string | null
          discount_centimes: number
          eligible_scopes: string[]
          id: number
          is_active: boolean
          is_draft: boolean
          min_eligible_spend_centimes: number
          points_cost: number
          sort_order: number
          title_en: string
          title_fr: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description_en?: string | null
          description_fr?: string | null
          discount_centimes: number
          eligible_scopes: string[]
          id?: never
          is_active?: boolean
          is_draft?: boolean
          min_eligible_spend_centimes?: number
          points_cost: number
          sort_order?: number
          title_en: string
          title_fr: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description_en?: string | null
          description_fr?: string | null
          discount_centimes?: number
          eligible_scopes?: string[]
          id?: never
          is_active?: boolean
          is_draft?: boolean
          min_eligible_spend_centimes?: number
          points_cost?: number
          sort_order?: number
          title_en?: string
          title_fr?: string
          updated_at?: string
        }
        Relationships: []
      }
      sale_items: {
        Row: {
          catalog_item_id: number | null
          catalog_variant_id: number | null
          id: number
          item_name_snapshot: string
          line_total_centimes: number
          quantity: number
          sale_id: number
          scope_snapshot: string
          unit_price_centimes: number
        }
        ComputedFields: never
        Insert: {
          catalog_item_id?: number | null
          catalog_variant_id?: number | null
          id?: never
          item_name_snapshot: string
          line_total_centimes: number
          quantity: number
          sale_id: number
          scope_snapshot: string
          unit_price_centimes: number
        }
        Update: {
          catalog_item_id?: number | null
          catalog_variant_id?: number | null
          id?: never
          item_name_snapshot?: string
          line_total_centimes?: number
          quantity?: number
          sale_id?: number
          scope_snapshot?: string
          unit_price_centimes?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_catalog_variant_id_fkey"
            columns: ["catalog_variant_id"]
            isOneToOne: false
            referencedRelation: "catalog_variants"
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
          carry_after_centimes: number
          carry_before_centimes: number
          created_at: string
          discount_centimes: number
          eligible_cafe_centimes: number
          eligible_merch_centimes: number
          eligible_net_spend_centimes: number
          external_receipt_id: string
          gross_centimes: number
          id: number
          idempotency_key: string
          membership_id: number
          net_paid_centimes: number
          points_earned: number
          points_redeemed: number
          reconciled_at: string | null
          reconciled_by: string | null
          recorded_by: string
          redemption_hold_id: number | null
          rule_version_id: number
          source: string
          status: string
          store_id: number
        }
        ComputedFields: never
        Insert: {
          carry_after_centimes?: number
          carry_before_centimes?: number
          created_at?: string
          discount_centimes?: number
          eligible_cafe_centimes?: number
          eligible_merch_centimes?: number
          eligible_net_spend_centimes: number
          external_receipt_id: string
          gross_centimes: number
          id?: never
          idempotency_key: string
          membership_id: number
          net_paid_centimes: number
          points_earned?: number
          points_redeemed?: number
          reconciled_at?: string | null
          reconciled_by?: string | null
          recorded_by: string
          redemption_hold_id?: number | null
          rule_version_id: number
          source?: string
          status?: string
          store_id: number
        }
        Update: {
          carry_after_centimes?: number
          carry_before_centimes?: number
          created_at?: string
          discount_centimes?: number
          eligible_cafe_centimes?: number
          eligible_merch_centimes?: number
          eligible_net_spend_centimes?: number
          external_receipt_id?: string
          gross_centimes?: number
          id?: never
          idempotency_key?: string
          membership_id?: number
          net_paid_centimes?: number
          points_earned?: number
          points_redeemed?: number
          reconciled_at?: string | null
          reconciled_by?: string | null
          recorded_by?: string
          redemption_hold_id?: number | null
          rule_version_id?: number
          source?: string
          status?: string
          store_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_reconciled_by_fkey"
            columns: ["reconciled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_redemption_hold_id_fkey"
            columns: ["redemption_hold_id"]
            isOneToOne: false
            referencedRelation: "redemption_holds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_rule_version_id_fkey"
            columns: ["rule_version_id"]
            isOneToOne: false
            referencedRelation: "loyalty_rule_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_roles: {
        Row: {
          created_at: string
          granted_by: string | null
          id: number
          is_active: boolean
          role: string
          store_id: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: never
          is_active?: boolean
          role: string
          store_id?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: never
          is_active?: boolean
          role?: string
          store_id?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_roles_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_roles_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          actor_id: string
          created_at: string
          id: number
          idempotency_key: string
          movement_type: string
          quantity_delta: number
          reason: string
          sale_id: number | null
          stock_after: number
          variant_id: number
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          id?: never
          idempotency_key: string
          movement_type: string
          quantity_delta: number
          reason: string
          sale_id?: number | null
          stock_after: number
          variant_id: number
        }
        Update: {
          actor_id?: string
          created_at?: string
          id?: never
          idempotency_key?: string
          movement_type?: string
          quantity_delta?: number
          reason?: string
          sale_id?: number | null
          stock_after?: number
          variant_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "catalog_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          city: string
          created_at: string
          id: number
          is_active: boolean
          name: string
          slug: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          city?: string
          created_at?: string
          id?: never
          is_active?: boolean
          name: string
          slug: string
          timezone?: string
        }
        Update: {
          city?: string
          created_at?: string
          id?: never
          is_active?: boolean
          name?: string
          slug?: string
          timezone?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cancel_event_reservation: {
        Args: { p_reservation_id: number }
        Returns: Json
      }
      check_in_event_ticket: {
        Args: { p_store_id: number; p_token_or_code: string }
        Returns: Json
      }
      issue_member_qr_token: { Args: Record<PropertyKey, never>; Returns: Json }
      lookup_member_for_staff: {
        Args: { p_query: string; p_store_id: number }
        Returns: Json
      }
      process_sale_refund: {
        Args: {
          p_external_refund_ref?: string
          p_idempotency_key: string
          p_reason: string
          p_refunded_centimes: number
          p_restore_redeemed_points?: boolean
          p_sale_id: number
        }
        Returns: Json
      }
      record_verified_sale: {
        Args: {
          p_eligible_cafe_centimes: number
          p_eligible_merch_centimes?: number
          p_external_receipt_id: string
          p_idempotency_key?: string
          p_membership_id: number
          p_non_eligible_centimes?: number
          p_redemption_hold_id?: number
          p_source?: string
          p_store_id: number
        }
        Returns: Json
      }
      release_reward_hold: { Args: { p_hold_id: number }; Returns: Json }
      reserve_event_spot: {
        Args: { p_event_id: number; p_idempotency_key: string }
        Returns: Json
      }
      reserve_reward_hold: {
        Args: { p_idempotency_key: string; p_reward_id: number }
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

