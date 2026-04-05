export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          wallet_address: string;
          display_name: string | null;
          trust_score: number;
          created_at: string;
        };
        Insert: {
          id: string;
          wallet_address: string;
          display_name?: string | null;
          trust_score?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          wallet_address?: string;
          display_name?: string | null;
          trust_score?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      carbon_credits: {
        Row: {
          id: string;
          owner_wallet: string;
          activity_type: Database["public"]["Enums"]["activity_type_enum"];
          carbon_tons: number;
          verification_hash: string;
          ipfs_image_url: string | null;
          ai_confidence_score: number;
          fraud_flagged: boolean;
          blockchain_token_id: string | null;
          status: Database["public"]["Enums"]["credit_status_enum"];
          created_at: string;
          verified_at: string | null;
        };
        Insert: {
          id?: string;
          owner_wallet: string;
          activity_type: Database["public"]["Enums"]["activity_type_enum"];
          carbon_tons: number;
          verification_hash: string;
          ipfs_image_url?: string | null;
          ai_confidence_score: number;
          fraud_flagged?: boolean;
          blockchain_token_id?: string | null;
          status?: Database["public"]["Enums"]["credit_status_enum"];
          created_at?: string;
          verified_at?: string | null;
        };
        Update: {
          id?: string;
          owner_wallet?: string;
          activity_type?: Database["public"]["Enums"]["activity_type_enum"];
          carbon_tons?: number;
          verification_hash?: string;
          ipfs_image_url?: string | null;
          ai_confidence_score?: number;
          fraud_flagged?: boolean;
          blockchain_token_id?: string | null;
          status?: Database["public"]["Enums"]["credit_status_enum"];
          created_at?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "carbon_credits_owner_wallet_fkey";
            columns: ["owner_wallet"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["wallet_address"];
          },
        ];
      };
      marketplace_listings: {
        Row: {
          id: string;
          credit_id: string;
          seller_wallet: string;
          price_eth: number;
          status: Database["public"]["Enums"]["listing_status_enum"];
          listed_at: string;
        };
        Insert: {
          id?: string;
          credit_id: string;
          seller_wallet: string;
          price_eth: number;
          status?: Database["public"]["Enums"]["listing_status_enum"];
          listed_at?: string;
        };
        Update: {
          id?: string;
          credit_id?: string;
          seller_wallet?: string;
          price_eth?: number;
          status?: Database["public"]["Enums"]["listing_status_enum"];
          listed_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "marketplace_listings_credit_id_fkey";
            columns: ["credit_id"];
            isOneToOne: false;
            referencedRelation: "carbon_credits";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "marketplace_listings_seller_wallet_fkey";
            columns: ["seller_wallet"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["wallet_address"];
          },
        ];
      };
      transactions: {
        Row: {
          id: string;
          listing_id: string;
          buyer_wallet: string;
          seller_wallet: string;
          price_eth: number;
          tx_hash: string;
          completed_at: string;
        };
        Insert: {
          id?: string;
          listing_id: string;
          buyer_wallet: string;
          seller_wallet: string;
          price_eth: number;
          tx_hash: string;
          completed_at?: string;
        };
        Update: {
          id?: string;
          listing_id?: string;
          buyer_wallet?: string;
          seller_wallet?: string;
          price_eth?: number;
          tx_hash?: string;
          completed_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transactions_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "marketplace_listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_buyer_wallet_fkey";
            columns: ["buyer_wallet"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["wallet_address"];
          },
          {
            foreignKeyName: "transactions_seller_wallet_fkey";
            columns: ["seller_wallet"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["wallet_address"];
          },
        ];
      };
      verification_logs: {
        Row: {
          id: string;
          credit_id: string;
          ai_result: Json;
          fraud_indicators: string[];
          confidence_score: number;
          satellite_verified: boolean;
          verifier_model: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          credit_id: string;
          ai_result: Json;
          fraud_indicators?: string[];
          confidence_score: number;
          satellite_verified?: boolean;
          verifier_model: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          credit_id?: string;
          ai_result?: Json;
          fraud_indicators?: string[];
          confidence_score?: number;
          satellite_verified?: boolean;
          verifier_model?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "verification_logs_credit_id_fkey";
            columns: ["credit_id"];
            isOneToOne: false;
            referencedRelation: "carbon_credits";
            referencedColumns: ["id"];
          },
        ];
      };
      security_alerts: {
        Row: {
          id: string;
          wallet_address: string;
          alert_type: string;
          risk_score: number;
          details: Json;
          resolved: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          wallet_address: string;
          alert_type: string;
          risk_score: number;
          details?: Json;
          resolved?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          wallet_address?: string;
          alert_type?: string;
          risk_score?: number;
          details?: Json;
          resolved?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "security_alerts_wallet_address_fkey";
            columns: ["wallet_address"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["wallet_address"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      activity_type_enum: "TREE_PLANTING" | "SOLAR" | "WIND" | "REFORESTATION";
      credit_status_enum: "PENDING" | "VERIFIED" | "RETIRED" | "FLAGGED";
      listing_status_enum: "ACTIVE" | "SOLD" | "CANCELLED";
    };
    CompositeTypes: Record<string, never>;
  };
};
