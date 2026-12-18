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
    PostgrestVersion: "12.2.3 (519615d)"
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
      todo_list: {
        Row: {
          created_at: string
          description: string | null
          done: boolean
          done_at: string | null
          id: number
          owner: string
          title: string
          urgent: boolean
        }
        Insert: {
          created_at?: string
          description?: string | null
          done?: boolean
          done_at?: string | null
          id?: number
          owner: string
          title: string
          urgent?: boolean
        }
        Update: {
          created_at?: string
          description?: string | null
          done?: boolean
          done_at?: string | null
          id?: number
          owner?: string
          title?: string
          urgent?: boolean
        }
        Relationships: []
      },
      organizations: {
        Row: {
          billing_canceled_at: string | null
          billing_email: string | null
          billing_frequency: Database["public"]["Enums"]["frequency"] | null
          billing_renewal_at: string | null
          created_at: string | null
          description: string | null
          id: string
          is_sso: boolean
          is_vip: boolean
          name: string
          plan: Database["public"]["Enums"]["plan"] | null
          seats: number | null
          settings: Json | null
          stripe_account_id: string | null
          updated_at: string | null
        }
        Insert: {
          billing_canceled_at?: string | null
          billing_email?: string | null
          billing_frequency?: Database["public"]["Enums"]["frequency"] | null
          billing_renewal_at?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_sso?: boolean
          is_vip?: boolean
          name: string
          plan?: Database["public"]["Enums"]["plan"] | null
          seats?: number | null
          settings?: Json | null
          stripe_account_id?: string | null
          updated_at?: string | null
        }
        Update: {
          billing_canceled_at?: string | null
          billing_email?: string | null
          billing_frequency?: Database["public"]["Enums"]["frequency"] | null
          billing_renewal_at?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_sso?: boolean
          is_vip?: boolean
          name?: string
          plan?: Database["public"]["Enums"]["plan"] | null
          seats?: number | null
          settings?: Json | null
          stripe_account_id?: string | null
          updated_at?: string | null
        }
        Relationships: []
      },
      profiles: {
        Row: {
          created_at: string | null
          email: string
          fistname: string | null
          id: string
          lastname: string | null
          marketing_preferences: Json | null
          phone: string | null
          start_guide: boolean
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          email: string
          fistname?: string | null
          id: string
          lastname?: string | null
          marketing_preferences?: Json | null
          phone?: string | null
          start_guide?: boolean
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          fistname?: string | null
          id?: string
          lastname?: string | null
          marketing_preferences?: Json | null
          phone?: string | null
          start_guide?: boolean
          updated_at?: string | null
        }
        Relationships: []
      },
      organization_profiles: {
        Row: {
          created_at: string | null
          id: string
          organization_id: string
          profile_id: string
          role: Database["public"]["Enums"]["user_role"]
          status: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          organization_id: string
          profile_id: string
          role?: Database["public"]["Enums"]["user_role"]
          status?: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          organization_id?: string
          profile_id?: string
          role?: Database["public"]["Enums"]["user_role"]
          status?: string
          updated_at?: string | null
        }
        Relationships: []
      },
      applications: {
        Row: {
          archived_at: string | null
          created_at: string | null
          created_by: string
          application_type_id: string | null
          description: string | null
          id: string
          organization_id: string
          owner_id: string
          retention_months: number | null
          status: string
          title: string
          updated_at: string | null
        }
        Insert: {
          archived_at?: string | null
          created_at?: string | null
          created_by: string
          application_type_id?: string | null
          description?: string | null
          id?: string
          organization_id: string
          owner_id: string
          retention_months?: number | null
          status?: string
          title: string
          updated_at?: string | null
        }
        Update: {
          archived_at?: string | null
          created_at?: string | null
          created_by?: string
          application_type_id?: string | null
          description?: string | null
          id?: string
          organization_id?: string
          owner_id?: string
          retention_months?: number | null
          status?: string
          title?: string
          updated_at?: string | null
        }
        Relationships: []
      },
      application_types: {
        Row: {
          id: string
          organization_id: string
          category: string
          name: string
          description: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          category: string
          name: string
          description?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          organization_id?: string
          category?: string
          name?: string
          description?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      },
      application_invitations: {
        Row: {
          application_id: string
          contact_id: string | null
          created_at: string | null
          id: string
          invited_by: string
          participant_type: string | null
          profile_id: string
        }
        Insert: {
          application_id: string
          contact_id?: string | null
          created_at?: string | null
          id?: string
          invited_by: string
          participant_type?: string | null
          profile_id: string
        }
        Update: {
          application_id?: string
          contact_id?: string | null
          created_at?: string | null
          id?: string
          invited_by?: string
          participant_type?: string | null
          profile_id?: string
        }
        Relationships: []
      },
      contacts: {
        Row: {
          created_at: string | null
          email: string
          firstname: string | null
          id: string
          lastname: string | null
          phone: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          email: string
          firstname?: string | null
          id?: string
          lastname?: string | null
          phone?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          firstname?: string | null
          id?: string
          lastname?: string | null
          phone?: string | null
          updated_at?: string | null
        }
        Relationships: []
      },
      organization_contacts: {
        Row: {
          contact_id: string
          created_at: string | null
          id: string
          organization_id: string
        }
        Insert: {
          contact_id: string
          created_at?: string | null
          id?: string
          organization_id: string
        }
        Update: {
          contact_id?: string
          created_at?: string | null
          id?: string
          organization_id?: string
        }
        Relationships: []
      },
      organization_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string | null
          email: string
          expires_at: string
          id: string
          invited_by: string
          organization_id: string
          role: Database["public"]["Enums"]["user_role"]
          token: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string | null
          email: string
          expires_at: string
          id?: string
          invited_by: string
          organization_id: string
          role?: Database["public"]["Enums"]["user_role"]
          token: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string | null
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["user_role"]
          token?: string
        }
        Relationships: []
      },
      organization_files: {
        Row: {
          id: string
          organization_id: string
          uploaded_by: string | null
          file_name: string
          file_path: string
          metadata: {
            type?: string;
            size?: number;
            encrypted?: boolean;
          }
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          uploaded_by?: string | null
          file_name: string
          file_path: string
          metadata?: {
            type?: string;
            size?: number;
            encrypted?: boolean;
          }
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          organization_id?: string
          uploaded_by?: string | null
          file_name?: string
          file_path?: string
          metadata?: {
            type?: string;
            size?: number;
            encrypted?: boolean;
          }
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      },
      files: {
        Row: {
          application_id: string
          created_at: string | null
          file_name: string
          file_path: string
          folder_id: string | null
          id: string
          metadata: {
            type?: string;
            size?: number;
            encrypted?: boolean;
          }
          room_id: string | null
          updated_at: string | null
          uploaded_by: string | null
        }
        Insert: {
          application_id: string
          created_at?: string | null
          file_name: string
          file_path: string
          folder_id?: string | null
          id?: string
          metadata?: {
            type?: string;
            size?: number;
            encrypted?: boolean;
          }
          room_id?: string | null
          updated_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          application_id?: string
          created_at?: string | null
          file_name?: string
          file_path?: string
          folder_id?: string | null
          id?: string
          metadata?: {
            type?: string;
            size?: number;
            encrypted?: boolean;
          }
          room_id?: string | null
          updated_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: []
      },
      folders: {
        Row: {
          application_id: string
          created_at: string | null
          created_by: string
          id: string
          name: string
          parent_id: string | null
          room_id: string | null
          updated_at: string | null
        }
        Insert: {
          application_id: string
          created_at?: string | null
          created_by: string
          id?: string
          name: string
          parent_id?: string | null
          room_id?: string | null
          updated_at?: string | null
        }
        Update: {
          application_id?: string
          created_at?: string | null
          created_by?: string
          id?: string
          name?: string
          parent_id?: string | null
          room_id?: string | null
          updated_at?: string | null
        }
        Relationships: []
      },
      rooms: {
        Row: {
          application_id: string
          created_at: string | null
          id: string
          participant_id: string | null
          room_type: string
          updated_at: string | null
        }
        Insert: {
          application_id: string
          created_at?: string | null
          id?: string
          participant_id?: string | null
          room_type: string
          updated_at?: string | null
        }
        Update: {
          application_id?: string
          created_at?: string | null
          id?: string
          participant_id?: string | null
          room_type?: string
          updated_at?: string | null
        }
        Relationships: []
      },
      required_document_slots: {
        Row: {
          application_type_id: string
          created_at: string | null
          document_type: string
          id: string
          is_global: boolean
          participant_type: string | null
          updated_at: string | null
        }
        Insert: {
          application_type_id: string
          created_at?: string | null
          document_type: string
          id?: string
          is_global?: boolean
          participant_type?: string | null
          updated_at?: string | null
        }
        Update: {
          application_type_id?: string
          created_at?: string | null
          document_type?: string
          id?: string
          is_global?: boolean
          participant_type?: string | null
          updated_at?: string | null
        }
        Relationships: []
      },
      application_messages: {
        Row: {
          id: string
          application_id: string
          sender_id: string
          content: string
          created_at: string
        }
        Insert: {
          id?: string
          application_id: string
          sender_id: string
          content: string
          created_at?: string
        }
        Update: {
          id?: string
          application_id?: string
          sender_id?: string
          content?: string
          created_at?: string
        }
        Relationships: []
      },
      required_documents: {
        Row: {
          application_id: string
          created_at: string | null
          file_id: string | null
          id: string
          participant_id: string | null
          slot_id: string
          status: string
          updated_at: string | null
        }
        Insert: {
          application_id: string
          created_at?: string | null
          file_id?: string | null
          id?: string
          participant_id?: string | null
          slot_id: string
          status?: string
          updated_at?: string | null
        }
        Update: {
          application_id?: string
          created_at?: string | null
          file_id?: string | null
          id?: string
          participant_id?: string | null
          slot_id?: string
          status?: string
          updated_at?: string | null
        }
        Relationships: []
      },
      activity_logs: {
        Row: {
          id: string
          application_id: string
          actor_id: string
          actor_role: string | null
          participant_type: string | null
          action: string
          metadata: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          application_id: string
          actor_id: string
          actor_role?: string | null
          participant_type?: string | null
          action: string
          metadata?: Json | null
          created_at?: string
        }
        Update: {
          id?: string
          application_id?: string
          actor_id?: string
          actor_role?: string | null
          participant_type?: string | null
          action?: string
          metadata?: Json | null
          created_at?: string
        }
        Relationships: []
      },
      notifications: {
        Row: {
          id: string
          user_id: string
          application_id: string
          activity_log_id: string
          action: string
          metadata: Json
          actor_id: string
          actor_role: string | null
          participant_type: string | null
          read_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          application_id: string
          activity_log_id: string
          action: string
          metadata?: Json
          actor_id: string
          actor_role?: string | null
          participant_type?: string | null
          read_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          application_id?: string
          activity_log_id?: string
          action?: string
          metadata?: Json
          actor_id?: string
          actor_role?: string | null
          participant_type?: string | null
          read_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      organization_storage_used_bytes: {
        Args: {
          p_organization_id: string
        }
        Returns: number
      }
    }
    Enums: {
      frequency: "monthly" | "annual"
      plan: "starter" | "standard" | "enterprise"
      user_role: "admin" | "advisor" | "customer"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const

export type ApplicationFile = Database["public"]["Tables"]["files"]["Row"];
export type OrganizationFile = {
  id: string;
  organization_id: string;
  uploaded_by: string | null;
  file_name: string;
  file_path: string;
  metadata: {
    type?: string;
    size?: number;
    encrypted?: boolean;
  };
  created_at: string | null;
  updated_at: string | null;
};
export type ApplicationFolder = Database["public"]["Tables"]["folders"]["Row"] & {
  children?: ApplicationFolder[];
};
export type Room = Database["public"]["Tables"]["rooms"]["Row"];
export type RequiredDocumentSlot = Database["public"]["Tables"]["required_document_slots"]["Row"];
export type RequiredDocument = Database["public"]["Tables"]["required_documents"]["Row"];
export type ActivityLog = Database["public"]["Tables"]["activity_logs"]["Row"];
export type NotificationRow = Database["public"]["Tables"]["notifications"]["Row"];

export type ActivityLogEntry = {
  id: string;
  actor_id: string;
  actor_role: string | null;
  participant_type: string | null;
  action: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
  actor: { fistname: string | null; lastname: string | null; email: string } | null;
  application_id?: string;
  read_at?: string | null;
};