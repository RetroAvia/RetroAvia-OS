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
      cadet_subjective_logs: {
        Row: {
          anxiety_level: number | null
          caffeine_mg: number | null
          clarity_level: number | null
          created_at: string
          date: string
          dominant_state: string | null
          energy_level: number | null
          focus_level: number | null
          id: string
          mood: number | null
          mood_tags: string[]
          muscle_soreness: number | null
          notes: string | null
          rumination_level: number | null
          source_app: string
          stress_level: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anxiety_level?: number | null
          caffeine_mg?: number | null
          clarity_level?: number | null
          created_at?: string
          date: string
          dominant_state?: string | null
          energy_level?: number | null
          focus_level?: number | null
          id?: string
          mood?: number | null
          mood_tags?: string[]
          muscle_soreness?: number | null
          notes?: string | null
          rumination_level?: number | null
          source_app?: string
          stress_level?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          anxiety_level?: number | null
          caffeine_mg?: number | null
          clarity_level?: number | null
          created_at?: string
          date?: string
          dominant_state?: string | null
          energy_level?: number | null
          focus_level?: number | null
          id?: string
          mood?: number | null
          mood_tags?: string[]
          muscle_soreness?: number | null
          notes?: string | null
          rumination_level?: number | null
          source_app?: string
          stress_level?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      client_error_logs: {
        Row: {
          component_stack: string | null
          created_at: string
          extra: NonNullable<Json>
          id: string
          message: string
          page_path: string | null
          source: string
          stack: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          component_stack?: string | null
          created_at?: string
          extra?: NonNullable<Json>
          id?: string
          message: string
          page_path?: string | null
          source: string
          stack?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          component_stack?: string | null
          created_at?: string
          extra?: NonNullable<Json>
          id?: string
          message?: string
          page_path?: string | null
          source?: string
          stack?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      karen_ai_usage: {
        Row: {
          briefing_count: number
          date: string
          oral_count: number
          oral_eval_count: number
          quiz_count: number
          regen_count: number
          retry_count: number
          updated_at: string
          user_id: string
          weekly_count: number
        }
        ComputedFields: never
        Insert: {
          briefing_count?: number
          date: string
          oral_count?: number
          oral_eval_count?: number
          quiz_count?: number
          regen_count?: number
          retry_count?: number
          updated_at?: string
          user_id: string
          weekly_count?: number
        }
        Update: {
          briefing_count?: number
          date?: string
          oral_count?: number
          oral_eval_count?: number
          quiz_count?: number
          regen_count?: number
          retry_count?: number
          updated_at?: string
          user_id?: string
          weekly_count?: number
        }
        Relationships: []
      }
      karen_briefings: {
        Row: {
          briefing_text: string
          created_at: string
          date: string
          directives: NonNullable<Json>
          id: string
          readiness_score: number
          regen_count: number
          score_breakdown: NonNullable<Json>
          tactical_advice: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          briefing_text: string
          created_at?: string
          date: string
          directives?: NonNullable<Json>
          id?: string
          readiness_score: number
          regen_count?: number
          score_breakdown?: NonNullable<Json>
          tactical_advice: string
          user_id: string
        }
        Update: {
          briefing_text?: string
          created_at?: string
          date?: string
          directives?: NonNullable<Json>
          id?: string
          readiness_score?: number
          regen_count?: number
          score_breakdown?: NonNullable<Json>
          tactical_advice?: string
          user_id?: string
        }
        Relationships: []
      }
      karen_weekly: {
        Row: {
          created_at: string
          model: string | null
          payload: NonNullable<Json>
          updated_at: string
          user_id: string
          week_closed: boolean
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          model?: string | null
          payload: NonNullable<Json>
          updated_at?: string
          user_id: string
          week_closed?: boolean
          week_start: string
        }
        Update: {
          created_at?: string
          model?: string | null
          payload?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          week_closed?: boolean
          week_start?: string
        }
        Relationships: []
      }
      os_cross_signals: {
        Row: {
          day: string
          exam_pressure_index: number | null
          is_deload: boolean
          mental_readiness: number | null
          next_exam_days: number | null
          next_exam_label: string | null
          post_study_state: string | null
          recommended_study_cap_pct: number | null
          recommended_training_mode: string | null
          recovery_day_active: boolean
          study_minutes: number
          study_sessions: number
          study_target_minutes: number | null
          updated_at: string
          user_id: string
          vitruvian_readiness: number | null
          workout_rpe: number | null
        }
        ComputedFields: never
        Insert: {
          day: string
          exam_pressure_index?: number | null
          is_deload?: boolean
          mental_readiness?: number | null
          next_exam_days?: number | null
          next_exam_label?: string | null
          post_study_state?: string | null
          recommended_study_cap_pct?: number | null
          recommended_training_mode?: string | null
          recovery_day_active?: boolean
          study_minutes?: number
          study_sessions?: number
          study_target_minutes?: number | null
          updated_at?: string
          user_id?: string
          vitruvian_readiness?: number | null
          workout_rpe?: number | null
        }
        Update: {
          day?: string
          exam_pressure_index?: number | null
          is_deload?: boolean
          mental_readiness?: number | null
          next_exam_days?: number | null
          next_exam_label?: string | null
          post_study_state?: string | null
          recommended_study_cap_pct?: number | null
          recommended_training_mode?: string | null
          recovery_day_active?: boolean
          study_minutes?: number
          study_sessions?: number
          study_target_minutes?: number | null
          updated_at?: string
          user_id?: string
          vitruvian_readiness?: number | null
          workout_rpe?: number | null
        }
        Relationships: []
      }
      os_thought_parking: {
        Row: {
          category: string
          created_at: string
          distortion_tag: string | null
          external_id: string | null
          id: string
          intensity: number | null
          intensity_after: number | null
          linked_context: string | null
          next_micro_action: string | null
          reframe_note: string | null
          source_app: string
          status: string
          thought_text: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          distortion_tag?: string | null
          external_id?: string | null
          id?: string
          intensity?: number | null
          intensity_after?: number | null
          linked_context?: string | null
          next_micro_action?: string | null
          reframe_note?: string | null
          source_app?: string
          status?: string
          thought_text: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          category?: string
          created_at?: string
          distortion_tag?: string | null
          external_id?: string | null
          id?: string
          intensity?: number | null
          intensity_after?: number | null
          linked_context?: string | null
          next_micro_action?: string | null
          reframe_note?: string | null
          source_app?: string
          status?: string
          thought_text?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      retroavia_admin_auth: {
        Row: {
          id: number
          pin_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          pin_hash: string
          updated_at?: string
        }
        Update: {
          id?: number
          pin_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      retroavia_analytics_events: {
        Row: {
          browser: string | null
          country: string | null
          created_at: string
          device: string | null
          event_name: string | null
          event_type: string
          event_value: number | null
          id: number
          lang: string | null
          meta: Json | null
          os: string | null
          path: string | null
          referrer_host: string | null
          session_id: string
          site: string
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
          viewport_w: number | null
          visitor_hash: string | null
        }
        ComputedFields: never
        Insert: {
          browser?: string | null
          country?: string | null
          created_at?: string
          device?: string | null
          event_name?: string | null
          event_type: string
          event_value?: number | null
          id?: never
          lang?: string | null
          meta?: Json | null
          os?: string | null
          path?: string | null
          referrer_host?: string | null
          session_id: string
          site?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          viewport_w?: number | null
          visitor_hash?: string | null
        }
        Update: {
          browser?: string | null
          country?: string | null
          created_at?: string
          device?: string | null
          event_name?: string | null
          event_type?: string
          event_value?: number | null
          id?: never
          lang?: string | null
          meta?: Json | null
          os?: string | null
          path?: string | null
          referrer_host?: string | null
          session_id?: string
          site?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          viewport_w?: number | null
          visitor_hash?: string | null
        }
        Relationships: []
      }
      retroavia_analytics_salts: {
        Row: {
          day: string
          salt: string
        }
        ComputedFields: never
        Insert: {
          day: string
          salt: string
        }
        Update: {
          day?: string
          salt?: string
        }
        Relationships: []
      }
      retroavia_contest_entries: {
        Row: {
          category: string
          consent_at: string
          consent_version: string
          contest_title: string
          created_at: string
          email: string | null
          id: string
          idea_details: string
          image_url: string | null
          instagram: string | null
          is_approved: boolean
          jury_score: number
          nickname: string
          sandbox_link: string | null
          theme_title: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          consent_at?: string
          consent_version?: string
          contest_title: string
          created_at?: string
          email?: string | null
          id?: string
          idea_details: string
          image_url?: string | null
          instagram?: string | null
          is_approved?: boolean
          jury_score?: number
          nickname: string
          sandbox_link?: string | null
          theme_title: string
        }
        Update: {
          category?: string
          consent_at?: string
          consent_version?: string
          contest_title?: string
          created_at?: string
          email?: string | null
          id?: string
          idea_details?: string
          image_url?: string | null
          instagram?: string | null
          is_approved?: boolean
          jury_score?: number
          nickname?: string
          sandbox_link?: string | null
          theme_title?: string
        }
        Relationships: []
      }
      retroavia_contests: {
        Row: {
          category: string
          champion_entry_id: string | null
          community_weight: number
          current_round: number
          deadline_text: string
          description_en: string
          description_it: string
          id: number
          is_active: boolean
          recognition_en: string
          recognition_it: string
          round_ends_at: string | null
          runner_up_entry_id: string | null
          show_jury_live: boolean
          status: string
          title_en: string
          title_it: string
          total_rounds: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          champion_entry_id?: string | null
          community_weight?: number
          current_round?: number
          deadline_text: string
          description_en: string
          description_it: string
          id?: number
          is_active?: boolean
          recognition_en: string
          recognition_it: string
          round_ends_at?: string | null
          runner_up_entry_id?: string | null
          show_jury_live?: boolean
          status?: string
          title_en: string
          title_it: string
          total_rounds?: number
          updated_at?: string
        }
        Update: {
          category?: string
          champion_entry_id?: string | null
          community_weight?: number
          current_round?: number
          deadline_text?: string
          description_en?: string
          description_it?: string
          id?: number
          is_active?: boolean
          recognition_en?: string
          recognition_it?: string
          round_ends_at?: string | null
          runner_up_entry_id?: string | null
          show_jury_live?: boolean
          status?: string
          title_en?: string
          title_it?: string
          total_rounds?: number
          updated_at?: string
        }
        Relationships: []
      }
      retroavia_delete_tokens: {
        Row: {
          expires_at: string
          object_name: string
        }
        ComputedFields: never
        Insert: {
          expires_at?: string
          object_name: string
        }
        Update: {
          expires_at?: string
          object_name?: string
        }
        Relationships: []
      }
      retroavia_hall_of_fame: {
        Row: {
          category: string
          community_pct: number | null
          concept_image_url: string | null
          created_at: string
          edition_label: string
          final_score: number | null
          id: string
          instagram: string | null
          jury_score: number | null
          nickname: string
          real_prototype_image_url: string | null
          runner_up_title: string | null
          source_entry_id: string | null
          theme_title: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          community_pct?: number | null
          concept_image_url?: string | null
          created_at?: string
          edition_label: string
          final_score?: number | null
          id?: string
          instagram?: string | null
          jury_score?: number | null
          nickname: string
          real_prototype_image_url?: string | null
          runner_up_title?: string | null
          source_entry_id?: string | null
          theme_title: string
        }
        Update: {
          category?: string
          community_pct?: number | null
          concept_image_url?: string | null
          created_at?: string
          edition_label?: string
          final_score?: number | null
          id?: string
          instagram?: string | null
          jury_score?: number | null
          nickname?: string
          real_prototype_image_url?: string | null
          runner_up_title?: string | null
          source_entry_id?: string | null
          theme_title?: string
        }
        Relationships: []
      }
      retroavia_pin_attempts: {
        Row: {
          failed_count: number
          id: number
          locked_until: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          failed_count?: number
          id?: number
          locked_until?: string | null
          updated_at?: string
        }
        Update: {
          failed_count?: number
          id?: number
          locked_until?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      retroavia_poll_votes: {
        Row: {
          option_id: string
          poll_id: string
          updated_at: string
          voter_id: string
        }
        ComputedFields: never
        Insert: {
          option_id: string
          poll_id: string
          updated_at?: string
          voter_id: string
        }
        Update: {
          option_id?: string
          poll_id?: string
          updated_at?: string
          voter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "retroavia_poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "retroavia_polls"
            referencedColumns: ["id"]
          },
        ]
      }
      retroavia_polls: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          options: NonNullable<Json>
          subtitle_en: string
          subtitle_it: string
          title_en: string
          title_it: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          options: NonNullable<Json>
          subtitle_en: string
          subtitle_it: string
          title_en: string
          title_it: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          options?: NonNullable<Json>
          subtitle_en?: string
          subtitle_it?: string
          title_en?: string
          title_it?: string
        }
        Relationships: []
      }
      retroavia_rate_limits: {
        Row: {
          bucket: string
          hits: number
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          hits?: number
          window_start?: string
        }
        Update: {
          bucket?: string
          hits?: number
          window_start?: string
        }
        Relationships: []
      }
      retroavia_reels: {
        Row: {
          cover_url: string
          created_at: string
          id: string
          reel_url: string
          sort_order: number
          tag_label: string
          title_en: string
          title_it: string
        }
        ComputedFields: never
        Insert: {
          cover_url: string
          created_at?: string
          id?: string
          reel_url?: string
          sort_order?: number
          tag_label?: string
          title_en: string
          title_it: string
        }
        Update: {
          cover_url?: string
          created_at?: string
          id?: string
          reel_url?: string
          sort_order?: number
          tag_label?: string
          title_en?: string
          title_it?: string
        }
        Relationships: []
      }
      retroavia_security_events: {
        Row: {
          created_at: string
          detail: string | null
          id: number
          ip_hash: string | null
          kind: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          id?: never
          ip_hash?: string | null
          kind: string
        }
        Update: {
          created_at?: string
          detail?: string | null
          id?: never
          ip_hash?: string | null
          kind?: string
        }
        Relationships: []
      }
      retroavia_tournament_matches: {
        Row: {
          created_at: string
          entry_a_id: string | null
          entry_b_id: string | null
          id: string
          is_bye: boolean
          match_index: number
          round_number: number
          score_a: number | null
          score_b: number | null
          status: string
          votes_a: number
          votes_b: number
          winner_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_a_id?: string | null
          entry_b_id?: string | null
          id?: string
          is_bye?: boolean
          match_index: number
          round_number: number
          score_a?: number | null
          score_b?: number | null
          status?: string
          votes_a?: number
          votes_b?: number
          winner_id?: string | null
        }
        Update: {
          created_at?: string
          entry_a_id?: string | null
          entry_b_id?: string | null
          id?: string
          is_bye?: boolean
          match_index?: number
          round_number?: number
          score_a?: number | null
          score_b?: number | null
          status?: string
          votes_a?: number
          votes_b?: number
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "retroavia_tournament_matches_entry_a_id_fkey"
            columns: ["entry_a_id"]
            isOneToOne: false
            referencedRelation: "retroavia_contest_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retroavia_tournament_matches_entry_b_id_fkey"
            columns: ["entry_b_id"]
            isOneToOne: false
            referencedRelation: "retroavia_contest_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retroavia_tournament_matches_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "retroavia_contest_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      retroavia_tournament_votes: {
        Row: {
          entry_id: string
          match_id: string
          updated_at: string
          voter_id: string
        }
        ComputedFields: never
        Insert: {
          entry_id: string
          match_id: string
          updated_at?: string
          voter_id: string
        }
        Update: {
          entry_id?: string
          match_id?: string
          updated_at?: string
          voter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "retroavia_tournament_votes_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "retroavia_contest_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retroavia_tournament_votes_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "retroavia_tournament_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      retroavia_upload_tokens: {
        Row: {
          expires_at: string
          folder: string
          token: string
        }
        ComputedFields: never
        Insert: {
          expires_at?: string
          folder: string
          token: string
        }
        Update: {
          expires_at?: string
          folder?: string
          token?: string
        }
        Relationships: []
      }
      retroavia_workbench: {
        Row: {
          category: string
          eta_text_en: string
          eta_text_it: string
          id: number
          image_url: string | null
          is_active: boolean
          progress_pct: number
          status_note_en: string
          status_note_it: string
          title_en: string
          title_it: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          eta_text_en: string
          eta_text_it: string
          id?: number
          image_url?: string | null
          is_active?: boolean
          progress_pct?: number
          status_note_en: string
          status_note_it: string
          title_en: string
          title_it: string
          updated_at?: string
        }
        Update: {
          category?: string
          eta_text_en?: string
          eta_text_it?: string
          id?: number
          image_url?: string | null
          is_active?: boolean
          progress_pct?: number
          status_note_en?: string
          status_note_it?: string
          title_en?: string
          title_it?: string
          updated_at?: string
        }
        Relationships: []
      }
      ros_activity_log: {
        Row: {
          action: string
          actor_id: string
          after_data: Json | null
          before_data: Json | null
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          reverted_at: string | null
          summary: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          reverted_at?: string | null
          summary: string
        }
        Update: {
          action?: string
          actor_id?: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          reverted_at?: string | null
          summary?: string
        }
        Relationships: []
      }
      ros_ai_cache: {
        Row: {
          action: string
          cache_key: string
          created_at: string
          expires_at: string
          model: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          cache_key: string
          created_at?: string
          expires_at: string
          model?: string
          payload: NonNullable<Json>
        }
        Update: {
          action?: string
          cache_key?: string
          created_at?: string
          expires_at?: string
          model?: string
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      ros_allowed_owners: {
        Row: {
          created_at: string
          label: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          label?: string
          user_id: string
        }
        Update: {
          created_at?: string
          label?: string
          user_id?: string
        }
        Relationships: []
      }
      ros_bom_items: {
        Row: {
          created_at: string
          id: string
          material_id: string
          product_id: string
          qty_required: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          material_id: string
          product_id: string
          qty_required: number
        }
        Update: {
          created_at?: string
          id?: string
          material_id?: string
          product_id?: string
          qty_required?: number
        }
        Relationships: [
          {
            foreignKeyName: "ros_bom_items_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "ros_materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ros_bom_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "ros_products"
            referencedColumns: ["id"]
          },
        ]
      }
      ros_content_items: {
        Row: {
          caption: string
          checklist_json: NonNullable<Json>
          created_at: string
          deleted_at: string | null
          format: string
          hashtags: string
          hook_id: string | null
          id: string
          linked_product_id: string | null
          notes: string
          platforms: string[]
          post_url: string
          published_at: string | null
          scheduled_for: string | null
          script_json: NonNullable<Json>
          status: string
          theme: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          checklist_json?: NonNullable<Json>
          created_at?: string
          deleted_at?: string | null
          format?: string
          hashtags?: string
          hook_id?: string | null
          id?: string
          linked_product_id?: string | null
          notes?: string
          platforms?: string[]
          post_url?: string
          published_at?: string | null
          scheduled_for?: string | null
          script_json?: NonNullable<Json>
          status?: string
          theme?: string
          title: string
          updated_at?: string
        }
        Update: {
          caption?: string
          checklist_json?: NonNullable<Json>
          created_at?: string
          deleted_at?: string | null
          format?: string
          hashtags?: string
          hook_id?: string | null
          id?: string
          linked_product_id?: string | null
          notes?: string
          platforms?: string[]
          post_url?: string
          published_at?: string | null
          scheduled_for?: string | null
          script_json?: NonNullable<Json>
          status?: string
          theme?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ros_content_items_hook_id_fkey"
            columns: ["hook_id"]
            isOneToOne: false
            referencedRelation: "ros_hooks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ros_content_items_linked_product_id_fkey"
            columns: ["linked_product_id"]
            isOneToOne: false
            referencedRelation: "ros_products"
            referencedColumns: ["id"]
          },
        ]
      }
      ros_content_metrics: {
        Row: {
          avg_watch_sec: number
          comments: number
          content_id: string
          dm_received: number
          duration_sec: number
          hook_3s_pct: number
          id: string
          likes: number
          orders_generated: number
          platform: string
          recorded_at: string
          saves: number
          shares: number
          snapshot_label: string
          views: number
          viral_score: number
          what_to_improve: string
          what_worked: string
        }
        ComputedFields: never
        Insert: {
          avg_watch_sec?: number
          comments?: number
          content_id: string
          dm_received?: number
          duration_sec?: number
          hook_3s_pct?: number
          id?: string
          likes?: number
          orders_generated?: number
          platform?: string
          recorded_at?: string
          saves?: number
          shares?: number
          snapshot_label?: string
          views?: number
          viral_score?: number
          what_to_improve?: string
          what_worked?: string
        }
        Update: {
          avg_watch_sec?: number
          comments?: number
          content_id?: string
          dm_received?: number
          duration_sec?: number
          hook_3s_pct?: number
          id?: string
          likes?: number
          orders_generated?: number
          platform?: string
          recorded_at?: string
          saves?: number
          shares?: number
          snapshot_label?: string
          views?: number
          viral_score?: number
          what_to_improve?: string
          what_worked?: string
        }
        Relationships: [
          {
            foreignKeyName: "ros_content_metrics_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "ros_content_items"
            referencedColumns: ["id"]
          },
        ]
      }
      ros_customers: {
        Row: {
          channel: string
          contact_info: string
          created_at: string
          deleted_at: string | null
          handle: string
          id: string
          name: string
          notes: string
          preferences: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          contact_info?: string
          created_at?: string
          deleted_at?: string | null
          handle?: string
          id?: string
          name: string
          notes?: string
          preferences?: string
          updated_at?: string
        }
        Update: {
          channel?: string
          contact_info?: string
          created_at?: string
          deleted_at?: string | null
          handle?: string
          id?: string
          name?: string
          notes?: string
          preferences?: string
          updated_at?: string
        }
        Relationships: []
      }
      ros_hooks: {
        Row: {
          avg_retention_3s: number | null
          category: string
          created_at: string
          deleted_at: string | null
          id: string
          notes: string
          text: string
          updated_at: string
          uses_count: number
        }
        ComputedFields: never
        Insert: {
          avg_retention_3s?: number | null
          category?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          notes?: string
          text: string
          updated_at?: string
          uses_count?: number
        }
        Update: {
          avg_retention_3s?: number | null
          category?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          notes?: string
          text?: string
          updated_at?: string
          uses_count?: number
        }
        Relationships: []
      }
      ros_materials: {
        Row: {
          category: string
          created_at: string
          deleted_at: string | null
          id: string
          last_purchase_url: string
          last_purchased_at: string | null
          min_stock_qty: number
          name: string
          notes: string
          preferred_supplier_id: string | null
          sku: string
          stock_qty: number
          unit: string
          unit_cost_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          last_purchase_url?: string
          last_purchased_at?: string | null
          min_stock_qty?: number
          name: string
          notes?: string
          preferred_supplier_id?: string | null
          sku?: string
          stock_qty?: number
          unit?: string
          unit_cost_cents?: number
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          last_purchase_url?: string
          last_purchased_at?: string | null
          min_stock_qty?: number
          name?: string
          notes?: string
          preferred_supplier_id?: string | null
          sku?: string
          stock_qty?: number
          unit?: string
          unit_cost_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ros_materials_preferred_supplier_id_fkey"
            columns: ["preferred_supplier_id"]
            isOneToOne: false
            referencedRelation: "ros_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      ros_order_items: {
        Row: {
          created_at: string
          custom_theme: string
          id: string
          notes: string
          order_id: string
          product_id: string | null
          product_name_snapshot: string
          qty: number
          unit_price_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_theme?: string
          id?: string
          notes?: string
          order_id: string
          product_id?: string | null
          product_name_snapshot: string
          qty?: number
          unit_price_cents?: number
        }
        Update: {
          created_at?: string
          custom_theme?: string
          id?: string
          notes?: string
          order_id?: string
          product_id?: string | null
          product_name_snapshot?: string
          qty?: number
          unit_price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "ros_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "ros_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ros_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "ros_products"
            referencedColumns: ["id"]
          },
        ]
      }
      ros_orders: {
        Row: {
          channel: string
          created_at: string
          customer_id: string | null
          deleted_at: string | null
          delivered_at: string | null
          due_date: string | null
          followup_done: boolean
          id: string
          materials_cost_cents: number
          net_profit_cents: number
          notes: string
          order_code: string
          platform_fee_cents: number
          shipping_charged_cents: number
          shipping_cost_cents: number
          status: string
          stock_deducted: boolean
          subtotal_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          customer_id?: string | null
          deleted_at?: string | null
          delivered_at?: string | null
          due_date?: string | null
          followup_done?: boolean
          id?: string
          materials_cost_cents?: number
          net_profit_cents?: number
          notes?: string
          order_code: string
          platform_fee_cents?: number
          shipping_charged_cents?: number
          shipping_cost_cents?: number
          status?: string
          stock_deducted?: boolean
          subtotal_cents?: number
          updated_at?: string
        }
        Update: {
          channel?: string
          created_at?: string
          customer_id?: string | null
          deleted_at?: string | null
          delivered_at?: string | null
          due_date?: string | null
          followup_done?: boolean
          id?: string
          materials_cost_cents?: number
          net_profit_cents?: number
          notes?: string
          order_code?: string
          platform_fee_cents?: number
          shipping_charged_cents?: number
          shipping_cost_cents?: number
          status?: string
          stock_deducted?: boolean
          subtotal_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ros_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "ros_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      ros_products: {
        Row: {
          active: boolean
          base_price_cents: number
          category: string
          created_at: string
          deleted_at: string | null
          filament_grams: number
          id: string
          labor_min: number
          name: string
          notes: string
          print_time_min: number
          sku: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          base_price_cents?: number
          category?: string
          created_at?: string
          deleted_at?: string | null
          filament_grams?: number
          id?: string
          labor_min?: number
          name: string
          notes?: string
          print_time_min?: number
          sku?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          base_price_cents?: number
          category?: string
          created_at?: string
          deleted_at?: string | null
          filament_grams?: number
          id?: string
          labor_min?: number
          name?: string
          notes?: string
          print_time_min?: number
          sku?: string
          updated_at?: string
        }
        Relationships: []
      }
      ros_settings: {
        Row: {
          annual_occasional_limit_cents: number
          budget_growth_pct: number
          budget_personal_pct: number
          budget_stock_pct: number
          dac7_amount_limit_cents: number
          dac7_sales_limit: number
          default_channels: NonNullable<Json>
          electricity_cost_per_kwh_cents: number
          filament_cost_per_kg_cents: number
          id: number
          initial_cash_cents: number
          monthly_profit_goal_cents: number
          monthly_revenue_goal_cents: number
          onboarding_completed: boolean
          printer_wattage: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          annual_occasional_limit_cents?: number
          budget_growth_pct?: number
          budget_personal_pct?: number
          budget_stock_pct?: number
          dac7_amount_limit_cents?: number
          dac7_sales_limit?: number
          default_channels?: NonNullable<Json>
          electricity_cost_per_kwh_cents?: number
          filament_cost_per_kg_cents?: number
          id?: number
          initial_cash_cents?: number
          monthly_profit_goal_cents?: number
          monthly_revenue_goal_cents?: number
          onboarding_completed?: boolean
          printer_wattage?: number
          updated_at?: string
        }
        Update: {
          annual_occasional_limit_cents?: number
          budget_growth_pct?: number
          budget_personal_pct?: number
          budget_stock_pct?: number
          dac7_amount_limit_cents?: number
          dac7_sales_limit?: number
          default_channels?: NonNullable<Json>
          electricity_cost_per_kwh_cents?: number
          filament_cost_per_kg_cents?: number
          id?: number
          initial_cash_cents?: number
          monthly_profit_goal_cents?: number
          monthly_revenue_goal_cents?: number
          onboarding_completed?: boolean
          printer_wattage?: number
          updated_at?: string
        }
        Relationships: []
      }
      ros_shipments: {
        Row: {
          carrier: string
          created_at: string
          deleted_at: string | null
          delivered_at: string | null
          direction: string
          expected_at: string | null
          id: string
          label: string
          notes: string
          order_id: string | null
          shipped_at: string | null
          status: string
          supplier_id: string | null
          tracking_code: string
          tracking_url: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          carrier?: string
          created_at?: string
          deleted_at?: string | null
          delivered_at?: string | null
          direction?: string
          expected_at?: string | null
          id?: string
          label: string
          notes?: string
          order_id?: string | null
          shipped_at?: string | null
          status?: string
          supplier_id?: string | null
          tracking_code?: string
          tracking_url?: string
          updated_at?: string
        }
        Update: {
          carrier?: string
          created_at?: string
          deleted_at?: string | null
          delivered_at?: string | null
          direction?: string
          expected_at?: string | null
          id?: string
          label?: string
          notes?: string
          order_id?: string | null
          shipped_at?: string | null
          status?: string
          supplier_id?: string | null
          tracking_code?: string
          tracking_url?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ros_shipments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "ros_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ros_shipments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "ros_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      ros_stock_movements: {
        Row: {
          created_at: string
          delta_qty: number
          id: string
          material_id: string
          notes: string
          order_id: string | null
          reason: string
          unit_cost_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta_qty: number
          id?: string
          material_id: string
          notes?: string
          order_id?: string | null
          reason?: string
          unit_cost_cents?: number
        }
        Update: {
          created_at?: string
          delta_qty?: number
          id?: string
          material_id?: string
          notes?: string
          order_id?: string | null
          reason?: string
          unit_cost_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "ros_stock_movements_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "ros_materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ros_stock_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "ros_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      ros_suppliers: {
        Row: {
          avg_lead_days: number
          created_at: string
          deleted_at: string | null
          id: string
          name: string
          notes: string
          shipping_cost_cents: number
          updated_at: string
          website_url: string
        }
        ComputedFields: never
        Insert: {
          avg_lead_days?: number
          created_at?: string
          deleted_at?: string | null
          id?: string
          name: string
          notes?: string
          shipping_cost_cents?: number
          updated_at?: string
          website_url?: string
        }
        Update: {
          avg_lead_days?: number
          created_at?: string
          deleted_at?: string | null
          id?: string
          name?: string
          notes?: string
          shipping_cost_cents?: number
          updated_at?: string
          website_url?: string
        }
        Relationships: []
      }
      ros_templates: {
        Row: {
          body: string
          channel: string
          created_at: string
          deleted_at: string | null
          id: string
          kind: string
          title: string
          updated_at: string
          variables: string[]
        }
        ComputedFields: never
        Insert: {
          body: string
          channel?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: string
          title: string
          updated_at?: string
          variables?: string[]
        }
        Update: {
          body?: string
          channel?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: string
          title?: string
          updated_at?: string
          variables?: string[]
        }
        Relationships: []
      }
      ros_transactions: {
        Row: {
          amount_cents: number
          category: string
          channel: string
          created_at: string
          deleted_at: string | null
          description: string
          id: string
          kofi_message_id: string | null
          notes: string
          occurred_on: string
          order_id: string | null
          supplier_id: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          category?: string
          channel?: string
          created_at?: string
          deleted_at?: string | null
          description: string
          id?: string
          kofi_message_id?: string | null
          notes?: string
          occurred_on?: string
          order_id?: string | null
          supplier_id?: string | null
          type: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          category?: string
          channel?: string
          created_at?: string
          deleted_at?: string | null
          description?: string
          id?: string
          kofi_message_id?: string | null
          notes?: string
          occurred_on?: string
          order_id?: string | null
          supplier_id?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ros_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "ros_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ros_transactions_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "ros_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suit_biometrics: {
        Row: {
          active_calories: number | null
          active_period_kind: string | null
          created_at: string
          date: string
          hrv_ms: number | null
          id: string
          raw_data: NonNullable<Json>
          resting_hr: number | null
          sleep_deep_min: number | null
          sleep_rem_min: number | null
          sleep_total_min: number | null
          source: string | null
          steps: number | null
          training_fatigue_index: number | null
          updated_at: string
          user_id: string
          vitruvian_readiness: number | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          active_calories?: number | null
          active_period_kind?: string | null
          created_at?: string
          date: string
          hrv_ms?: number | null
          id?: string
          raw_data?: NonNullable<Json>
          resting_hr?: number | null
          sleep_deep_min?: number | null
          sleep_rem_min?: number | null
          sleep_total_min?: number | null
          source?: string | null
          steps?: number | null
          training_fatigue_index?: number | null
          updated_at?: string
          user_id: string
          vitruvian_readiness?: number | null
          weight_kg?: number | null
        }
        Update: {
          active_calories?: number | null
          active_period_kind?: string | null
          created_at?: string
          date?: string
          hrv_ms?: number | null
          id?: string
          raw_data?: NonNullable<Json>
          resting_hr?: number | null
          sleep_deep_min?: number | null
          sleep_rem_min?: number | null
          sleep_total_min?: number | null
          source?: string | null
          steps?: number | null
          training_fatigue_index?: number | null
          updated_at?: string
          user_id?: string
          vitruvian_readiness?: number | null
          weight_kg?: number | null
        }
        Relationships: []
      }
      user_data: {
        Row: {
          app_state: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_state: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Update: {
          app_state?: NonNullable<Json>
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
      bump_karen_quiz_usage: {
        Args: { p_date: string; p_user_id: string }
        Returns: number
      }
      bump_karen_usage: {
        Args: { p_date: string; p_kind: string; p_user_id: string }
        Returns: number
      }
      os_mfa_satisfied: { Args: Record<PropertyKey, never>; Returns: boolean }
      retroavia_admin_action: {
        Args: { p_action: string; p_payload?: Json; p_pin: string }
        Returns: Json
      }
      retroavia_admin_analytics: {
        Args: { p_days?: number; p_pin: string; p_site?: string }
        Returns: Json
      }
      retroavia_an_report: {
        Args: { p_days?: number; p_site?: string }
        Returns: Json
      }
      retroavia_an_summary: {
        Args: { p_from: string; p_site: string; p_to: string }
        Returns: Json
      }
      retroavia_an_top: {
        Args: {
          p_col: string
          p_from: string
          p_limit?: number
          p_site: string
          p_to: string
          p_type: string
        }
        Returns: Json
      }
      retroavia_an_txt: { Args: { p: string; p_len: number }; Returns: string }
      retroavia_build_state: {
        Args: { p_is_admin?: boolean; p_voter_id?: string }
        Returns: Json
      }
      retroavia_can_delete_media: {
        Args: { p_object_name: string }
        Returns: boolean
      }
      retroavia_can_upload_media: {
        Args: { p_object_name: string }
        Returns: boolean
      }
      retroavia_check_admin_pin_guarded: {
        Args: { p_pin: string }
        Returns: string
      }
      retroavia_contest_submit: {
        Args: {
          p_category?: string
          p_email: string
          p_honeypot?: string
          p_idea_details: string
          p_image_url?: string
          p_instagram: string
          p_nickname: string
          p_theme_title: string
        }
        Returns: Json
      }
      retroavia_get_state: { Args: { p_voter_id?: string }; Returns: Json }
      retroavia_is_safe_media_url: {
        Args: { p_allow_reels?: boolean; p_url: string }
        Returns: boolean
      }
      retroavia_poll_vote: {
        Args: { p_option_id: string; p_poll_id: string; p_voter_id: string }
        Returns: Json
      }
      retroavia_queue_media_delete: { Args: { p_url: string }; Returns: string }
      retroavia_sanitize_entry: {
        Args: {
          p_entry: Omit<
            Database["public"]["Tables"]["retroavia_contest_entries"]["Row"],
            Database["public"]["Tables"]["retroavia_contest_entries"]["ComputedFields"]
          >
          p_include_jury: boolean
        }
        Returns: Json
      }
      retroavia_sec_check_rate: {
        Args: { p_bucket: string; p_max_hits: number; p_window: string }
        Returns: boolean
      }
      retroavia_sec_ip_hash: { Args: { p_scope: string }; Returns: string }
      retroavia_sec_log: {
        Args: { p_detail?: string; p_kind: string }
        Returns: undefined
      }
      retroavia_seed_order: { Args: { p_size: number }; Returns: number[] }
      retroavia_tournament_vote: {
        Args: { p_entry_id: string; p_match_id: string; p_voter_id: string }
        Returns: Json
      }
      retroavia_track: { Args: { p_ctx: Json; p_events: Json }; Returns: Json }
      retroavia_verify_pin: { Args: { p_pin: string }; Returns: boolean }
      ros_apply_order_stock: {
        Args: { p_mode: string; p_order_id: string }
        Returns: Json
      }
      ros_create_order_atomic: {
        Args: { p_customer?: Json; p_items: Json; p_order: Json }
        Returns: Json
      }
      ros_get_hub_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      ros_get_site_pulse: { Args: { p_days?: number }; Returns: Json }
      ros_is_owner: { Args: Record<PropertyKey, never>; Returns: boolean }
      ros_update_workbench: {
        Args: {
          p_category?: string
          p_eta_text_it?: string
          p_is_active?: boolean
          p_progress_pct: number
          p_status_note_it: string
          p_title_it: string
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
