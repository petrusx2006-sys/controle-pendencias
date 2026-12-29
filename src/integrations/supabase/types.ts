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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      access_attempt_counters: {
        Row: {
          attempts: number
          expires_at: string
          key: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          attempts: number
          expires_at: string
          key: string
          window_started_at: string
        }
        Update: {
          attempts?: number
          expires_at?: string
          key?: string
          window_started_at?: string
        }
        Relationships: []
      }
      app_state: {
        Row: {
          data: NonNullable<Json>
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          data: NonNullable<Json>
          id?: string
          updated_at?: string
        }
        Update: {
          data?: NonNullable<Json>
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      client_contacts: {
        Row: {
          bairro: string
          cep: string
          cidade: string
          client_id: string
          complemento: string
          cpf: string
          estado: string
          nome_completo: string
          numero: string
          rua: string
          submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bairro?: string
          cep?: string
          cidade?: string
          client_id: string
          complemento?: string
          cpf?: string
          estado?: string
          nome_completo?: string
          numero?: string
          rua?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          bairro?: string
          cep?: string
          cidade?: string
          client_id?: string
          complemento?: string
          cpf?: string
          estado?: string
          nome_completo?: string
          numero?: string
          rua?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      client_extra_requests: {
        Row: {
          client_id: string
          created_at: string
          id: string
          product_id: string
          qty: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          product_id: string
          qty: number
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          product_id?: string
          qty?: number
        }
        Relationships: []
      }
      client_links: {
        Row: {
          client_id: string
          created_at: string
          token: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          token?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          token?: string
        }
        Relationships: []
      }
      organizer_access: {
        Row: {
          created_at: string
          id: string
          password_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          password_hash: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          password_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      client_by_token: {
        Args: { _token: string }
        Returns: {
          bairro: string
          cep: string
          cidade: string
          client_id: string
          client_name: string
          complemento: string
          cpf: string
          estado: string
          items: Json
          nome_completo: string
          numero: string
          round_name: string
          rua: string
          submitted_at: string
        }[]
      }
      client_link_token: { Args: { _client_id: string }; Returns: string }
      consume_access_limit: {
        Args: { _key: string; _max: number; _seconds: number }
        Returns: boolean
      }
      extras_by_token: { Args: { _token: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      public_client_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          client_id: string
          client_name: string
          filled: boolean
          items: Json
          round_id: string
          round_name: string
          round_order: number
        }[]
      }
      submit_client_contact: {
        Args: {
          _bairro: string
          _cep: string
          _cidade: string
          _client_id: string
          _complemento: string
          _cpf: string
          _estado: string
          _nome_completo: string
          _numero: string
          _rua: string
        }
        Returns: undefined
      }
      submit_contact_by_token: {
        Args: {
          _bairro: string
          _cep: string
          _cidade: string
          _complemento: string
          _cpf: string
          _estado: string
          _nome_completo: string
          _numero: string
          _rua: string
          _token: string
        }
        Returns: undefined
      }
      submit_extras_by_token: {
        Args: { _items: Json; _token: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
