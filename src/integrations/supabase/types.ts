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
      agent_commands: {
        Row: {
          command: string
          created_at: string
          created_by: string | null
          executed_at: string | null
          id: string
          payload: NonNullable<Json>
          status: string
        }
        ComputedFields: never
        Insert: {
          command: string
          created_at?: string
          created_by?: string | null
          executed_at?: string | null
          id?: string
          payload?: NonNullable<Json>
          status?: string
        }
        Update: {
          command?: string
          created_at?: string
          created_by?: string | null
          executed_at?: string | null
          id?: string
          payload?: NonNullable<Json>
          status?: string
        }
        Relationships: []
      }
      agent_status: {
        Row: {
          agent_id: string
          last_heartbeat: string
          metadata: NonNullable<Json>
          status: string
          version: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id?: string
          last_heartbeat?: string
          metadata?: NonNullable<Json>
          status: string
          version?: string | null
        }
        Update: {
          agent_id?: string
          last_heartbeat?: string
          metadata?: NonNullable<Json>
          status?: string
          version?: string | null
        }
        Relationships: []
      }
      alert_delivery_claims: {
        Row: {
          claimed_at: string
          delivery_key: string
        }
        ComputedFields: never
        Insert: {
          claimed_at: string
          delivery_key: string
        }
        Update: {
          claimed_at?: string
          delivery_key?: string
        }
        Relationships: []
      }
      arb_stability_observations: {
        Row: {
          dedup_key: string
          first_seen: string
          last_seen: string
          quote_at: string
          signature: string
        }
        ComputedFields: never
        Insert: {
          dedup_key: string
          first_seen: string
          last_seen: string
          quote_at: string
          signature: string
        }
        Update: {
          dedup_key?: string
          first_seen?: string
          last_seen?: string
          quote_at?: string
          signature?: string
        }
        Relationships: []
      }
      arbs: {
        Row: {
          book_margin_pct: number
          created_at: string
          dedup_key: string
          detected_at: string
          event_name: string
          expires_at: string
          id: string
          is_acknowledged: boolean
          market_type: string
          outcomes: NonNullable<Json>
          required_total_stake: number
          tier: string
          total_arb_percent: number
        }
        ComputedFields: never
        Insert: {
          book_margin_pct?: number
          created_at?: string
          dedup_key: string
          detected_at?: string
          event_name: string
          expires_at?: string
          id?: string
          is_acknowledged?: boolean
          market_type: string
          outcomes: NonNullable<Json>
          required_total_stake: number
          tier?: string
          total_arb_percent: number
        }
        Update: {
          book_margin_pct?: number
          created_at?: string
          dedup_key?: string
          detected_at?: string
          event_name?: string
          expires_at?: string
          id?: string
          is_acknowledged?: boolean
          market_type?: string
          outcomes?: NonNullable<Json>
          required_total_stake?: number
          tier?: string
          total_arb_percent?: number
        }
        Relationships: []
      }
      balances: {
        Row: {
          account_label: string
          balance: number
          bookmaker: string
          last_updated: string
          pending_returns: number
        }
        ComputedFields: never
        Insert: {
          account_label: string
          balance?: number
          bookmaker: string
          last_updated?: string
          pending_returns?: number
        }
        Update: {
          account_label?: string
          balance?: number
          bookmaker?: string
          last_updated?: string
          pending_returns?: number
        }
        Relationships: []
      }
      bet_logs: {
        Row: {
          account_label: string
          arb_id: string | null
          bet_type: string
          bookmaker: string
          details: NonNullable<Json>
          id: string
          logged_at: string
          odds: number | null
          outcome: string
          result: string | null
          stake: number | null
        }
        ComputedFields: never
        Insert: {
          account_label: string
          arb_id?: string | null
          bet_type: string
          bookmaker: string
          details?: NonNullable<Json>
          id?: string
          logged_at?: string
          odds?: number | null
          outcome: string
          result?: string | null
          stake?: number | null
        }
        Update: {
          account_label?: string
          arb_id?: string | null
          bet_type?: string
          bookmaker?: string
          details?: NonNullable<Json>
          id?: string
          logged_at?: string
          odds?: number | null
          outcome?: string
          result?: string | null
          stake?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "bet_logs_arb_id_fkey"
            columns: ["arb_id"]
            isOneToOne: false
            referencedRelation: "arbs"
            referencedColumns: ["id"]
          },
        ]
      }
      bet_sessions: {
        Row: {
          arb_id: string | null
          created_at: string
          failed_legs: number
          hedge_details: Json | null
          id: string
          notes: string | null
          placed_legs: number
          status: string
          total_legs: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arb_id?: string | null
          created_at?: string
          failed_legs?: number
          hedge_details?: Json | null
          id?: string
          notes?: string | null
          placed_legs?: number
          status?: string
          total_legs?: number
          updated_at?: string
        }
        Update: {
          arb_id?: string | null
          created_at?: string
          failed_legs?: number
          hedge_details?: Json | null
          id?: string
          notes?: string | null
          placed_legs?: number
          status?: string
          total_legs?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bet_sessions_arb_id_fkey"
            columns: ["arb_id"]
            isOneToOne: false
            referencedRelation: "arbs"
            referencedColumns: ["id"]
          },
        ]
      }
      bookmaker_accounts: {
        Row: {
          bookmaker: string
          created_at: string
          id: string
          is_active: boolean
          label: string | null
        }
        ComputedFields: never
        Insert: {
          bookmaker: string
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string | null
        }
        Update: {
          bookmaker?: string
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string | null
        }
        Relationships: []
      }
      engine_runs: {
        Row: {
          arbs_detected: number
          duration_ms: number
          error: string | null
          id: number
          providers: string[]
          ran_at: string
        }
        ComputedFields: never
        Insert: {
          arbs_detected?: number
          duration_ms?: number
          error?: string | null
          id?: number
          providers?: string[]
          ran_at?: string
        }
        Update: {
          arbs_detected?: number
          duration_ms?: number
          error?: string | null
          id?: number
          providers?: string[]
          ran_at?: string
        }
        Relationships: []
      }
      executions: {
        Row: {
          arb_id: string | null
          calculated_stakes: NonNullable<Json>
          created_at: string
          created_by: string | null
          current_arb_percent: number
          current_edge_pct: number
          current_odds: NonNullable<Json>
          dedup_key: string | null
          detected_at: string
          error_message: string | null
          event_name: string
          id: string
          market_type: string
          min_edge_pct: number
          original_arb_percent: number
          original_odds: NonNullable<Json>
          status: string
          total_stake: number
          updated_at: string
          user_outcome: string | null
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          arb_id?: string | null
          calculated_stakes?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          current_arb_percent?: number
          current_edge_pct?: number
          current_odds?: NonNullable<Json>
          dedup_key?: string | null
          detected_at: string
          error_message?: string | null
          event_name: string
          id?: string
          market_type: string
          min_edge_pct?: number
          original_arb_percent?: number
          original_odds?: NonNullable<Json>
          status?: string
          total_stake?: number
          updated_at?: string
          user_outcome?: string | null
          verified_at?: string
        }
        Update: {
          arb_id?: string | null
          calculated_stakes?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          current_arb_percent?: number
          current_edge_pct?: number
          current_odds?: NonNullable<Json>
          dedup_key?: string | null
          detected_at?: string
          error_message?: string | null
          event_name?: string
          id?: string
          market_type?: string
          min_edge_pct?: number
          original_arb_percent?: number
          original_odds?: NonNullable<Json>
          status?: string
          total_stake?: number
          updated_at?: string
          user_outcome?: string | null
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "executions_arb_id_fkey"
            columns: ["arb_id"]
            isOneToOne: false
            referencedRelation: "arbs"
            referencedColumns: ["id"]
          },
        ]
      }
      live_events: {
        Row: {
          bookmaker_count: number
          event_date: string
          event_key: string
          event_name: string
          market_type: string
          outcomes: NonNullable<Json>
          sport: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bookmaker_count?: number
          event_date: string
          event_key: string
          event_name: string
          market_type: string
          outcomes?: NonNullable<Json>
          sport: string
          updated_at?: string
        }
        Update: {
          bookmaker_count?: number
          event_date?: string
          event_key?: string
          event_name?: string
          market_type?: string
          outcomes?: NonNullable<Json>
          sport?: string
          updated_at?: string
        }
        Relationships: []
      }
      master_fixtures: {
        Row: {
          away_team: string
          commenced_at: string | null
          created_at: string
          event_date: string
          external_ids: NonNullable<Json>
          home_team: string
          id: string
          is_completed: boolean
          sport: string
        }
        ComputedFields: never
        Insert: {
          away_team: string
          commenced_at?: string | null
          created_at?: string
          event_date: string
          external_ids?: NonNullable<Json>
          home_team: string
          id?: string
          is_completed?: boolean
          sport: string
        }
        Update: {
          away_team?: string
          commenced_at?: string | null
          created_at?: string
          event_date?: string
          external_ids?: NonNullable<Json>
          home_team?: string
          id?: string
          is_completed?: boolean
          sport?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          channel: string
          created_at: string
          error: string | null
          id: string
          kind: string
          payload: Json | null
          sent_at: string | null
          status: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          channel?: string
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          payload?: Json | null
          sent_at?: string | null
          status?: string
          title?: string | null
        }
        Update: {
          body?: string | null
          channel?: string
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          payload?: Json | null
          sent_at?: string | null
          status?: string
          title?: string | null
        }
        Relationships: []
      }
      phone_alert_devices: {
        Row: {
          enabled: boolean
          last_error: string | null
          min_value_edge: number
          token: string
          updated_at: string
          user_id: string
          value_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          last_error?: string | null
          min_value_edge?: number
          token: string
          updated_at?: string
          user_id: string
          value_enabled?: boolean
        }
        Update: {
          enabled?: boolean
          last_error?: string | null
          min_value_edge?: number
          token?: string
          updated_at?: string
          user_id?: string
          value_enabled?: boolean
        }
        Relationships: []
      }
      risk_settings: {
        Row: {
          account_label: string
          auto_stake_enabled: boolean
          bankroll: number
          kelly_fraction: number
          max_odds_drift_pct: number
          max_stake_abs: number
          max_stake_pct: number
          min_edge_pct: number
          min_stake_abs: number
          notify_enabled: boolean
          notify_min_edge_pct: number
          telegram_chat_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_label: string
          auto_stake_enabled?: boolean
          bankroll?: number
          kelly_fraction?: number
          max_odds_drift_pct?: number
          max_stake_abs?: number
          max_stake_pct?: number
          min_edge_pct?: number
          min_stake_abs?: number
          notify_enabled?: boolean
          notify_min_edge_pct?: number
          telegram_chat_id?: string | null
          updated_at?: string
        }
        Update: {
          account_label?: string
          auto_stake_enabled?: boolean
          bankroll?: number
          kelly_fraction?: number
          max_odds_drift_pct?: number
          max_stake_abs?: number
          max_stake_pct?: number
          min_edge_pct?: number
          min_stake_abs?: number
          notify_enabled?: boolean
          notify_min_edge_pct?: number
          telegram_chat_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      settlements: {
        Row: {
          arb_id: string | null
          away_score: number | null
          created_at: string
          event_name: string | null
          home_score: number | null
          id: string
          match_date: string | null
          profit: number
          settled_at: string
          theoretical_edge_pct: number
          theoretical_profit: number
          theoretical_stake: number
          total_returned: number
          total_staked: number
          winning_outcome: string | null
        }
        ComputedFields: never
        Insert: {
          arb_id?: string | null
          away_score?: number | null
          created_at?: string
          event_name?: string | null
          home_score?: number | null
          id?: string
          match_date?: string | null
          profit?: number
          settled_at?: string
          theoretical_edge_pct?: number
          theoretical_profit?: number
          theoretical_stake?: number
          total_returned?: number
          total_staked?: number
          winning_outcome?: string | null
        }
        Update: {
          arb_id?: string | null
          away_score?: number | null
          created_at?: string
          event_name?: string | null
          home_score?: number | null
          id?: string
          match_date?: string | null
          profit?: number
          settled_at?: string
          theoretical_edge_pct?: number
          theoretical_profit?: number
          theoretical_stake?: number
          total_returned?: number
          total_staked?: number
          winning_outcome?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "settlements_arb_id_fkey"
            columns: ["arb_id"]
            isOneToOne: false
            referencedRelation: "arbs"
            referencedColumns: ["id"]
          },
        ]
      }
      user_alert_settings: {
        Row: {
          created_at: string
          enabled: boolean
          last_error: string | null
          last_sent_at: string | null
          min_edge_pct: number
          min_value_edge: number
          setup_completed_at: string | null
          telegram_bot_token: string | null
          telegram_chat_id: string | null
          updated_at: string
          user_id: string
          value_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          last_error?: string | null
          last_sent_at?: string | null
          min_edge_pct?: number
          min_value_edge?: number
          setup_completed_at?: string | null
          telegram_bot_token?: string | null
          telegram_chat_id?: string | null
          updated_at?: string
          user_id: string
          value_enabled?: boolean
        }
        Update: {
          created_at?: string
          enabled?: boolean
          last_error?: string | null
          last_sent_at?: string | null
          min_edge_pct?: number
          min_value_edge?: number
          setup_completed_at?: string | null
          telegram_bot_token?: string | null
          telegram_chat_id?: string | null
          updated_at?: string
          user_id?: string
          value_enabled?: boolean
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      value_observations: {
        Row: {
          dedup_key: string
          first_seen: string
          last_seen: string
          quote_at: string
          signature: string
        }
        ComputedFields: never
        Insert: {
          dedup_key: string
          first_seen: string
          last_seen: string
          quote_at: string
          signature: string
        }
        Update: {
          dedup_key?: string
          first_seen?: string
          last_seen?: string
          quote_at?: string
          signature?: string
        }
        Relationships: []
      }
      value_opportunities: {
        Row: {
          bookmaker: string
          dedup_key: string
          edge_pct: number
          event_date: string
          event_name: string
          expires_at: string
          fair_probability: number
          first_seen: string
          market_type: string
          odds: number
          reference_count: number
          reference_spread: number
          selection: string
          signature: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          bookmaker: string
          dedup_key: string
          edge_pct: number
          event_date: string
          event_name: string
          expires_at: string
          fair_probability: number
          first_seen: string
          market_type: string
          odds: number
          reference_count: number
          reference_spread: number
          selection: string
          signature: string
          verified_at: string
        }
        Update: {
          bookmaker?: string
          dedup_key?: string
          edge_pct?: number
          event_date?: string
          event_name?: string
          expires_at?: string
          fair_probability?: number
          first_seen?: string
          market_type?: string
          odds?: number
          reference_count?: number
          reference_spread?: number
          selection?: string
          signature?: string
          verified_at?: string
        }
        Relationships: []
      }
      value_scan_state: {
        Row: {
          id: boolean
          observed_at: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          observed_at: string
        }
        Update: {
          id?: boolean
          observed_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_opportunity_alert: {
        Args: { delivery_key: string }
        Returns: boolean
      }
      confirm_long_term_arbs: {
        Args: { candidates: Json; observed_at: string }
        Returns: {
          dedup_key: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_operator: { Args: Record<PropertyKey, never>; Returns: boolean }
      persist_value_scan: {
        Args: { candidates: Json; scan_at: string }
        Returns: {
          bookmaker: string
          dedup_key: string
          edge_pct: number
          event_date: string
          event_name: string
          expires_at: string
          fair_probability: number
          first_seen: string
          market_type: string
          odds: number
          reference_count: number
          reference_spread: number
          selection: string
          signature: string
          verified_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "value_opportunities"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      register_phone_device: {
        Args: {
          device_token: string
          minimum_edge: number
          owner_id: string
          value_opt_in: boolean
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "operator" | "user"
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
      app_role: ["admin", "operator", "user"],
    },
  },
} as const
