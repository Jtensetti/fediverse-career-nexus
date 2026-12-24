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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      activities: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          payload: NonNullable<Json>
          type: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          type: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "follower_batch_stats"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "activities_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "mastodon_accounts"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "activities_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "public_actors"
            referencedColumns: ["id"]
          },
        ]
      }
      actor_followers: {
        Row: {
          created_at: string
          follow_activity_id: string | null
          follower_actor_url: string
          id: string
          local_actor_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follow_activity_id?: string | null
          follower_actor_url: string
          id?: string
          local_actor_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          follow_activity_id?: string | null
          follower_actor_url?: string
          id?: string
          local_actor_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "actor_followers_local_actor_id_fkey"
            columns: ["local_actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actor_followers_local_actor_id_fkey"
            columns: ["local_actor_id"]
            isOneToOne: false
            referencedRelation: "follower_batch_stats"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "actor_followers_local_actor_id_fkey"
            columns: ["local_actor_id"]
            isOneToOne: false
            referencedRelation: "mastodon_accounts"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "actor_followers_local_actor_id_fkey"
            columns: ["local_actor_id"]
            isOneToOne: false
            referencedRelation: "public_actors"
            referencedColumns: ["id"]
          },
        ]
      }
      actors: {
        Row: {
          also_known_as: string[] | null
          created_at: string
          follower_count: number | null
          following_count: number | null
          id: string
          is_remote: boolean | null
          manually_approves_followers: boolean
          moved_to: string | null
          preferred_username: string
          private_key: string | null
          public_key: string | null
          remote_actor_url: string | null
          remote_inbox_url: string | null
          status: string | null
          type: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          also_known_as?: string[] | null
          created_at?: string
          follower_count?: number | null
          following_count?: number | null
          id?: string
          is_remote?: boolean | null
          manually_approves_followers?: boolean
          moved_to?: string | null
          preferred_username: string
          private_key?: string | null
          public_key?: string | null
          remote_actor_url?: string | null
          remote_inbox_url?: string | null
          status?: string | null
          type?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          also_known_as?: string[] | null
          created_at?: string
          follower_count?: number | null
          following_count?: number | null
          id?: string
          is_remote?: boolean | null
          manually_approves_followers?: boolean
          moved_to?: string | null
          preferred_username?: string
          private_key?: string | null
          public_key?: string | null
          remote_actor_url?: string | null
          remote_inbox_url?: string | null
          status?: string | null
          type?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_actors_profiles"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_actors_profiles"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ap_objects: {
        Row: {
          attributed_to: string | null
          company_id: string | null
          content: Json | null
          content_warning: string | null
          created_at: string
          deleted_at: string | null
          id: string
          moderation_reason: string | null
          moderation_revision: string
          moderation_status: string
          published_at: string | null
          remote_object_id: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attributed_to?: string | null
          company_id?: string | null
          content?: Json | null
          content_warning?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          moderation_reason?: string | null
          moderation_revision?: string
          moderation_status?: string
          published_at?: string | null
          remote_object_id?: string | null
          type: string
          updated_at?: string
        }
        Update: {
          attributed_to?: string | null
          company_id?: string | null
          content?: Json | null
          content_warning?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          moderation_reason?: string | null
          moderation_revision?: string
          moderation_status?: string
          published_at?: string | null
          remote_object_id?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "follower_batch_stats"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "mastodon_accounts"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "public_actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ap_objects_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      article_authors: {
        Row: {
          article_id: string
          can_edit: boolean | null
          created_at: string
          id: string
          is_primary: boolean | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          article_id: string
          can_edit?: boolean | null
          created_at?: string
          id?: string
          is_primary?: boolean | null
          user_id: string
        }
        Update: {
          article_id?: string
          can_edit?: boolean | null
          created_at?: string
          id?: string
          is_primary?: boolean | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "article_authors_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
        ]
      }
      article_reactions: {
        Row: {
          article_id: string
          created_at: string
          emoji: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          article_id: string
          created_at?: string
          emoji: string
          id?: string
          user_id: string
        }
        Update: {
          article_id?: string
          created_at?: string
          emoji?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "article_reactions_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
        ]
      }
      articles: {
        Row: {
          company_id: string | null
          content: string
          cover_image_url: string | null
          created_at: string
          deleted_at: string | null
          excerpt: string | null
          id: string
          moderation_reason: string | null
          moderation_revision: string
          moderation_status: string
          published: boolean | null
          published_at: string | null
          search_vector: unknown
          slug: string | null
          tags: string[] | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          content: string
          cover_image_url?: string | null
          created_at?: string
          deleted_at?: string | null
          excerpt?: string | null
          id?: string
          moderation_reason?: string | null
          moderation_revision?: string
          moderation_status?: string
          published?: boolean | null
          published_at?: string | null
          search_vector?: never
          slug?: string | null
          tags?: string[] | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string | null
          content?: string
          cover_image_url?: string | null
          created_at?: string
          deleted_at?: string | null
          excerpt?: string | null
          id?: string
          moderation_reason?: string | null
          moderation_revision?: string
          moderation_status?: string
          published?: boolean | null
          published_at?: string | null
          search_vector?: never
          slug?: string | null
          tags?: string[] | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "articles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      atproto_auth_locks: {
        Row: {
          expires_at: string
          key_hash: string
          lease_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at?: string
          key_hash: string
          lease_id: string
        }
        Update: {
          expires_at?: string
          key_hash?: string
          lease_id?: string
        }
        Relationships: []
      }
      atproto_identities: {
        Row: {
          created_at: string
          did: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          did: string
          user_id: string
        }
        Update: {
          created_at?: string
          did?: string
          user_id?: string
        }
        Relationships: []
      }
      atproto_oauth_states: {
        Row: {
          browser_proof_hash: string
          encrypted_state: string
          expires_at: string
          state_hash: string
        }
        ComputedFields: never
        Insert: {
          browser_proof_hash: string
          encrypted_state: string
          expires_at?: string
          state_hash: string
        }
        Update: {
          browser_proof_hash?: string
          encrypted_state?: string
          expires_at?: string
          state_hash?: string
        }
        Relationships: []
      }
      auth_request_logs: {
        Row: {
          endpoint: string
          id: string
          ip: string
          timestamp: string
        }
        ComputedFields: never
        Insert: {
          endpoint: string
          id?: string
          ip: string
          timestamp?: string
        }
        Update: {
          endpoint?: string
          id?: string
          ip?: string
          timestamp?: string
        }
        Relationships: []
      }
      author_follows: {
        Row: {
          author_id: string
          created_at: string
          follower_id: string
          id: string
          source: string | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          created_at?: string
          follower_id: string
          id?: string
          source?: string | null
        }
        Update: {
          author_id?: string
          created_at?: string
          follower_id?: string
          id?: string
          source?: string | null
        }
        Relationships: []
      }
      blocked_actors: {
        Row: {
          actor_url: string
          created_at: string
          created_by: string | null
          reason: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          actor_url: string
          created_at?: string
          created_by?: string | null
          reason: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          actor_url?: string
          created_at?: string
          created_by?: string | null
          reason?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      blocked_domains: {
        Row: {
          created_at: string
          created_by: string | null
          host: string
          reason: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          host: string
          reason: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          host?: string
          reason?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      companies: {
        Row: {
          banner_url: string | null
          claim_status: Database["public"]["Enums"]["company_claim_status"]
          created_at: string
          description: string | null
          employee_count: number
          follower_count: number
          founded_year: number | null
          id: string
          industry: string | null
          is_active: boolean
          last_post_at: string | null
          location: string | null
          logo_url: string | null
          name: string
          search_vector: unknown
          size: Database["public"]["Enums"]["company_size"] | null
          slug: string
          tagline: string | null
          updated_at: string
          verified_at: string | null
          verified_method: string | null
          website: string | null
        }
        ComputedFields: never
        Insert: {
          banner_url?: string | null
          claim_status?: Database["public"]["Enums"]["company_claim_status"]
          created_at?: string
          description?: string | null
          employee_count?: number
          follower_count?: number
          founded_year?: number | null
          id?: string
          industry?: string | null
          is_active?: boolean
          last_post_at?: string | null
          location?: string | null
          logo_url?: string | null
          name: string
          search_vector?: unknown
          size?: Database["public"]["Enums"]["company_size"] | null
          slug: string
          tagline?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_method?: string | null
          website?: string | null
        }
        Update: {
          banner_url?: string | null
          claim_status?: Database["public"]["Enums"]["company_claim_status"]
          created_at?: string
          description?: string | null
          employee_count?: number
          follower_count?: number
          founded_year?: number | null
          id?: string
          industry?: string | null
          is_active?: boolean
          last_post_at?: string | null
          location?: string | null
          logo_url?: string | null
          name?: string
          search_vector?: unknown
          size?: Database["public"]["Enums"]["company_size"] | null
          slug?: string
          tagline?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_method?: string | null
          website?: string | null
        }
        Relationships: []
      }
      company_audit_log: {
        Row: {
          action: string
          actor_user_id: string
          company_id: string
          created_at: string
          id: string
          metadata: Json | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id: string
          company_id: string
          created_at?: string
          id?: string
          metadata?: Json | null
        }
        Update: {
          action?: string
          actor_user_id?: string
          company_id?: string
          created_at?: string
          id?: string
          metadata?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "company_audit_log_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_claim_requests: {
        Row: {
          company_id: string
          created_at: string
          evidence: Json | null
          id: string
          requester_user_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["claim_request_status"]
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          evidence?: Json | null
          id?: string
          requester_user_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["claim_request_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          evidence?: Json | null
          id?: string
          requester_user_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["claim_request_status"]
        }
        Relationships: [
          {
            foreignKeyName: "company_claim_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_employees: {
        Row: {
          company_id: string
          created_at: string
          employment_type: Database["public"]["Enums"]["employment_type"]
          end_date: string | null
          id: string
          is_verified: boolean
          start_date: string
          title: string
          updated_at: string
          user_id: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          employment_type?: Database["public"]["Enums"]["employment_type"]
          end_date?: string | null
          id?: string
          is_verified?: boolean
          start_date: string
          title: string
          updated_at?: string
          user_id: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          employment_type?: Database["public"]["Enums"]["employment_type"]
          end_date?: string | null
          id?: string
          is_verified?: boolean
          start_date?: string
          title?: string
          updated_at?: string
          user_id?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_employees_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_followers: {
        Row: {
          company_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_followers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_roles: {
        Row: {
          company_id: string
          created_at: string
          id: string
          role: Database["public"]["Enums"]["company_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["company_role"]
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["company_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_roles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      content_reports: {
        Row: {
          content_id: string
          content_type: string
          created_at: string
          details: string | null
          id: string
          reason: string
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_type: string
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reporter_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          content_id?: string
          content_type?: string
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: []
      }
      content_review_decisions: {
        Row: {
          action: string
          actor_id: string | null
          content_id: string
          content_kind: string
          created_at: string
          explanation: string
          id: string
          revision: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          content_id: string
          content_kind: string
          created_at?: string
          explanation: string
          id?: string
          revision: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          content_id?: string
          content_kind?: string
          created_at?: string
          explanation?: string
          id?: string
          revision?: string
        }
        Relationships: []
      }
      custom_feeds: {
        Row: {
          created_at: string | null
          description: string | null
          icon: string | null
          id: string
          is_public: boolean | null
          name: string
          position: number | null
          rules: NonNullable<Json>
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_public?: boolean | null
          name: string
          position?: number | null
          rules?: NonNullable<Json>
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_public?: boolean | null
          name?: string
          position?: number | null
          rules?: NonNullable<Json>
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_feeds_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_feeds_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cv_sections: {
        Row: {
          content: Json | null
          created_at: string
          display_order: number | null
          id: string
          section_type: string
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: Json | null
          created_at?: string
          display_order?: number | null
          id?: string
          section_type: string
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: Json | null
          created_at?: string
          display_order?: number | null
          id?: string
          section_type?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      deletion_media: {
        Row: {
          archived_path: string | null
          bucket_id: string
          last_attempt_at: string | null
          name: string
          object_id: string
          request_id: string
          source_removed: boolean
        }
        ComputedFields: never
        Insert: {
          archived_path?: string | null
          bucket_id: string
          last_attempt_at?: string | null
          name: string
          object_id: string
          request_id: string
          source_removed?: boolean
        }
        Update: {
          archived_path?: string | null
          bucket_id?: string
          last_attempt_at?: string | null
          name?: string
          object_id?: string
          request_id?: string
          source_removed?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "deletion_media_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "deletion_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      deletion_requests: {
        Row: {
          attempts: number
          auth_banned: boolean
          claimed_at: string | null
          encrypted_payload: string
          id: string
          kind: string
          last_error: string | null
          lease_id: string | null
          owner_id: string
          purge_after: string
          requested_at: string
          state: string
          subject_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          auth_banned?: boolean
          claimed_at?: string | null
          encrypted_payload: string
          id?: string
          kind: string
          last_error?: string | null
          lease_id?: string | null
          owner_id: string
          purge_after?: string
          requested_at?: string
          state?: string
          subject_id: string
        }
        Update: {
          attempts?: number
          auth_banned?: boolean
          claimed_at?: string | null
          encrypted_payload?: string
          id?: string
          kind?: string
          last_error?: string | null
          lease_id?: string | null
          owner_id?: string
          purge_after?: string
          requested_at?: string
          state?: string
          subject_id?: string
        }
        Relationships: []
      }
      dsa_access_tokens: {
        Row: {
          case_id: string
          created_at: string
          expires_at: string
          outbox_id: string
          party: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          case_id: string
          created_at?: string
          expires_at: string
          outbox_id: string
          party: string
          token_hash: string
        }
        Update: {
          case_id?: string
          created_at?: string
          expires_at?: string
          outbox_id?: string
          party?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "dsa_access_tokens_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "dsa_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dsa_access_tokens_outbox_id_fkey"
            columns: ["outbox_id"]
            isOneToOne: false
            referencedRelation: "dsa_outbox"
            referencedColumns: ["id"]
          },
        ]
      }
      dsa_appeals: {
        Row: {
          case_id: string
          created_at: string
          decision_id: string
          id: string
          party: string
          resolved_by_decision: string | null
          statement: string
          status: string
        }
        ComputedFields: never
        Insert: {
          case_id: string
          created_at?: string
          decision_id: string
          id?: string
          party: string
          resolved_by_decision?: string | null
          statement: string
          status?: string
        }
        Update: {
          case_id?: string
          created_at?: string
          decision_id?: string
          id?: string
          party?: string
          resolved_by_decision?: string | null
          statement?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "dsa_appeals_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "dsa_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dsa_appeals_decision_id_fkey"
            columns: ["decision_id"]
            isOneToOne: false
            referencedRelation: "dsa_decisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dsa_appeals_resolved_by_decision_fkey"
            columns: ["resolved_by_decision"]
            isOneToOne: false
            referencedRelation: "dsa_decisions"
            referencedColumns: ["id"]
          },
        ]
      }
      dsa_cases: {
        Row: {
          affected_remote: string | null
          affected_user_id: string | null
          assigned_to: string | null
          automated_detection: boolean
          category: string
          content_id: string | null
          content_report_id: string | null
          content_type: string | null
          content_url: string | null
          country: string | null
          created_at: string
          decided_at: string | null
          due_at: string | null
          erased_at: string | null
          explanation: string | null
          good_faith: boolean
          id: string
          identity_withheld: boolean
          kind: string
          language: string
          priority: string
          public_ref: string
          reporter_email: string | null
          reporter_name: string | null
          reporter_user_id: string | null
          source: string
          status: string
        }
        ComputedFields: never
        Insert: {
          affected_remote?: string | null
          affected_user_id?: string | null
          assigned_to?: string | null
          automated_detection?: boolean
          category?: string
          content_id?: string | null
          content_report_id?: string | null
          content_type?: string | null
          content_url?: string | null
          country?: string | null
          created_at?: string
          decided_at?: string | null
          due_at?: string | null
          erased_at?: string | null
          explanation?: string | null
          good_faith?: boolean
          id?: string
          identity_withheld?: boolean
          kind?: string
          language?: string
          priority?: string
          public_ref: string
          reporter_email?: string | null
          reporter_name?: string | null
          reporter_user_id?: string | null
          source: string
          status?: string
        }
        Update: {
          affected_remote?: string | null
          affected_user_id?: string | null
          assigned_to?: string | null
          automated_detection?: boolean
          category?: string
          content_id?: string | null
          content_report_id?: string | null
          content_type?: string | null
          content_url?: string | null
          country?: string | null
          created_at?: string
          decided_at?: string | null
          due_at?: string | null
          erased_at?: string | null
          explanation?: string | null
          good_faith?: boolean
          id?: string
          identity_withheld?: boolean
          kind?: string
          language?: string
          priority?: string
          public_ref?: string
          reporter_email?: string | null
          reporter_name?: string | null
          reporter_user_id?: string | null
          source?: string
          status?: string
        }
        Relationships: []
      }
      dsa_content_restrictions: {
        Row: {
          case_id: string
          content_id: string
          content_kind: string
          decision_id: string
          ends_at: string | null
          hidden_at: string
          hidden_by: string
          id: string
          lift_outcome: string | null
          lift_reason: string | null
          lifted_at: string | null
          lifted_by: string | null
          lifted_decision_id: string | null
          revision_at_hide: string
          underlying_status: string
        }
        ComputedFields: never
        Insert: {
          case_id: string
          content_id: string
          content_kind: string
          decision_id: string
          ends_at?: string | null
          hidden_at?: string
          hidden_by: string
          id?: string
          lift_outcome?: string | null
          lift_reason?: string | null
          lifted_at?: string | null
          lifted_by?: string | null
          lifted_decision_id?: string | null
          revision_at_hide: string
          underlying_status: string
        }
        Update: {
          case_id?: string
          content_id?: string
          content_kind?: string
          decision_id?: string
          ends_at?: string | null
          hidden_at?: string
          hidden_by?: string
          id?: string
          lift_outcome?: string | null
          lift_reason?: string | null
          lifted_at?: string | null
          lifted_by?: string | null
          lifted_decision_id?: string | null
          revision_at_hide?: string
          underlying_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "dsa_content_restrictions_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "dsa_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dsa_content_restrictions_decision_id_fkey"
            columns: ["decision_id"]
            isOneToOne: false
            referencedRelation: "dsa_decisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dsa_content_restrictions_lifted_decision_id_fkey"
            columns: ["lifted_decision_id"]
            isOneToOne: false
            referencedRelation: "dsa_decisions"
            referencedColumns: ["id"]
          },
        ]
      }
      dsa_decisions: {
        Row: {
          affected_notified: boolean
          automated_decision: boolean
          automated_detection: boolean
          basis: string
          basis_reference: string | null
          case_id: string
          created_at: string
          decided_by: string
          duration: string | null
          duration_days: number | null
          duration_indefinite: boolean
          explanation: string
          facts: string
          id: string
          implementation: string
          implementation_note: string | null
          implementation_outcome: string | null
          implementation_proof: string | null
          implemented_at: string | null
          implemented_by: string | null
          level: number
          measure: string
          moderation_action_id: string | null
          reporter_note: string | null
          review_result: string | null
          scope: string | null
          source_kind: string
        }
        ComputedFields: never
        Insert: {
          affected_notified?: boolean
          automated_decision?: boolean
          automated_detection?: boolean
          basis: string
          basis_reference?: string | null
          case_id: string
          created_at?: string
          decided_by: string
          duration?: string | null
          duration_days?: number | null
          duration_indefinite?: boolean
          explanation: string
          facts: string
          id?: string
          implementation: string
          implementation_note?: string | null
          implementation_outcome?: string | null
          implementation_proof?: string | null
          implemented_at?: string | null
          implemented_by?: string | null
          level: number
          measure: string
          moderation_action_id?: string | null
          reporter_note?: string | null
          review_result?: string | null
          scope?: string | null
          source_kind: string
        }
        Update: {
          affected_notified?: boolean
          automated_decision?: boolean
          automated_detection?: boolean
          basis?: string
          basis_reference?: string | null
          case_id?: string
          created_at?: string
          decided_by?: string
          duration?: string | null
          duration_days?: number | null
          duration_indefinite?: boolean
          explanation?: string
          facts?: string
          id?: string
          implementation?: string
          implementation_note?: string | null
          implementation_outcome?: string | null
          implementation_proof?: string | null
          implemented_at?: string | null
          implemented_by?: string | null
          level?: number
          measure?: string
          moderation_action_id?: string | null
          reporter_note?: string | null
          review_result?: string | null
          scope?: string | null
          source_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "dsa_decisions_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "dsa_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      dsa_events: {
        Row: {
          actor_id: string | null
          case_id: string | null
          created_at: string
          detail: NonNullable<Json>
          id: number
          kind: string
          order_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          case_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          kind: string
          order_id?: string | null
        }
        Update: {
          actor_id?: string | null
          case_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          kind?: string
          order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dsa_events_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "dsa_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dsa_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "dsa_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      dsa_orders: {
        Row: {
          article: string
          authority_contact: string | null
          authority_country: string | null
          authority_name: string
          content_url: string | null
          created_at: string
          created_by: string
          deadline_at: string | null
          disclosure_delay_reason: string | null
          disclosure_delay_until: string | null
          effect_given: string | null
          id: string
          legal_basis: string
          order_reference: string | null
          public_ref: string
          receipt_confirmed_at: string | null
          received_at: string
          received_via: string | null
          responded_at: string | null
          responded_by: string | null
          response_summary: string | null
          scope: string
          status: string
          target_user_id: string | null
          territory: string | null
          user_informed_at: string | null
          user_informed_by: string | null
          verification_note: string | null
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          article: string
          authority_contact?: string | null
          authority_country?: string | null
          authority_name: string
          content_url?: string | null
          created_at?: string
          created_by: string
          deadline_at?: string | null
          disclosure_delay_reason?: string | null
          disclosure_delay_until?: string | null
          effect_given?: string | null
          id?: string
          legal_basis: string
          order_reference?: string | null
          public_ref: string
          receipt_confirmed_at?: string | null
          received_at: string
          received_via?: string | null
          responded_at?: string | null
          responded_by?: string | null
          response_summary?: string | null
          scope: string
          status?: string
          target_user_id?: string | null
          territory?: string | null
          user_informed_at?: string | null
          user_informed_by?: string | null
          verification_note?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          article?: string
          authority_contact?: string | null
          authority_country?: string | null
          authority_name?: string
          content_url?: string | null
          created_at?: string
          created_by?: string
          deadline_at?: string | null
          disclosure_delay_reason?: string | null
          disclosure_delay_until?: string | null
          effect_given?: string | null
          id?: string
          legal_basis?: string
          order_reference?: string | null
          public_ref?: string
          receipt_confirmed_at?: string | null
          received_at?: string
          received_via?: string | null
          responded_at?: string | null
          responded_by?: string | null
          response_summary?: string | null
          scope?: string
          status?: string
          target_user_id?: string | null
          territory?: string | null
          user_informed_at?: string | null
          user_informed_by?: string | null
          verification_note?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: []
      }
      dsa_outbox: {
        Row: {
          attempts: number
          case_id: string
          claimed_at: string | null
          created_at: string
          decision_id: string | null
          dedupe_key: string
          id: string
          last_error: string | null
          next_attempt_at: string
          party: string
          recipient_email: string | null
          recipient_user_id: string | null
          sent_at: string | null
          state: string
          template: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          case_id: string
          claimed_at?: string | null
          created_at?: string
          decision_id?: string | null
          dedupe_key: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          party: string
          recipient_email?: string | null
          recipient_user_id?: string | null
          sent_at?: string | null
          state?: string
          template: string
        }
        Update: {
          attempts?: number
          case_id?: string
          claimed_at?: string | null
          created_at?: string
          decision_id?: string | null
          dedupe_key?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          party?: string
          recipient_email?: string | null
          recipient_user_id?: string | null
          sent_at?: string | null
          state?: string
          template?: string
        }
        Relationships: [
          {
            foreignKeyName: "dsa_outbox_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "dsa_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dsa_outbox_decision_id_fkey"
            columns: ["decision_id"]
            isOneToOne: false
            referencedRelation: "dsa_decisions"
            referencedColumns: ["id"]
          },
        ]
      }
      dsa_rate_limits: {
        Row: {
          key_hash: string
          requests: number
          window_start: string
        }
        ComputedFields: never
        Insert: {
          key_hash: string
          requests?: number
          window_start: string
        }
        Update: {
          key_hash?: string
          requests?: number
          window_start?: string
        }
        Relationships: []
      }
      education: {
        Row: {
          created_at: string
          degree: string
          end_year: number | null
          field: string | null
          id: string
          institution: string
          start_year: number | null
          updated_at: string
          user_id: string
          verification_status: string | null
          verification_token: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          degree: string
          end_year?: number | null
          field?: string | null
          id?: string
          institution: string
          start_year?: number | null
          updated_at?: string
          user_id: string
          verification_status?: string | null
          verification_token?: string | null
        }
        Update: {
          created_at?: string
          degree?: string
          end_year?: number | null
          field?: string | null
          id?: string
          institution?: string
          start_year?: number | null
          updated_at?: string
          user_id?: string
          verification_status?: string | null
          verification_token?: string | null
        }
        Relationships: []
      }
      email_verification_tokens: {
        Row: {
          expires_at: string
          id: string
          token: string
          used_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          id?: string
          token: string
          used_at?: string | null
          user_id?: string | null
        }
        Update: {
          expires_at?: string
          id?: string
          token?: string
          used_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      event_invitations: {
        Row: {
          created_at: string
          event_id: string
          id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_invitations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_invitations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_invitations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_rsvps: {
        Row: {
          created_at: string
          event_id: string
          id: string
          status: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          status?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          status?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_rsvps_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          cover_image_url: string | null
          created_at: string
          description: string | null
          end_date: string | null
          id: string
          is_online: boolean | null
          location: string | null
          max_attendees: number | null
          meeting_url: string | null
          search_vector: unknown
          start_date: string
          title: string
          updated_at: string
          user_id: string
          visibility: string | null
        }
        ComputedFields: never
        Insert: {
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          is_online?: boolean | null
          location?: string | null
          max_attendees?: number | null
          meeting_url?: string | null
          search_vector?: never
          start_date: string
          title: string
          updated_at?: string
          user_id: string
          visibility?: string | null
        }
        Update: {
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          is_online?: boolean | null
          location?: string | null
          max_attendees?: number | null
          meeting_url?: string | null
          search_vector?: never
          start_date?: string
          title?: string
          updated_at?: string
          user_id?: string
          visibility?: string | null
        }
        Relationships: []
      }
      experiences: {
        Row: {
          company: string
          company_domain: string | null
          created_at: string
          description: string | null
          end_date: string | null
          id: string
          is_current_role: boolean | null
          location: string | null
          start_date: string | null
          title: string
          updated_at: string
          user_id: string
          verification_status: string | null
          verification_token: string | null
        }
        ComputedFields: never
        Insert: {
          company: string
          company_domain?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          is_current_role?: boolean | null
          location?: string | null
          start_date?: string | null
          title: string
          updated_at?: string
          user_id: string
          verification_status?: string | null
          verification_token?: string | null
        }
        Update: {
          company?: string
          company_domain?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          is_current_role?: boolean | null
          location?: string | null
          start_date?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          verification_status?: string | null
          verification_token?: string | null
        }
        Relationships: []
      }
      federated_identities: {
        Row: {
          created_at: string
          instance_domain: string
          remote_account_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          instance_domain: string
          remote_account_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          instance_domain?: string
          remote_account_id?: string
          user_id?: string
        }
        Relationships: []
      }
      federated_likes: {
        Row: {
          activity_id: string
          actor_id: string
          created_at: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          actor_id: string
          created_at?: string
          target_id: string
        }
        Update: {
          activity_id?: string
          actor_id?: string
          created_at?: string
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "federated_likes_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federated_likes_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "follower_batch_stats"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "federated_likes_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "mastodon_accounts"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "federated_likes_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "public_actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federated_likes_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "ap_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federated_likes_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "federated_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federated_likes_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "federated_posts_with_moderation"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federated_likes_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "federation_public_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federated_likes_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "mastodon_statuses"
            referencedColumns: ["object_id"]
          },
        ]
      }
      federated_oauth_states: {
        Row: {
          code_verifier: string
          created_at: string
          expires_at: string
          instance_domain: string
          link_user_id: string | null
          redirect_uri: string
          state_hash: string
          username: string
        }
        ComputedFields: never
        Insert: {
          code_verifier: string
          created_at?: string
          expires_at?: string
          instance_domain: string
          link_user_id?: string | null
          redirect_uri: string
          state_hash: string
          username: string
        }
        Update: {
          code_verifier?: string
          created_at?: string
          expires_at?: string
          instance_domain?: string
          link_user_id?: string | null
          redirect_uri?: string
          state_hash?: string
          username?: string
        }
        Relationships: []
      }
      federated_sessions: {
        Row: {
          access_token_encrypted: string
          created_at: string | null
          id: string
          last_verified_at: string | null
          profile_id: string | null
          refresh_token_encrypted: string | null
          remote_actor_url: string
          remote_instance: string
          token_expires_at: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          access_token_encrypted: string
          created_at?: string | null
          id?: string
          last_verified_at?: string | null
          profile_id?: string | null
          refresh_token_encrypted?: string | null
          remote_actor_url: string
          remote_instance: string
          token_expires_at?: string | null
          updated_at?: string | null
        }
        Update: {
          access_token_encrypted?: string
          created_at?: string | null
          id?: string
          last_verified_at?: string | null
          profile_id?: string | null
          refresh_token_encrypted?: string | null
          remote_actor_url?: string
          remote_instance?: string
          token_expires_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "federated_sessions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federated_sessions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      federation_alerts: {
        Row: {
          acknowledged_at: string | null
          alert_type: string
          created_at: string | null
          id: string
          message: string
          metadata: Json | null
          severity: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          alert_type: string
          created_at?: string | null
          id?: string
          message: string
          metadata?: Json | null
          severity: string
        }
        Update: {
          acknowledged_at?: string | null
          alert_type?: string
          created_at?: string | null
          id?: string
          message?: string
          metadata?: Json | null
          severity?: string
        }
        Relationships: []
      }
      federation_deliveries: {
        Row: {
          delivered_at: string
          inbox: string
          queue_id: string
        }
        ComputedFields: never
        Insert: {
          delivered_at?: string
          inbox: string
          queue_id: string
        }
        Update: {
          delivered_at?: string
          inbox?: string
          queue_id?: string
        }
        Relationships: []
      }
      federation_queue_partitioned: {
        Row: {
          activity: NonNullable<Json>
          actor_id: string
          attempts: number | null
          created_at: string
          id: string
          last_error: string | null
          max_attempts: number | null
          next_retry_at: string | null
          partition_key: number
          priority: number | null
          processed_at: string | null
          scheduled_for: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          activity: NonNullable<Json>
          actor_id: string
          attempts?: number | null
          created_at?: string
          id?: string
          last_error?: string | null
          max_attempts?: number | null
          next_retry_at?: string | null
          partition_key?: number
          priority?: number | null
          processed_at?: string | null
          scheduled_for?: string | null
          status?: string
        }
        Update: {
          activity?: NonNullable<Json>
          actor_id?: string
          attempts?: number | null
          created_at?: string
          id?: string
          last_error?: string | null
          max_attempts?: number | null
          next_retry_at?: string | null
          partition_key?: number
          priority?: number | null
          processed_at?: string | null
          scheduled_for?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "federation_queue_partitioned_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_queue_partitioned_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "follower_batch_stats"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "federation_queue_partitioned_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "mastodon_accounts"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "federation_queue_partitioned_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "public_actors"
            referencedColumns: ["id"]
          },
        ]
      }
      federation_receipts: {
        Row: {
          activity_id: string
          actor_url: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          actor_url: string
          received_at?: string
        }
        Update: {
          activity_id?: string
          actor_url?: string
          received_at?: string
        }
        Relationships: []
      }
      federation_reply_links: {
        Row: {
          parent_id: string
          reply_id: string
          root_id: string
        }
        ComputedFields: never
        Insert: {
          parent_id: string
          reply_id: string
          root_id: string
        }
        Update: {
          parent_id?: string
          reply_id?: string
          root_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "federation_reply_links_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "ap_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_reply_links_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "federated_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_reply_links_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "federated_posts_with_moderation"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_reply_links_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "federation_public_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_reply_links_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "mastodon_statuses"
            referencedColumns: ["object_id"]
          },
          {
            foreignKeyName: "federation_reply_links_reply_id_fkey"
            columns: ["reply_id"]
            isOneToOne: true
            referencedRelation: "ap_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_reply_links_reply_id_fkey"
            columns: ["reply_id"]
            isOneToOne: true
            referencedRelation: "federated_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_reply_links_reply_id_fkey"
            columns: ["reply_id"]
            isOneToOne: true
            referencedRelation: "federated_posts_with_moderation"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_reply_links_reply_id_fkey"
            columns: ["reply_id"]
            isOneToOne: true
            referencedRelation: "federation_public_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_reply_links_reply_id_fkey"
            columns: ["reply_id"]
            isOneToOne: true
            referencedRelation: "mastodon_statuses"
            referencedColumns: ["object_id"]
          },
          {
            foreignKeyName: "federation_reply_links_root_id_fkey"
            columns: ["root_id"]
            isOneToOne: false
            referencedRelation: "ap_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_reply_links_root_id_fkey"
            columns: ["root_id"]
            isOneToOne: false
            referencedRelation: "federated_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_reply_links_root_id_fkey"
            columns: ["root_id"]
            isOneToOne: false
            referencedRelation: "federated_posts_with_moderation"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_reply_links_root_id_fkey"
            columns: ["root_id"]
            isOneToOne: false
            referencedRelation: "federation_public_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federation_reply_links_root_id_fkey"
            columns: ["root_id"]
            isOneToOne: false
            referencedRelation: "mastodon_statuses"
            referencedColumns: ["object_id"]
          },
        ]
      }
      federation_request_logs: {
        Row: {
          endpoint: string
          id: string
          remote_host: string
          request_id: string | null
          request_path: string | null
          timestamp: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          endpoint: string
          id?: string
          remote_host: string
          request_id?: string | null
          request_path?: string | null
          timestamp?: string
          user_agent?: string | null
        }
        Update: {
          endpoint?: string
          id?: string
          remote_host?: string
          request_id?: string | null
          request_path?: string | null
          timestamp?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      federation_signature_cache: {
        Row: {
          created_at: string
          signature_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          signature_hash: string
        }
        Update: {
          created_at?: string
          signature_hash?: string
        }
        Relationships: []
      }
      federation_tombstones: {
        Row: {
          deleted_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          id: string
        }
        Update: {
          deleted_at?: string
          id?: string
        }
        Relationships: []
      }
      follower_batches: {
        Row: {
          actor_id: string
          created_at: string
          followers: NonNullable<Json>
          id: string
          processed_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          followers: NonNullable<Json>
          id?: string
          processed_at?: string | null
          status?: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          followers?: NonNullable<Json>
          id?: string
          processed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "follower_batches_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follower_batches_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "follower_batch_stats"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "follower_batches_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "mastodon_accounts"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "follower_batches_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "public_actors"
            referencedColumns: ["id"]
          },
        ]
      }
      inbox_items: {
        Row: {
          activity_type: string
          content: NonNullable<Json>
          created_at: string
          id: string
          object_type: string | null
          processed_at: string | null
          recipient_id: string
          sender: string
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          content: NonNullable<Json>
          created_at?: string
          id?: string
          object_type?: string | null
          processed_at?: string | null
          recipient_id: string
          sender: string
        }
        Update: {
          activity_type?: string
          content?: NonNullable<Json>
          created_at?: string
          id?: string
          object_type?: string | null
          processed_at?: string | null
          recipient_id?: string
          sender?: string
        }
        Relationships: [
          {
            foreignKeyName: "inbox_items_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inbox_items_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "follower_batch_stats"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "inbox_items_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "mastodon_accounts"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "inbox_items_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "public_actors"
            referencedColumns: ["id"]
          },
        ]
      }
      instance_auto_blocks: {
        Row: {
          blocked_until: string | null
          flagged_only: boolean
          host: string
          offense_count: number
          reason: string
          strikes: number
          updated_at: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_until?: string | null
          flagged_only?: boolean
          host: string
          offense_count?: number
          reason: string
          strikes?: number
          updated_at?: string
          window_started_at?: string
        }
        Update: {
          blocked_until?: string | null
          flagged_only?: boolean
          host?: string
          offense_count?: number
          reason?: string
          strikes?: number
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      ip_blocks: {
        Row: {
          blocked_until: string
          created_at: string
          hit_count: number
          ip_hash: string
          last_hit_at: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          blocked_until: string
          created_at?: string
          hit_count?: number
          ip_hash: string
          last_hit_at?: string
          reason: string
        }
        Update: {
          blocked_until?: string
          created_at?: string
          hit_count?: number
          ip_hash?: string
          last_hit_at?: string
          reason?: string
        }
        Relationships: []
      }
      job_conversations: {
        Row: {
          applicant_id: string
          created_at: string
          id: string
          job_post_id: string
          poster_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applicant_id: string
          created_at?: string
          id?: string
          job_post_id: string
          poster_id: string
          updated_at?: string
        }
        Update: {
          applicant_id?: string
          created_at?: string
          id?: string
          job_post_id?: string
          poster_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_conversations_job_post_id_fkey"
            columns: ["job_post_id"]
            isOneToOne: false
            referencedRelation: "job_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      job_posts: {
        Row: {
          application_url: string | null
          company: string
          company_id: string | null
          contact_email: string | null
          created_at: string
          description: string | null
          employment_type: string | null
          experience_level: string | null
          expires_at: string | null
          growth_path: string | null
          id: string
          interview_process: string | null
          is_active: boolean | null
          location: string | null
          remote_policy: string | null
          response_time: string | null
          salary_currency: string | null
          salary_max: number | null
          salary_min: number | null
          search_vector: unknown
          skills: string[] | null
          team_size: string | null
          title: string
          transparency_score: number | null
          updated_at: string
          user_id: string
          visa_sponsorship: boolean | null
        }
        ComputedFields: never
        Insert: {
          application_url?: string | null
          company: string
          company_id?: string | null
          contact_email?: string | null
          created_at?: string
          description?: string | null
          employment_type?: string | null
          experience_level?: string | null
          expires_at?: string | null
          growth_path?: string | null
          id?: string
          interview_process?: string | null
          is_active?: boolean | null
          location?: string | null
          remote_policy?: string | null
          response_time?: string | null
          salary_currency?: string | null
          salary_max?: number | null
          salary_min?: number | null
          search_vector?: never
          skills?: string[] | null
          team_size?: string | null
          title: string
          transparency_score?: number | null
          updated_at?: string
          user_id: string
          visa_sponsorship?: boolean | null
        }
        Update: {
          application_url?: string | null
          company?: string
          company_id?: string | null
          contact_email?: string | null
          created_at?: string
          description?: string | null
          employment_type?: string | null
          experience_level?: string | null
          expires_at?: string | null
          growth_path?: string | null
          id?: string
          interview_process?: string | null
          is_active?: boolean | null
          location?: string | null
          remote_policy?: string | null
          response_time?: string | null
          salary_currency?: string | null
          salary_max?: number | null
          salary_min?: number | null
          search_vector?: never
          skills?: string[] | null
          team_size?: string | null
          title?: string
          transparency_score?: number | null
          updated_at?: string
          user_id?: string
          visa_sponsorship?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "job_posts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      mastodon_account_ids: {
        Row: {
          actor_id: string
          id: number
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          id?: never
        }
        Update: {
          actor_id?: string
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "mastodon_account_ids_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mastodon_account_ids_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "follower_batch_stats"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "mastodon_account_ids_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "mastodon_accounts"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "mastodon_account_ids_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: true
            referencedRelation: "public_actors"
            referencedColumns: ["id"]
          },
        ]
      }
      mastodon_clients: {
        Row: {
          created_at: string
          id: string
          name: string
          redirect_uris: string[]
          scopes: string[]
          secret_hash: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          redirect_uris: string[]
          scopes: string[]
          secret_hash: string
          website?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          redirect_uris?: string[]
          scopes?: string[]
          secret_hash?: string
          website?: string | null
        }
        Relationships: []
      }
      mastodon_codes: {
        Row: {
          aal: string
          challenge: string | null
          client_id: string
          code_hash: string
          consumed_at: string | null
          expires_at: string
          redirect_uri: string
          scopes: string[]
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          aal: string
          challenge?: string | null
          client_id: string
          code_hash: string
          consumed_at?: string | null
          expires_at?: string
          redirect_uri: string
          scopes: string[]
          session_id: string
          user_id: string
        }
        Update: {
          aal?: string
          challenge?: string | null
          client_id?: string
          code_hash?: string
          consumed_at?: string | null
          expires_at?: string
          redirect_uri?: string
          scopes?: string[]
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mastodon_codes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "mastodon_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      mastodon_grants: {
        Row: {
          aal: string | null
          client_id: string
          created_at: string
          expires_at: string
          id: string
          revoked_at: string | null
          scopes: string[]
          session_id: string | null
          token_hash: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          aal?: string | null
          client_id: string
          created_at?: string
          expires_at?: string
          id?: string
          revoked_at?: string | null
          scopes: string[]
          session_id?: string | null
          token_hash: string
          user_id?: string | null
        }
        Update: {
          aal?: string | null
          client_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          revoked_at?: string | null
          scopes?: string[]
          session_id?: string | null
          token_hash?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mastodon_grants_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "mastodon_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      mastodon_rate_limits: {
        Row: {
          key_hash: string
          requests: number
          window_start: string
        }
        ComputedFields: never
        Insert: {
          key_hash: string
          requests?: number
          window_start: string
        }
        Update: {
          key_hash?: string
          requests?: number
          window_start?: string
        }
        Relationships: []
      }
      mastodon_status_ids: {
        Row: {
          id: number
          object_id: string
        }
        ComputedFields: never
        Insert: {
          id?: never
          object_id: string
        }
        Update: {
          id?: never
          object_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mastodon_status_ids_object_id_fkey"
            columns: ["object_id"]
            isOneToOne: true
            referencedRelation: "ap_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mastodon_status_ids_object_id_fkey"
            columns: ["object_id"]
            isOneToOne: true
            referencedRelation: "federated_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mastodon_status_ids_object_id_fkey"
            columns: ["object_id"]
            isOneToOne: true
            referencedRelation: "federated_posts_with_moderation"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mastodon_status_ids_object_id_fkey"
            columns: ["object_id"]
            isOneToOne: true
            referencedRelation: "federation_public_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mastodon_status_ids_object_id_fkey"
            columns: ["object_id"]
            isOneToOne: true
            referencedRelation: "mastodon_statuses"
            referencedColumns: ["object_id"]
          },
        ]
      }
      mastodon_status_requests: {
        Row: {
          body_hash: string
          client_id: string
          expires_at: string
          key_hash: string
          object_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body_hash: string
          client_id: string
          expires_at?: string
          key_hash: string
          object_id: string
          user_id: string
        }
        Update: {
          body_hash?: string
          client_id?: string
          expires_at?: string
          key_hash?: string
          object_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mastodon_status_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "mastodon_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mastodon_status_requests_object_id_fkey"
            columns: ["object_id"]
            isOneToOne: false
            referencedRelation: "ap_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mastodon_status_requests_object_id_fkey"
            columns: ["object_id"]
            isOneToOne: false
            referencedRelation: "federated_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mastodon_status_requests_object_id_fkey"
            columns: ["object_id"]
            isOneToOne: false
            referencedRelation: "federated_posts_with_moderation"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mastodon_status_requests_object_id_fkey"
            columns: ["object_id"]
            isOneToOne: false
            referencedRelation: "federation_public_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mastodon_status_requests_object_id_fkey"
            columns: ["object_id"]
            isOneToOne: false
            referencedRelation: "mastodon_statuses"
            referencedColumns: ["object_id"]
          },
        ]
      }
      message_key_backups: {
        Row: {
          created_at: string
          encrypted_private_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          encrypted_private_key: string
          user_id: string
        }
        Update: {
          created_at?: string
          encrypted_private_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_key_backups_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "message_public_keys"
            referencedColumns: ["user_id"]
          },
        ]
      }
      message_public_keys: {
        Row: {
          created_at: string
          fingerprint: string
          public_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fingerprint: string
          public_key: string
          user_id: string
        }
        Update: {
          created_at?: string
          fingerprint?: string
          public_key?: string
          user_id?: string
        }
        Relationships: []
      }
      message_requests: {
        Row: {
          created_at: string | null
          id: string
          intro_template: string | null
          preview_text: string | null
          recipient_id: string
          responded_at: string | null
          sender_id: string
          status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          intro_template?: string | null
          preview_text?: string | null
          recipient_id: string
          responded_at?: string | null
          sender_id: string
          status?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          intro_template?: string | null
          preview_text?: string | null
          recipient_id?: string
          responded_at?: string | null
          sender_id?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_requests_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_requests_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_requests_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_requests_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          created_at: string
          delivery_status: string | null
          encrypted_content: string | null
          encryption_version: string
          federated_activity_id: string | null
          id: string
          is_encrypted: boolean | null
          is_federated: boolean | null
          job_conversation_id: string | null
          read_at: string | null
          recipient_id: string
          recipient_key_fingerprint: string | null
          remote_recipient_url: string | null
          remote_sender_url: string | null
          sender_id: string
          sender_key_fingerprint: string | null
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          delivery_status?: string | null
          encrypted_content?: string | null
          encryption_version?: string
          federated_activity_id?: string | null
          id?: string
          is_encrypted?: boolean | null
          is_federated?: boolean | null
          job_conversation_id?: string | null
          read_at?: string | null
          recipient_id: string
          recipient_key_fingerprint?: string | null
          remote_recipient_url?: string | null
          remote_sender_url?: string | null
          sender_id: string
          sender_key_fingerprint?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          delivery_status?: string | null
          encrypted_content?: string | null
          encryption_version?: string
          federated_activity_id?: string | null
          id?: string
          is_encrypted?: boolean | null
          is_federated?: boolean | null
          job_conversation_id?: string | null
          read_at?: string | null
          recipient_id?: string
          recipient_key_fingerprint?: string | null
          remote_recipient_url?: string | null
          remote_sender_url?: string | null
          sender_id?: string
          sender_key_fingerprint?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_job_conversation_id_fkey"
            columns: ["job_conversation_id"]
            isOneToOne: false
            referencedRelation: "job_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_recovery_requests: {
        Row: {
          admin_notes: string | null
          attempted_login_email: string | null
          created_at: string
          email: string
          handled_at: string | null
          handled_by: string | null
          id: string
          ip_address: string | null
          message: string | null
          status: string
          updated_at: string
          user_agent: string | null
          user_id: string | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          attempted_login_email?: string | null
          created_at?: string
          email: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          ip_address?: string | null
          message?: string | null
          status?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string | null
          username?: string | null
        }
        Update: {
          admin_notes?: string | null
          attempted_login_email?: string | null
          created_at?: string
          email?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          ip_address?: string | null
          message?: string | null
          status?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string | null
          username?: string | null
        }
        Relationships: []
      }
      mfa_recovery_tokens: {
        Row: {
          created_at: string
          created_by_admin_id: string | null
          expires_at: string
          id: string
          request_id: string | null
          token_hash: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_admin_id?: string | null
          expires_at: string
          id?: string
          request_id?: string | null
          token_hash: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by_admin_id?: string | null
          expires_at?: string
          id?: string
          request_id?: string | null
          token_hash?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mfa_recovery_tokens_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "mfa_recovery_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_actions: {
        Row: {
          created_at: string
          expires_at: string | null
          id: string
          is_public: boolean | null
          moderator_id: string
          reason: string | null
          target_content_id: string | null
          target_content_type: string | null
          target_user_id: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          id?: string
          is_public?: boolean | null
          moderator_id: string
          reason?: string | null
          target_content_id?: string | null
          target_content_type?: string | null
          target_user_id?: string | null
          type: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          id?: string
          is_public?: boolean | null
          moderator_id?: string
          reason?: string | null
          target_content_id?: string | null
          target_content_type?: string | null
          target_user_id?: string | null
          type?: string
        }
        Relationships: []
      }
      moderation_retention_access: {
        Row: {
          accessed_at: string
          id: string
          moderator_id: string | null
          report_id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          accessed_at?: string
          id?: string
          moderator_id?: string | null
          report_id: string
          request_id: string
        }
        Update: {
          accessed_at?: string
          id?: string
          moderator_id?: string | null
          report_id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderation_retention_access_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "content_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_retention_access_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "deletion_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_subscribers: {
        Row: {
          confirm_token: string | null
          confirmed: boolean | null
          created_at: string
          email: string
          id: string
          unsubscribed_at: string | null
        }
        ComputedFields: never
        Insert: {
          confirm_token?: string | null
          confirmed?: boolean | null
          created_at?: string
          email: string
          id?: string
          unsubscribed_at?: string | null
        }
        Update: {
          confirm_token?: string | null
          confirmed?: boolean | null
          created_at?: string
          email?: string
          id?: string
          unsubscribed_at?: string | null
        }
        Relationships: []
      }
      notification_digest_tracking: {
        Row: {
          claim_token: string | null
          claimed_at: string | null
          created_at: string
          failure_count: number
          last_digest_sent_at: string | null
          last_digest_watermark: string | null
          last_failure_at: string | null
          last_notification_check_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claim_token?: string | null
          claimed_at?: string | null
          created_at?: string
          failure_count?: number
          last_digest_sent_at?: string | null
          last_digest_watermark?: string | null
          last_failure_at?: string | null
          last_notification_check_at?: string | null
          user_id: string
        }
        Update: {
          claim_token?: string | null
          claimed_at?: string | null
          created_at?: string
          failure_count?: number
          last_digest_sent_at?: string | null
          last_digest_watermark?: string | null
          last_failure_at?: string | null
          last_notification_check_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          actor_id: string | null
          content: string | null
          created_at: string
          id: string
          object_id: string | null
          object_type: string | null
          read: boolean
          recipient_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          content?: string | null
          created_at?: string
          id?: string
          object_id?: string | null
          object_type?: string | null
          read?: boolean
          recipient_id: string
          type: string
        }
        Update: {
          actor_id?: string | null
          content?: string | null
          created_at?: string
          id?: string
          object_id?: string | null
          object_type?: string | null
          read?: boolean
          recipient_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_clients: {
        Row: {
          client_id: string
          client_secret: string
          created_at: string | null
          id: string
          instance_domain: string
          redirect_uri: string
          scopes: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          client_secret: string
          created_at?: string | null
          id?: string
          instance_domain: string
          redirect_uri: string
          scopes?: string | null
          updated_at?: string | null
        }
        Update: {
          client_id?: string
          client_secret?: string
          created_at?: string | null
          id?: string
          instance_domain?: string
          redirect_uri?: string
          scopes?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      outgoing_follows: {
        Row: {
          created_at: string
          follow_activity_id: string | null
          id: string
          local_actor_id: string
          remote_actor_url: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follow_activity_id?: string | null
          id?: string
          local_actor_id: string
          remote_actor_url: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          follow_activity_id?: string | null
          id?: string
          local_actor_id?: string
          remote_actor_url?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "outgoing_follows_local_actor_id_fkey"
            columns: ["local_actor_id"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outgoing_follows_local_actor_id_fkey"
            columns: ["local_actor_id"]
            isOneToOne: false
            referencedRelation: "follower_batch_stats"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "outgoing_follows_local_actor_id_fkey"
            columns: ["local_actor_id"]
            isOneToOne: false
            referencedRelation: "mastodon_accounts"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "outgoing_follows_local_actor_id_fkey"
            columns: ["local_actor_id"]
            isOneToOne: false
            referencedRelation: "public_actors"
            referencedColumns: ["id"]
          },
        ]
      }
      password_reset_codes: {
        Row: {
          code: string
          created_at: string | null
          email: string
          expires_at: string
          id: string
          used: boolean | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string | null
          email: string
          expires_at: string
          id?: string
          used?: boolean | null
        }
        Update: {
          code?: string
          created_at?: string | null
          email?: string
          expires_at?: string
          id?: string
          used?: boolean | null
        }
        Relationships: []
      }
      poll_votes: {
        Row: {
          created_at: string | null
          id: string
          option_index: number
          poll_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          option_index: number
          poll_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          option_index?: number
          poll_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "ap_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "federated_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "federated_posts_with_moderation"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "federation_public_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "mastodon_statuses"
            referencedColumns: ["object_id"]
          },
        ]
      }
      post_image_uploads: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          owner_id: string
          post_id: string | null
          state: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          owner_id: string
          post_id?: string | null
          state?: string
          storage_path: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          owner_id?: string
          post_id?: string | null
          state?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_image_uploads_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "ap_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_image_uploads_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "federated_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_image_uploads_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "federated_posts_with_moderation"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_image_uploads_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "federation_public_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_image_uploads_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "mastodon_statuses"
            referencedColumns: ["object_id"]
          },
        ]
      }
      post_replies: {
        Row: {
          content: string
          created_at: string
          deleted_at: string | null
          id: string
          moderation_reason: string | null
          moderation_revision: string
          moderation_status: string
          post_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          moderation_reason?: string | null
          moderation_revision?: string
          moderation_status?: string
          post_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          moderation_reason?: string | null
          moderation_revision?: string
          moderation_status?: string
          post_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_replies_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "ap_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_replies_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "federated_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_replies_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "federated_posts_with_moderation"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_replies_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "federation_public_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_replies_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "mastodon_statuses"
            referencedColumns: ["object_id"]
          },
        ]
      }
      privacy_worker_lease: {
        Row: {
          expires_at: string
          lease_id: string
          singleton: boolean
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          lease_id: string
          singleton?: boolean
        }
        Update: {
          expires_at?: string
          lease_id?: string
          singleton?: boolean
        }
        Relationships: []
      }
      profile_section_visibility: {
        Row: {
          id: string
          section: string
          updated_at: string
          user_id: string
          visibility: Database["public"]["Enums"]["section_visibility"]
        }
        ComputedFields: never
        Insert: {
          id?: string
          section: string
          updated_at?: string
          user_id: string
          visibility?: Database["public"]["Enums"]["section_visibility"]
        }
        Update: {
          id?: string
          section?: string
          updated_at?: string
          user_id?: string
          visibility?: Database["public"]["Enums"]["section_visibility"]
        }
        Relationships: []
      }
      profile_views: {
        Row: {
          created_at: string
          id: string
          profile_id: string
          viewer_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          profile_id: string
          viewer_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          profile_id?: string
          viewer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profile_views_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_views_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          auth_type: string | null
          avatar_url: string | null
          bio: string | null
          contact_email: string | null
          created_at: string
          deleted_at: string | null
          dm_privacy: string | null
          domain: string | null
          email_digest_enabled: boolean | null
          freelancer_availability: string | null
          freelancer_rate: string | null
          freelancer_skills: string[] | null
          fullname: string | null
          header_url: string | null
          headline: string | null
          home_instance: string | null
          id: string
          is_freelancer: boolean | null
          is_verified: boolean | null
          location: string | null
          phone: string | null
          profile_views: number | null
          remote_actor_url: string | null
          search_vector: unknown
          updated_at: string
          username: string | null
          website: string | null
        }
        ComputedFields: never
        Insert: {
          auth_type?: string | null
          avatar_url?: string | null
          bio?: string | null
          contact_email?: string | null
          created_at?: string
          deleted_at?: string | null
          dm_privacy?: string | null
          domain?: string | null
          email_digest_enabled?: boolean | null
          freelancer_availability?: string | null
          freelancer_rate?: string | null
          freelancer_skills?: string[] | null
          fullname?: string | null
          header_url?: string | null
          headline?: string | null
          home_instance?: string | null
          id: string
          is_freelancer?: boolean | null
          is_verified?: boolean | null
          location?: string | null
          phone?: string | null
          profile_views?: number | null
          remote_actor_url?: string | null
          search_vector?: never
          updated_at?: string
          username?: string | null
          website?: string | null
        }
        Update: {
          auth_type?: string | null
          avatar_url?: string | null
          bio?: string | null
          contact_email?: string | null
          created_at?: string
          deleted_at?: string | null
          dm_privacy?: string | null
          domain?: string | null
          email_digest_enabled?: boolean | null
          freelancer_availability?: string | null
          freelancer_rate?: string | null
          freelancer_skills?: string[] | null
          fullname?: string | null
          header_url?: string | null
          headline?: string | null
          home_instance?: string | null
          id?: string
          is_freelancer?: boolean | null
          is_verified?: boolean | null
          location?: string | null
          phone?: string | null
          profile_views?: number | null
          remote_actor_url?: string | null
          search_vector?: never
          updated_at?: string
          username?: string | null
          website?: string | null
        }
        Relationships: []
      }
      reactions: {
        Row: {
          created_at: string
          id: string
          reaction: string
          target_id: string
          target_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reaction: string
          target_id: string
          target_type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reaction?: string
          target_id?: string
          target_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      recommendations: {
        Row: {
          content: string
          created_at: string
          id: string
          position_at_time: string | null
          recipient_id: string
          recommender_id: string
          relationship: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          position_at_time?: string | null
          recipient_id: string
          recommender_id: string
          relationship: string
          status?: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          position_at_time?: string | null
          recipient_id?: string
          recommender_id?: string
          relationship?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recommendations_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recommendations_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recommendations_recommender_id_fkey"
            columns: ["recommender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recommendations_recommender_id_fkey"
            columns: ["recommender_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          converted_at: string | null
          created_at: string
          id: string
          referral_code: string
          referred_email: string | null
          referred_user_id: string | null
          referrer_id: string
          reward_claimed: boolean | null
          status: string
        }
        ComputedFields: never
        Insert: {
          converted_at?: string | null
          created_at?: string
          id?: string
          referral_code: string
          referred_email?: string | null
          referred_user_id?: string | null
          referrer_id: string
          reward_claimed?: boolean | null
          status?: string
        }
        Update: {
          converted_at?: string | null
          created_at?: string
          id?: string
          referral_code?: string
          referred_email?: string | null
          referred_user_id?: string | null
          referrer_id?: string
          reward_claimed?: boolean | null
          status?: string
        }
        Relationships: []
      }
      remote_actors_cache: {
        Row: {
          actor_data: NonNullable<Json>
          actor_url: string
          created_at: string
          expires_at: string | null
          hit_count: number | null
          id: string
          last_accessed_at: string | null
        }
        ComputedFields: never
        Insert: {
          actor_data: NonNullable<Json>
          actor_url: string
          created_at?: string
          expires_at?: string | null
          hit_count?: number | null
          id?: string
          last_accessed_at?: string | null
        }
        Update: {
          actor_data?: NonNullable<Json>
          actor_url?: string
          created_at?: string
          expires_at?: string | null
          hit_count?: number | null
          id?: string
          last_accessed_at?: string | null
        }
        Relationships: []
      }
      remote_blocks: {
        Row: {
          activity_id: string
          actor_url: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          actor_url: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          activity_id?: string
          actor_url?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      remote_instances: {
        Row: {
          created_at: string
          error_count_24h: number | null
          first_seen_at: string
          health_score: number | null
          host: string
          id: string
          last_error_at: string | null
          last_seen_at: string | null
          reason: string | null
          request_count_24h: number | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_count_24h?: number | null
          first_seen_at?: string
          health_score?: number | null
          host: string
          id?: string
          last_error_at?: string | null
          last_seen_at?: string | null
          reason?: string | null
          request_count_24h?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          error_count_24h?: number | null
          first_seen_at?: string
          health_score?: number | null
          host?: string
          id?: string
          last_error_at?: string | null
          last_seen_at?: string | null
          reason?: string | null
          request_count_24h?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      remote_poll_votes: {
        Row: {
          actor_url: string
          created_at: string
          option_index: number
          poll_id: string
        }
        ComputedFields: never
        Insert: {
          actor_url: string
          created_at?: string
          option_index: number
          poll_id: string
        }
        Update: {
          actor_url?: string
          created_at?: string
          option_index?: number
          poll_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "remote_poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "ap_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remote_poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "federated_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remote_poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "federated_posts_with_moderation"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remote_poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "federation_public_objects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remote_poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "mastodon_statuses"
            referencedColumns: ["object_id"]
          },
        ]
      }
      reserved_company_slugs: {
        Row: {
          created_at: string
          reason: string | null
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          reason?: string | null
          slug: string
        }
        Update: {
          created_at?: string
          reason?: string | null
          slug?: string
        }
        Relationships: []
      }
      retired_usernames: {
        Row: {
          retired_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          retired_at?: string
          username: string
        }
        Update: {
          retired_at?: string
          username?: string
        }
        Relationships: []
      }
      saved_items: {
        Row: {
          created_at: string
          id: string
          item_id: string
          item_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          item_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          item_type?: string
          user_id?: string
        }
        Relationships: []
      }
      server_keys: {
        Row: {
          created_at: string
          id: string
          is_current: boolean | null
          private_key: string
          public_key: string
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_current?: boolean | null
          private_key: string
          public_key: string
          revoked_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_current?: boolean | null
          private_key?: string
          public_key?: string
          revoked_at?: string | null
        }
        Relationships: []
      }
      site_alerts: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          message: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          message: string
          type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          message?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      skill_endorsements: {
        Row: {
          created_at: string
          endorser_id: string
          id: string
          skill_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endorser_id: string
          id?: string
          skill_id: string
        }
        Update: {
          created_at?: string
          endorser_id?: string
          id?: string
          skill_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "skill_endorsements_endorser_id_fkey"
            columns: ["endorser_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_endorsements_endorser_id_fkey"
            columns: ["endorser_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_endorsements_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      skills: {
        Row: {
          created_at: string
          endorsements: number | null
          id: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endorsements?: number | null
          id?: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          endorsements?: number | null
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      starter_pack_members: {
        Row: {
          added_at: string | null
          added_by: string | null
          id: string
          pack_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string | null
          added_by?: string | null
          id?: string
          pack_id: string
          user_id: string
        }
        Update: {
          added_at?: string | null
          added_by?: string | null
          id?: string
          pack_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "starter_pack_members_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "starter_pack_members_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "starter_pack_members_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "starter_packs"
            referencedColumns: ["id"]
          },
        ]
      }
      starter_packs: {
        Row: {
          category: string | null
          cover_image_url: string | null
          created_at: string | null
          creator_id: string | null
          description: string | null
          follower_count: number | null
          id: string
          is_featured: boolean | null
          member_count: number | null
          name: string
          slug: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          cover_image_url?: string | null
          created_at?: string | null
          creator_id?: string | null
          description?: string | null
          follower_count?: number | null
          id?: string
          is_featured?: boolean | null
          member_count?: number | null
          name: string
          slug: string
          updated_at?: string | null
        }
        Update: {
          category?: string | null
          cover_image_url?: string | null
          created_at?: string | null
          creator_id?: string | null
          description?: string | null
          follower_count?: number | null
          id?: string
          is_featured?: boolean | null
          member_count?: number | null
          name?: string
          slug?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "starter_packs_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "starter_packs_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      terms_notice_deliveries: {
        Row: {
          attempts: number
          claimed_at: string
          email_hash: string
          sent_at: string | null
          state: string
          user_id: string
          version: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string
          email_hash: string
          sent_at?: string | null
          state?: string
          user_id: string
          version: string
        }
        Update: {
          attempts?: number
          claimed_at?: string
          email_hash?: string
          sent_at?: string | null
          state?: string
          user_id?: string
          version?: string
        }
        Relationships: []
      }
      user_bans: {
        Row: {
          banned_by: string
          created_at: string | null
          expires_at: string | null
          id: string
          reason: string
          revoked_at: string | null
          revoked_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          banned_by: string
          created_at?: string | null
          expires_at?: string | null
          id?: string
          reason: string
          revoked_at?: string | null
          revoked_by?: string | null
          user_id: string
        }
        Update: {
          banned_by?: string
          created_at?: string | null
          expires_at?: string | null
          id?: string
          reason?: string
          revoked_at?: string | null
          revoked_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocked_user_id: string
          blocker_id: string
          created_at: string
          id: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          blocked_user_id: string
          blocker_id: string
          created_at?: string
          id?: string
          reason?: string | null
        }
        Update: {
          blocked_user_id?: string
          blocker_id?: string
          created_at?: string
          id?: string
          reason?: string | null
        }
        Relationships: []
      }
      user_connections: {
        Row: {
          connected_user_id: string
          created_at: string
          id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connected_user_id: string
          created_at?: string
          id?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          connected_user_id?: string
          created_at?: string
          id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_user_connections_connected_user_id"
            columns: ["connected_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_user_connections_connected_user_id"
            columns: ["connected_user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_user_connections_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_user_connections_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_consents: {
        Row: {
          consent_type: string
          consented_at: string
          id: string
          ip_address: string | null
          user_agent: string | null
          user_id: string
          version: string
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          consent_type: string
          consented_at?: string
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id: string
          version: string
          withdrawn_at?: string | null
        }
        Update: {
          consent_type?: string
          consented_at?: string
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id?: string
          version?: string
          withdrawn_at?: string | null
        }
        Relationships: []
      }
      user_feed_preferences: {
        Row: {
          created_at: string | null
          default_feed: string | null
          id: string
          infinite_scroll: boolean
          language_filter: string[] | null
          muted_words: string[] | null
          show_replies: boolean | null
          show_reposts: boolean | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          default_feed?: string | null
          id?: string
          infinite_scroll?: boolean
          language_filter?: string[] | null
          muted_words?: string[] | null
          show_replies?: boolean | null
          show_reposts?: boolean | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          default_feed?: string | null
          id?: string
          infinite_scroll?: boolean
          language_filter?: string[] | null
          muted_words?: string[] | null
          show_replies?: boolean | null
          show_reposts?: boolean | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_followed_packs: {
        Row: {
          followed_at: string | null
          id: string
          pack_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          followed_at?: string | null
          id?: string
          pack_id: string
          user_id: string
        }
        Update: {
          followed_at?: string | null
          id?: string
          pack_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_followed_packs_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "starter_packs"
            referencedColumns: ["id"]
          },
        ]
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
      user_settings: {
        Row: {
          created_at: string
          id: string
          show_network_connections: boolean | null
          theme: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          show_network_connections?: boolean | null
          theme?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          show_network_connections?: boolean | null
          theme?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      webfinger_cache: {
        Row: {
          acct: string
          actor_url: string
          created_at: string | null
          expires_at: string | null
          hit_count: number | null
          id: string
          inbox_url: string | null
        }
        ComputedFields: never
        Insert: {
          acct: string
          actor_url: string
          created_at?: string | null
          expires_at?: string | null
          hit_count?: number | null
          id?: string
          inbox_url?: string | null
        }
        Update: {
          acct?: string
          actor_url?: string
          created_at?: string | null
          expires_at?: string | null
          hit_count?: number | null
          id?: string
          inbox_url?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      federated_feed: {
        Row: {
          attributed_to: string | null
          company_id: string | null
          content: Json | null
          id: string | null
          published_at: string | null
          source: string | null
          type: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "follower_batch_stats"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "mastodon_accounts"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "public_actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ap_objects_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      federated_posts_with_moderation: {
        Row: {
          attributed_to: string | null
          content: Json | null
          id: string | null
          moderation_status: string | null
          published_at: string | null
          source: string | null
          type: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "follower_batch_stats"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "mastodon_accounts"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "public_actors"
            referencedColumns: ["id"]
          },
        ]
      }
      federated_sessions_safe: {
        Row: {
          created_at: string | null
          id: string | null
          last_verified_at: string | null
          profile_id: string | null
          remote_actor_url: string | null
          remote_instance: string | null
          token_expires_at: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string | null
          last_verified_at?: string | null
          profile_id?: string | null
          remote_actor_url?: string | null
          remote_instance?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string | null
          last_verified_at?: string | null
          profile_id?: string | null
          remote_actor_url?: string | null
          remote_instance?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "federated_sessions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "federated_sessions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      federation_public_objects: {
        Row: {
          attributed_to: string | null
          company_id: string | null
          content: Json | null
          content_warning: string | null
          created_at: string | null
          deleted_at: string | null
          id: string | null
          moderation_reason: string | null
          moderation_revision: string | null
          moderation_status: string | null
          published_at: string | null
          remote_object_id: string | null
          type: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "follower_batch_stats"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "mastodon_accounts"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "public_actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ap_objects_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      federation_queue_stats: {
        Row: {
          failed_count: number | null
          partition_key: number | null
          pending_count: number | null
          processed_count: number | null
          processing_count: number | null
          total_count: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      follower_batch_stats: {
        Row: {
          actor_id: string | null
          pending_batches: number | null
          preferred_username: string | null
          processed_batches: number | null
          total_batches: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      mastodon_accounts: {
        Row: {
          actor_id: string | null
          avatar_url: string | null
          bio: string | null
          created_at: string | null
          follower_count: number | null
          following_count: number | null
          fullname: string | null
          header_url: string | null
          id: string | null
          is_remote: boolean | null
          preferred_username: string | null
          remote_actor_url: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "fk_actors_profiles"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_actors_profiles"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mastodon_statuses: {
        Row: {
          account_id: string | null
          attributed_to: string | null
          content: Json | null
          content_warning: string | null
          created_at: string | null
          id: string | null
          object_id: string | null
          published_at: string | null
          remote_object_id: string | null
          sort_id: number | null
          type: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "actors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "follower_batch_stats"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "mastodon_accounts"
            referencedColumns: ["actor_id"]
          },
          {
            foreignKeyName: "ap_objects_attributed_to_fkey"
            columns: ["attributed_to"]
            isOneToOne: false
            referencedRelation: "public_actors"
            referencedColumns: ["id"]
          },
        ]
      }
      public_actors: {
        Row: {
          also_known_as: string[] | null
          created_at: string | null
          follower_count: number | null
          following_count: number | null
          id: string | null
          is_remote: boolean | null
          moved_to: string | null
          preferred_username: string | null
          public_key: string | null
          remote_actor_url: string | null
          remote_inbox_url: string | null
          status: string | null
          type: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          also_known_as?: string[] | null
          created_at?: string | null
          follower_count?: number | null
          following_count?: number | null
          id?: string | null
          is_remote?: boolean | null
          moved_to?: string | null
          preferred_username?: string | null
          public_key?: string | null
          remote_actor_url?: string | null
          remote_inbox_url?: string | null
          status?: string | null
          type?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          also_known_as?: string[] | null
          created_at?: string | null
          follower_count?: number | null
          following_count?: number | null
          id?: string | null
          is_remote?: boolean | null
          moved_to?: string | null
          preferred_username?: string | null
          public_key?: string | null
          remote_actor_url?: string | null
          remote_inbox_url?: string | null
          status?: string | null
          type?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_actors_profiles"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_actors_profiles"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      public_education: {
        Row: {
          created_at: string | null
          degree: string | null
          end_year: number | null
          field: string | null
          id: string | null
          institution: string | null
          start_year: number | null
          updated_at: string | null
          user_id: string | null
          verification_status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          degree?: string | null
          end_year?: number | null
          field?: string | null
          id?: string | null
          institution?: string | null
          start_year?: number | null
          updated_at?: string | null
          user_id?: string | null
          verification_status?: string | null
        }
        Update: {
          created_at?: string | null
          degree?: string | null
          end_year?: number | null
          field?: string | null
          id?: string | null
          institution?: string | null
          start_year?: number | null
          updated_at?: string | null
          user_id?: string | null
          verification_status?: string | null
        }
        Relationships: []
      }
      public_experiences: {
        Row: {
          company: string | null
          company_domain: string | null
          created_at: string | null
          description: string | null
          end_date: string | null
          id: string | null
          is_current_role: boolean | null
          location: string | null
          start_date: string | null
          title: string | null
          updated_at: string | null
          user_id: string | null
          verification_status: string | null
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          company_domain?: string | null
          created_at?: string | null
          description?: string | null
          end_date?: string | null
          id?: string | null
          is_current_role?: boolean | null
          location?: string | null
          start_date?: string | null
          title?: string | null
          updated_at?: string | null
          user_id?: string | null
          verification_status?: string | null
        }
        Update: {
          company?: string | null
          company_domain?: string | null
          created_at?: string | null
          description?: string | null
          end_date?: string | null
          id?: string | null
          is_current_role?: boolean | null
          location?: string | null
          start_date?: string | null
          title?: string | null
          updated_at?: string | null
          user_id?: string | null
          verification_status?: string | null
        }
        Relationships: []
      }
      public_profiles: {
        Row: {
          auth_type: string | null
          avatar_url: string | null
          bio: string | null
          created_at: string | null
          freelancer_availability: string | null
          freelancer_rate: string | null
          freelancer_skills: string[] | null
          fullname: string | null
          header_url: string | null
          headline: string | null
          home_instance: string | null
          id: string | null
          is_freelancer: boolean | null
          is_verified: boolean | null
          location: string | null
          remote_actor_url: string | null
          username: string | null
          website: string | null
        }
        ComputedFields: never
        Insert: {
          auth_type?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          freelancer_availability?: string | null
          freelancer_rate?: string | null
          freelancer_skills?: string[] | null
          fullname?: string | null
          header_url?: string | null
          headline?: string | null
          home_instance?: string | null
          id?: string | null
          is_freelancer?: boolean | null
          is_verified?: boolean | null
          location?: string | null
          remote_actor_url?: string | null
          username?: string | null
          website?: string | null
        }
        Update: {
          auth_type?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          freelancer_availability?: string | null
          freelancer_rate?: string | null
          freelancer_skills?: string[] | null
          fullname?: string | null
          header_url?: string | null
          headline?: string | null
          home_instance?: string | null
          id?: string | null
          is_freelancer?: boolean | null
          is_verified?: boolean | null
          location?: string | null
          remote_actor_url?: string | null
          username?: string | null
          website?: string | null
        }
        Relationships: []
      }
      server_public_keys: {
        Row: {
          created_at: string | null
          id: string | null
          is_current: boolean | null
          public_key: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string | null
          is_current?: boolean | null
          public_key?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string | null
          is_current?: boolean | null
          public_key?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      actor_id_to_partition_key: {
        Args: { actor_uuid: string }
        Returns: number
      }
      are_users_connected: {
        Args: { user1: string; user2: string }
        Returns: boolean
      }
      are_users_connected_secure: {
        Args: { user1: string; user2: string }
        Returns: boolean
      }
      assess_public_text: { Args: { p_text: string }; Returns: Json }
      begin_actor_move: {
        Args: { actor_uuid: string; move_activity: Json; target_url: string }
        Returns: undefined
      }
      begin_post_image_upload: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          storage_path: string
        }[]
      }
      can_message_user: {
        Args: {
          p_job_post_id?: string
          p_recipient_id: string
          p_sender_id: string
        }
        Returns: Json
      }
      can_see_reaction_target: {
        Args: { kind: string; target: string }
        Returns: boolean
      }
      can_view_connection_list: { Args: { owner_id: string }; Returns: boolean }
      can_view_own_profile_phone: {
        Args: { profile_id: string }
        Returns: boolean
      }
      can_view_phone: { Args: { profile_owner_id: string }; Returns: boolean }
      can_view_profile_section: {
        Args: { owner_id: string; section_name: string }
        Returns: boolean
      }
      check_account_deletion: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      check_host_rate_limit: {
        Args: { p_max_requests_per_minute?: number; p_remote_host: string }
        Returns: boolean
      }
      claim_atproto_lock: {
        Args: { p_key: string; p_lease: string }
        Returns: boolean
      }
      claim_deletion_requests: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          auth_banned: boolean
          claimed_at: string | null
          encrypted_payload: string
          id: string
          kind: string
          last_error: string | null
          lease_id: string | null
          owner_id: string
          purge_after: string
          requested_at: string
          state: string
          subject_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "deletion_requests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_federation_items: {
        Args: { p_limit?: number; p_partition: number }
        Returns: {
          activity: NonNullable<Json>
          actor_id: string
          attempts: number | null
          created_at: string
          id: string
          last_error: string | null
          max_attempts: number | null
          next_retry_at: string | null
          partition_key: number
          priority: number | null
          processed_at: string | null
          scheduled_for: string | null
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "federation_queue_partitioned"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_notification_digest: {
        Args: { _claim: string; _user_id: string }
        Returns: {
          claimed: boolean
          watermark: string
        }[]
      }
      claim_post_image_cleanup: {
        Args: { p_limit?: number }
        Returns: {
          id: string
          storage_path: string
        }[]
      }
      claim_privacy_worker: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      claim_terms_notice: {
        Args: { _email_hash: string; _user_id: string; _version: string }
        Returns: boolean
      }
      cleanup_expired_actor_cache: {
        Args: { p_dry_run?: boolean }
        Returns: number
      }
      cleanup_expired_reset_codes: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_federation_signature_cache: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      complete_post_image_upload: { Args: { p_id: string }; Returns: undefined }
      create_federation_alert: {
        Args: {
          p_message: string
          p_metadata?: Json
          p_severity: string
          p_type: string
        }
        Returns: string
      }
      create_follow: {
        Args: { p_local_actor_id: string; p_remote_actor_url: string }
        Returns: string
      }
      create_follower_batches: {
        Args: { p_actor_id: string; p_batch_size?: number; p_followers: Json }
        Returns: number
      }
      create_mutual_connection_follows: {
        Args: { user_a: string; user_b: string }
        Returns: boolean
      }
      create_owned_company: {
        Args: { payload: Json }
        Returns: {
          banner_url: string | null
          claim_status: Database["public"]["Enums"]["company_claim_status"]
          created_at: string
          description: string | null
          employee_count: number
          follower_count: number
          founded_year: number | null
          id: string
          industry: string | null
          is_active: boolean
          last_post_at: string | null
          location: string | null
          logo_url: string | null
          name: string
          search_vector: unknown
          size: Database["public"]["Enums"]["company_size"] | null
          slug: string
          tagline: string | null
          updated_at: string
          verified_at: string | null
          verified_method: string | null
          website: string | null
        }
        SetofOptions: {
          from: "*"
          to: "companies"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_post_reply: {
        Args: {
          p_company_id?: string
          p_content: string
          p_parent_reply_id?: string
          p_post_id: string
        }
        Returns: string
      }
      current_session_is_active: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      current_session_is_verified: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      decide_content_review: {
        Args: {
          p_action: string
          p_explanation: string
          p_id: string
          p_kind: string
          p_revision: string
        }
        Returns: undefined
      }
      discard_post_image_upload: { Args: { p_id: string }; Returns: undefined }
      dsa_cell: { Args: { p_count: number; p_public: boolean }; Returns: Json }
      dsa_claim_outbox: { Args: { p_limit?: number }; Returns: Json }
      dsa_content_owner: {
        Args: { p_id: string; p_type: string }
        Returns: string
      }
      dsa_content_row: {
        Args: { p_id: string; p_kind: string; p_lock: boolean }
        Returns: Record<string, unknown>
      }
      dsa_content_state: { Args: { p_case: string }; Returns: Json }
      dsa_expire_restrictions: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      dsa_file_appeal: {
        Args: { p_case: string; p_party: string; p_statement: string }
        Returns: Json
      }
      dsa_finish_outbox: {
        Args: { p_error?: string; p_id: string; p_state: string }
        Returns: undefined
      }
      dsa_in_effect: {
        Args: { p_case: string }
        Returns: {
          affected_notified: boolean
          automated_decision: boolean
          automated_detection: boolean
          basis: string
          basis_reference: string | null
          case_id: string
          created_at: string
          decided_by: string
          duration: string | null
          duration_days: number | null
          duration_indefinite: boolean
          explanation: string
          facts: string
          id: string
          implementation: string
          implementation_note: string | null
          implementation_outcome: string | null
          implementation_proof: string | null
          implemented_at: string | null
          implemented_by: string | null
          level: number
          measure: string
          moderation_action_id: string | null
          reporter_note: string | null
          review_result: string | null
          scope: string | null
          source_kind: string
        }
        SetofOptions: {
          from: "*"
          to: "dsa_decisions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      dsa_issue_token: {
        Args: { p_hash: string; p_outbox: string }
        Returns: undefined
      }
      dsa_lift_expired: {
        Args: { p_restriction: string; p_revision: string; p_uid: string }
        Returns: string
      }
      dsa_log: {
        Args: {
          p_case: string
          p_detail?: Json
          p_kind: string
          p_order: string
        }
        Returns: undefined
      }
      dsa_mark_implemented: {
        Args: {
          p_action: string
          p_decision: string
          p_note: string
          p_outcome: string
          p_proof: string
          p_uid: string
        }
        Returns: undefined
      }
      dsa_my_appeal: {
        Args: { p_case: string; p_party: string; p_statement: string }
        Returns: Json
      }
      dsa_my_cases: { Args: Record<PropertyKey, never>; Returns: Json }
      dsa_new_ref: { Args: { p_prefix: string }; Returns: string }
      dsa_notify_member: {
        Args: { p_case: string; p_text: string; p_user: string }
        Returns: undefined
      }
      dsa_order_action: {
        Args: { p?: Json; p_action: string; p_order: string }
        Returns: undefined
      }
      dsa_order_create: { Args: { p: Json }; Returns: string }
      dsa_orders: { Args: Record<PropertyKey, never>; Returns: Json }
      dsa_outbox_pending: { Args: Record<PropertyKey, never>; Returns: Json }
      dsa_party_view: {
        Args: { p_case: string; p_party: string }
        Returns: Json
      }
      dsa_public_transparency: { Args: { p_year: number }; Returns: Json }
      dsa_queue_mail: {
        Args: {
          p_case: string
          p_decision: string
          p_email: string
          p_key: string
          p_party: string
          p_template: string
          p_user: string
        }
        Returns: undefined
      }
      dsa_require_staff: { Args: { p_admin?: boolean }; Returns: string }
      dsa_retention: { Args: Record<PropertyKey, never>; Returns: number }
      dsa_reviewer_available: { Args: { p_case: string }; Returns: boolean }
      dsa_set_content_status: {
        Args: { p_id: string; p_kind: string; p_status: string }
        Returns: undefined
      }
      dsa_staff_apply_content: {
        Args: { p: Json; p_decision: string }
        Returns: Json
      }
      dsa_staff_case: { Args: { p_case: string }; Returns: Json }
      dsa_staff_decide: { Args: { p: Json; p_case: string }; Returns: Json }
      dsa_staff_end_restriction: {
        Args: { p: Json; p_restriction: string }
        Returns: Json
      }
      dsa_staff_implement: {
        Args: { p: Json; p_decision: string }
        Returns: undefined
      }
      dsa_staff_open: { Args: { p: Json }; Returns: string }
      dsa_staff_queue: { Args: { p_all?: boolean }; Returns: Json }
      dsa_staff_triage: {
        Args: { p: Json; p_case: string }
        Returns: undefined
      }
      dsa_stats: {
        Args: { p_from: string; p_public: boolean; p_to: string }
        Returns: Json
      }
      dsa_submit_notice: { Args: { p: Json; p_rate: Json }; Returns: Json }
      dsa_token_appeal: {
        Args: { p_hash: string; p_statement: string }
        Returns: Json
      }
      dsa_token_case: { Args: { p_hash: string }; Returns: Json }
      dsa_transparency: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      ensure_actor_has_keys: { Args: { actor_uuid: string }; Returns: boolean }
      ensure_actor_keys: {
        Args: {
          actor_uuid: string
          new_private_key: string
          new_public_key: string
        }
        Returns: {
          private_key: string
          public_key: string
        }[]
      }
      ensure_local_actor: {
        Args: {
          enable_federation?: boolean
          new_private_key: string
          new_public_key: string
          user_uuid: string
        }
        Returns: string
      }
      find_remote_account: {
        Args: { p_host: string; p_username: string }
        Returns: string
      }
      finish_content_deletion: {
        Args: { p_lease_id: string; p_request_id: string }
        Returns: undefined
      }
      finish_notification_digest: {
        Args: {
          _claim: string
          _sent: boolean
          _user_id: string
          _watermark: string
        }
        Returns: boolean
      }
      finish_post_image_cleanup: { Args: { p_id: string }; Returns: undefined }
      first_https_url: {
        Args: { p_depth?: number; p_value: Json }
        Returns: string
      }
      forget_remote_actor: { Args: { p_url: string }; Returns: undefined }
      generate_referral_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_actor_private_key: { Args: { actor_uuid: string }; Returns: string }
      get_actor_private_key_service: {
        Args: { actor_uuid: string }
        Returns: string
      }
      get_batch_boost_counts: {
        Args: { post_ids: string[] }
        Returns: {
          boost_count: number
          post_id: string
        }[]
      }
      get_batch_reply_counts: {
        Args: { post_ids: string[] }
        Returns: {
          post_id: string
          reply_count: number
        }[]
      }
      get_connection_degree: {
        Args: { source_user_id: string; target_user_id: string }
        Returns: number
      }
      get_content_review_queue: {
        Args: { p_offset?: number; p_own?: boolean }
        Returns: {
          body: string
          can_edit: boolean
          content_id: string
          content_kind: string
          created_at: string
          reason: string
          revision: string
          status: string
        }[]
      }
      get_current_public_key: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_event_owner: { Args: { p_event_id: string }; Returns: string }
      get_federated_like_counts: {
        Args: { p_ids: string[] }
        Returns: {
          like_count: number
          target_id: string
        }[]
      }
      get_federation_health: {
        Args: Record<PropertyKey, never>
        Returns: {
          avg_processing_time_ms: number
          oldest_pending_age_minutes: number
          total_failed: number
          total_pending: number
          total_processing: number
        }[]
      }
      get_federation_queue_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          failed_count: number
          partition_key: number
          pending_count: number
          processed_count: number
          processing_count: number
          total_count: number
        }[]
      }
      get_follower_batch_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          pending_batches: number
          processed_batches: number
          total_batches: number
        }[]
      }
      get_following_feed: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: {
          attributed_to: string | null
          company_id: string | null
          content: Json | null
          id: string | null
          published_at: string | null
          source: string | null
          type: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "federated_feed"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_member_feed: {
        Args: { p_feed?: string; p_limit?: number; p_offset?: number }
        Returns: {
          attributed_to: string | null
          company_id: string | null
          content: Json | null
          id: string | null
          published_at: string | null
          source: string | null
          type: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "federated_feed"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_onboarding_recommendations: {
        Args: {
          p_headline?: string
          p_interests?: string[]
          p_limit?: number
          p_role?: string
          p_user_id: string
        }
        Returns: {
          avatar_url: string
          fullname: string
          headline: string
          match_reason: string
          match_score: number
          user_id: string
          username: string
        }[]
      }
      get_own_review_decisions: {
        Args: Record<PropertyKey, never>
        Returns: {
          action: string
          actor_id: string | null
          content_id: string
          content_kind: string
          created_at: string
          explanation: string
          id: string
          revision: string
        }[]
        SetofOptions: {
          from: "*"
          to: "content_review_decisions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_participant_info: { Args: { participant_id: string }; Returns: Json }
      get_poll_results: {
        Args: { poll_uuid: string }
        Returns: {
          option_index: number
          vote_count: number
          voters_count: number
        }[]
      }
      get_post_replies: {
        Args: { max_replies?: number; post_id: string }
        Returns: {
          actor_id: string
          actor_user_id: string
          actor_username: string
          company_id: string
          content: Json
          created_at: string
          id: string
        }[]
      }
      get_rate_limited_hosts: {
        Args: { request_threshold: number; window_start: string }
        Returns: {
          latest_request: string
          remote_host: string
          request_count: number
        }[]
      }
      get_smart_suggestions: {
        Args: { p_limit?: number; p_user_id: string }
        Returns: {
          avatar_url: string
          fullname: string
          headline: string
          is_verified: boolean
          mutual_count: number
          suggestion_reason: string
          user_id: string
          username: string
        }[]
      }
      get_user_id_by_email: { Args: { _email: string }; Returns: string }
      has_company_role: {
        Args: {
          _company_id: string
          _roles: Database["public"]["Enums"]["company_role"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_user_voted: {
        Args: { check_user_id: string; poll_uuid: string }
        Returns: {
          option_index: number
        }[]
      }
      instance_auto_blocked: { Args: { p_host: string }; Returns: boolean }
      ip_block_until: { Args: { p_ip_hash: string }; Returns: string }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_moderator: { Args: { _user_id: string }; Returns: boolean }
      is_slug_reserved: { Args: { _slug: string }; Returns: boolean }
      is_user_banned: { Args: { check_user_id: string }; Returns: boolean }
      is_user_blocked: {
        Args: { checker_id: string; target_id: string }
        Returns: boolean
      }
      is_user_invited_to_event: {
        Args: { p_event_id: string; p_user_id: string }
        Returns: boolean
      }
      is_username_available: { Args: { candidate: string }; Returns: boolean }
      list_deletion_owned_files: {
        Args: { p_owner_id: string }
        Returns: {
          bucket_id: string
          name: string
        }[]
      }
      list_own_storage_objects: {
        Args: Record<PropertyKey, never>
        Returns: {
          bucket_id: string
          created_at: string
          id: string
          name: string
          size_bytes: string
        }[]
      }
      list_purge_media: {
        Args: { p_request_id: string }
        Returns: {
          archived_path: string | null
          bucket_id: string
          last_attempt_at: string | null
          name: string
          object_id: string
          request_id: string
          source_removed: boolean
        }[]
        SetofOptions: {
          from: "*"
          to: "deletion_media"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      mastodon_account_counts: {
        Args: { p_ids: string[] }
        Returns: {
          actor_id: string
          statuses_count: number
        }[]
      }
      mastodon_check_session: {
        Args: { p_aal: string; p_session_id: string; p_user_id: string }
        Returns: undefined
      }
      mastodon_exchange_code: {
        Args: {
          p_challenge: string
          p_client: string
          p_code: string
          p_redirect: string
          p_secret: string
          p_token: string
        }
        Returns: Json
      }
      mastodon_favourites: {
        Args: {
          p_hash: string
          p_limit?: number
          p_max?: number
          p_since?: number
        }
        Returns: {
          account_id: string | null
          attributed_to: string | null
          content: Json | null
          content_warning: string | null
          created_at: string | null
          id: string | null
          object_id: string | null
          published_at: string | null
          remote_object_id: string | null
          sort_id: number | null
          type: string | null
          updated_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "mastodon_statuses"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      mastodon_has_scope: {
        Args: { p_required: string; p_scopes: string[] }
        Returns: boolean
      }
      mastodon_home: {
        Args: {
          p_hash: string
          p_limit?: number
          p_max?: number
          p_since?: number
        }
        Returns: {
          account_id: string | null
          attributed_to: string | null
          content: Json | null
          content_warning: string | null
          created_at: string | null
          id: string | null
          object_id: string | null
          published_at: string | null
          remote_object_id: string | null
          sort_id: number | null
          type: string | null
          updated_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "mastodon_statuses"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      mastodon_identity: {
        Args: { p_hash: string; p_scope?: string }
        Returns: Json
      }
      mastodon_instance_stats: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      mastodon_issue_code: {
        Args: {
          p_aal: string
          p_challenge?: string
          p_client: string
          p_hash: string
          p_redirect: string
          p_scopes: string[]
          p_session: string
          p_user: string
        }
        Returns: undefined
      }
      mastodon_rate_limit: {
        Args: { p_key: string; p_limit: number; p_seconds: number }
        Returns: boolean
      }
      mastodon_revoke_app: {
        Args: { p_client: string; p_user: string }
        Returns: undefined
      }
      mastodon_status_counts: {
        Args: { p_ids: string[] }
        Returns: {
          favourites_count: number
          object_id: string
          replies_count: number
        }[]
      }
      mastodon_write: {
        Args: {
          p_base: string
          p_hash: string
          p_operation: string
          p_payload: Json
        }
        Returns: Json
      }
      media_gateway_url: { Args: { p_url: string }; Returns: string }
      moderation_is_owner: {
        Args: { p_id: string; p_kind: string }
        Returns: boolean
      }
      moderation_object_text: { Args: { p_body: Json }; Returns: string }
      notify_remote: {
        Args: {
          p_actor_url: string
          p_local_actor_id?: string
          p_object_id?: string
          p_type: string
        }
        Returns: undefined
      }
      pending_account_content: {
        Args: { p_limit?: number }
        Returns: {
          id: string
          kind: string
          owner_id: string
          snapshot: Json
          updated_at: string
        }[]
      }
      privacy_account_is_active: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      privacy_actor_is_active: {
        Args: { p_actor_id: string }
        Returns: boolean
      }
      privacy_media_is_hidden: {
        Args: { p_bucket: string; p_name: string }
        Returns: boolean
      }
      privacy_object_is_active: {
        Args: { p_object_id: string }
        Returns: boolean
      }
      privacy_publisher_is_active: {
        Args: { p_actor_id: string; p_company_id: string }
        Returns: boolean
      }
      published_count: { Args: { p_value: Json }; Returns: number }
      purge_expired_private_metadata: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      purge_mastodon_metadata: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      read_reported_deleted_content: {
        Args: { p_moderator_id: string; p_report_id: string }
        Returns: {
          encrypted_payload: string
          kind: string
          purge_after: string
          subject_id: string
        }[]
      }
      readable_poll: { Args: { p_poll_id: string }; Returns: Json }
      recalc_company_counts: {
        Args: { _company_id: string }
        Returns: undefined
      }
      record_honeypot_hit: {
        Args: { p_ip_hash: string; p_reason: string }
        Returns: string
      }
      record_instance_offense: {
        Args: {
          p_host: string
          p_protected: boolean
          p_reason: string
          p_threshold: number
        }
        Returns: boolean
      }
      record_remote_like: {
        Args: { p_activity_id: string; p_actor_id: string; p_target_id: string }
        Returns: undefined
      }
      record_remote_vote: {
        Args: { p_actor_url: string; p_option: string; p_poll_id: string }
        Returns: boolean
      }
      register_message_keys: {
        Args: {
          p_fingerprint: string
          p_private_key: string
          p_public_key: string
          p_user_id: string
        }
        Returns: undefined
      }
      remote_account_is_hidden: { Args: { p_url: string }; Returns: boolean }
      remote_accounts: {
        Args: { p_urls: string[] }
        Returns: {
          actor_url: string
          avatar_url: string
          header_url: string
          host: string
          name: string
          profile_url: string
          summary: string
          username: string
        }[]
      }
      remote_connections: {
        Args: { p_followers: boolean; p_user_id: string }
        Returns: {
          actor_url: string
          avatar_url: string
          host: string
          name: string
          total: number
          username: string
        }[]
      }
      remote_username: {
        Args: { p_document: Json; p_url: string }
        Returns: string
      }
      reposted_id: { Args: { p_content: Json }; Returns: string }
      request_email_verification: {
        Args: { target_email: string }
        Returns: string
      }
      request_recommendation: { Args: { recipient: string }; Returns: boolean }
      resolve_private_media: {
        Args: { p_bucket: string; p_name: string; p_user_id: string }
        Returns: {
          id: string
          mime_type: string
        }[]
      }
      resolve_public_media: {
        Args: { p_bucket: string; p_name: string; p_url: string }
        Returns: {
          id: string
          mime_type: string
        }[]
      }
      safe_uuid: { Args: { _text: string }; Returns: string }
      schedule_account_deletion: {
        Args: {
          p_encrypted_payload: string
          p_updated_at: string
          p_user_id: string
        }
        Returns: {
          attempts: number
          auth_banned: boolean
          claimed_at: string | null
          encrypted_payload: string
          id: string
          kind: string
          last_error: string | null
          lease_id: string | null
          owner_id: string
          purge_after: string
          requested_at: string
          state: string
          subject_id: string
        }
        SetofOptions: {
          from: "*"
          to: "deletion_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      schedule_content_deletion: {
        Args: {
          p_encrypted_payload: string
          p_files?: Json
          p_id: string
          p_kind: string
          p_owner_id: string
          p_updated_at: string
        }
        Returns: {
          attempts: number
          auth_banned: boolean
          claimed_at: string | null
          encrypted_payload: string
          id: string
          kind: string
          last_error: string | null
          lease_id: string | null
          owner_id: string
          purge_after: string
          requested_at: string
          state: string
          subject_id: string
        }
        SetofOptions: {
          from: "*"
          to: "deletion_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      schedule_file_deletion: {
        Args: {
          p_bucket: string
          p_encrypted_payload: string
          p_name: string
          p_url: string
          p_user_id: string
        }
        Returns: {
          attempts: number
          auth_banned: boolean
          claimed_at: string | null
          encrypted_payload: string
          id: string
          kind: string
          last_error: string | null
          lease_id: string | null
          owner_id: string
          purge_after: string
          requested_at: string
          state: string
          subject_id: string
        }
        SetofOptions: {
          from: "*"
          to: "deletion_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_poll_votes: {
        Args: { p_option_indices: number[]; p_poll_id: string }
        Returns: undefined
      }
      terms_notice_audience: {
        Args: Record<PropertyKey, never>
        Returns: {
          banned: boolean
          confirmed: boolean
          email: string
          profile_state: string
          user_id: string
        }[]
      }
      undo_remote_interaction: {
        Args: { p_activity_id: string; p_actor_id: string }
        Returns: undefined
      }
      update_instance_health: {
        Args: { p_host: string; p_success: boolean }
        Returns: undefined
      }
      url_host: { Args: { p_url: string }; Returns: string }
      valid_personal_feed_rules: { Args: { rules: Json }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
      claim_request_status: "pending" | "approved" | "rejected"
      company_claim_status: "unclaimed" | "claimed" | "disputed" | "verified"
      company_role: "owner" | "admin" | "editor"
      company_size:
        | "1-10"
        | "11-50"
        | "51-200"
        | "201-500"
        | "501-1000"
        | "1001-5000"
        | "5001-10000"
        | "10000+"
      employment_type:
        | "full_time"
        | "part_time"
        | "contract"
        | "intern"
        | "freelance"
      section_visibility: "everyone" | "logged_in" | "connections"
      verification_status: "unverified" | "pending" | "verified" | "rejected"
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
      app_role: ["admin", "moderator", "user"],
      claim_request_status: ["pending", "approved", "rejected"],
      company_claim_status: ["unclaimed", "claimed", "disputed", "verified"],
      company_role: ["owner", "admin", "editor"],
      company_size: [
        "1-10",
        "11-50",
        "51-200",
        "201-500",
        "501-1000",
        "1001-5000",
        "5001-10000",
        "10000+",
      ],
      employment_type: [
        "full_time",
        "part_time",
        "contract",
        "intern",
        "freelance",
      ],
      section_visibility: ["everyone", "logged_in", "connections"],
      verification_status: ["unverified", "pending", "verified", "rejected"],
    },
  },
} as const
