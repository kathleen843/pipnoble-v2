type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<
        {
          id: string;
          email: string;
          full_name: string;
          role: "member" | "admin";
          created_at: string;
        },
        { id: string; email: string; full_name?: string; role?: "member" | "admin" }
      >;
      content_links: Table<
        {
          id: string;
          content_type: "course" | "bot";
          title: string;
          url: string;
          description: string;
          status: "draft" | "published" | "archived";
          created_at: string;
        },
        {
          content_type: "course" | "bot";
          title: string;
          url: string;
          description?: string;
          status?: "draft" | "published" | "archived";
          created_by?: string;
        }
      >;
      trading_pools: Table<
        {
          id: string;
          name: string;
          manager: string;
          markets: string;
          minimum_contribution: number;
          maximum_contribution: number;
          capacity: number;
          lock_days: number;
          terms: string;
          status: "draft" | "open" | "paused" | "closed";
          created_at: string;
        },
        {
          name: string;
          manager: string;
          markets: string;
          minimum_contribution: number;
          maximum_contribution: number;
          capacity: number;
          lock_days: number;
          terms?: string;
          status?: "draft" | "open" | "paused" | "closed";
          created_by?: string;
        }
      >;
      trading_signals: Table<
        {
          id: string;
          instrument: string;
          side: "buy" | "sell";
          entry: number;
          stop_loss: number;
          take_profit: number;
          commentary: string;
          status: "pending" | "published" | "rejected";
          submitted_by: string | null;
          moderated_by: string | null;
          moderated_at: string | null;
          created_at: string;
        },
        {
          instrument: string;
          side: "buy" | "sell";
          entry: number;
          stop_loss: number;
          take_profit: number;
          commentary?: string;
          status?: "pending" | "published" | "rejected";
          submitted_by?: string;
          moderated_by?: string | null;
          moderated_at?: string | null;
        }
      >;
      memberships: Table<
        {
          id: string;
          user_id: string;
          plan_name: string;
          status: string;
          current_period_end: string | null;
          created_at: string;
        },
        { user_id: string; plan_name: string; status?: string; current_period_end?: string | null }
      >;
      membership_payments: Table<
        {
          id: string;
          user_id: string;
          plan_name: string;
          provider: string;
          provider_reference: string;
          invoice_id: string | null;
          invoice_url: string | null;
          provider_payment_id: string | null;
          pay_currency: string | null;
          pay_amount: number | null;
          expires_at: string | null;
          amount: number;
          currency: string;
          status: string;
          created_at: string;
          updated_at: string;
          paid_at: string | null;
        },
        {
          user_id: string;
          plan_name: string;
          provider: string;
          provider_reference: string;
          invoice_id?: string | null;
          invoice_url?: string | null;
          provider_payment_id?: string | null;
          pay_currency?: string | null;
          pay_amount?: number | null;
          expires_at?: string | null;
          amount: number;
          currency: string;
          status?: string;
          updated_at?: string;
          paid_at?: string | null;
        }
      >;
      trading_accounts: Table<
        {
          id: string;
          user_id: string;
          metaapi_account_id: string;
          account_name: string;
          role: "PROVIDER" | "SUBSCRIBER";
          login: string;
          server: string;
          platform: "mt4" | "mt5";
          status: "connected" | "disconnected";
          created_at: string;
          updated_at: string;
        },
        {
          user_id: string;
          metaapi_account_id: string;
          account_name: string;
          role: "PROVIDER" | "SUBSCRIBER";
          login: string;
          server: string;
          platform: "mt4" | "mt5";
          status?: "connected" | "disconnected";
        }
      >;
      strategies: Table<
        {
          id: string;
          provider_account_id: string;
          metaapi_strategy_id: string;
          name: string;
          description: string;
          status: "draft" | "published" | "archived";
          created_at: string;
          updated_at: string;
        },
        {
          provider_account_id: string;
          metaapi_strategy_id: string;
          name: string;
          description?: string;
          status?: "draft" | "published" | "archived";
        }
      >;
      subscriptions: Table<
        {
          id: string;
          user_id: string;
          subscriber_account_id: string;
          strategy_id: string;
          multiplier: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        },
        {
          user_id: string;
          subscriber_account_id: string;
          strategy_id: string;
          multiplier?: number;
          is_active?: boolean;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      is_admin: { Args: Record<string, never>; Returns: boolean };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
