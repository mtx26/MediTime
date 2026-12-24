CREATE TABLE "calendar_settings" (
	"calendar_id" uuid PRIMARY KEY NOT NULL,
	"stock_decrement_method" text DEFAULT 'weekly_pillbox' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"notifications_enabled" boolean DEFAULT true NOT NULL,
	CONSTRAINT "calendar_settings_stock_decrement_method_chk" CHECK (stock_decrement_method = ANY (ARRAY['weekly_pillbox'::text, 'daily_midnight'::text]))
);
--> statement-breakpoint
CREATE TABLE "calendars" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_uid" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "ics_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"calendar_id" uuid NOT NULL,
	"owner_uid" uuid NOT NULL,
	"token" text DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"last_accessed_at" timestamp with time zone,
	"last_user_agent" text,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ics_tokens_token_key" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"calendar_id" uuid NOT NULL,
	"invited_email" text,
	"role" text DEFAULT 'write' NOT NULL,
	"token" uuid DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now(),
	"accepted_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "invitations_token_key" UNIQUE("token"),
	CONSTRAINT "invitations_role_check" CHECK (role = ANY (ARRAY['read'::text, 'write'::text, 'admin'::text]))
);
--> statement-breakpoint
CREATE TABLE "medicaments_afmps" (
	"name" text,
	"dose" text,
	"forme_pharmaceutique" text,
	"voie_administration" text,
	"conditionnement" text,
	"substance_active" text,
	"code_atc" text,
	"code_cnk" text,
	"code_fmd" text,
	"url_notice_fr" text,
	"url_notice_nl" text,
	"url_notice_de" text,
	"url_rcp" text,
	"url_summary_rmp_fr" text,
	"url_summary_rmp_nl" text,
	"url_summary_rmp_de" text,
	"date_derniere_publication_rcp_notice" date,
	"date_derniere_approbation_rcp_notice" date,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "medicaments_afmps_code_fmd_key" UNIQUE("code_fmd")
);
--> statement-breakpoint
CREATE TABLE "medicine_box_conditions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"box_id" uuid NOT NULL,
	"time_of_day" text DEFAULT 'morning' NOT NULL,
	"interval_days" integer DEFAULT 1 NOT NULL,
	"start_date" date,
	"tablet_count" double precision NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"deleted_at" timestamp with time zone,
	"max_date" timestamp with time zone,
	CONSTRAINT "medicine_box_conditions_time_of_day_check" CHECK (time_of_day = ANY (ARRAY['morning'::text, 'noon'::text, 'evening'::text]))
);
--> statement-breakpoint
CREATE TABLE "medicine_boxes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"calendar_id" uuid NOT NULL,
	"name" text NOT NULL,
	"stock_quantity" double precision DEFAULT '0' NOT NULL,
	"stock_alert_threshold" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"box_capacity" integer DEFAULT 0 NOT NULL,
	"dose" integer,
	"deleted_at" timestamp with time zone,
	"code_fmd" text
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text,
	"content" jsonb,
	"read" boolean DEFAULT false NOT NULL,
	"timestamp" timestamp with time zone DEFAULT now(),
	"sender_uid" uuid,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"shared_calendar_id" uuid,
	"calendar_id" uuid,
	"medication_id" uuid
);
--> statement-breakpoint
CREATE TABLE "pillbox_uses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"calendar_id" uuid NOT NULL,
	"prepared_at" timestamp with time zone DEFAULT now() NOT NULL,
	"prepared_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"restored_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "push_tokens" (
	"uid" uuid NOT NULL,
	"token" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"device_name" text,
	"provider" text DEFAULT 'fcm' NOT NULL,
	"platform" text,
	"project_id" text,
	CONSTRAINT "fcm_tokens_uid_token_unique" UNIQUE("uid","token"),
	CONSTRAINT "fcm_tokens_platform_check" CHECK (platform = ANY (ARRAY['ios'::text, 'android'::text, 'web'::text])),
	CONSTRAINT "fcm_tokens_provider_check" CHECK (provider = ANY (ARRAY['expo'::text, 'fcm'::text]))
);
--> statement-breakpoint
CREATE TABLE "shared_calendar_settings" (
	"shared_calendar_id" uuid PRIMARY KEY NOT NULL,
	"notifications_enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "shared_calendars" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"calendar_id" uuid NOT NULL,
	"receiver_uid" uuid NOT NULL,
	"access" text DEFAULT 'edit' NOT NULL,
	"accepted_at" timestamp with time zone,
	"token" uuid DEFAULT gen_random_uuid(),
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"deleted_at" timestamp with time zone,
	CONSTRAINT "shared_calendars_token_key" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "shared_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"calendar_id" uuid NOT NULL,
	"expires_at" timestamp with time zone,
	"owner_uid" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"display_name" text,
	"photo_url" text,
	"role" text DEFAULT 'user' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"email_enabled" boolean DEFAULT true,
	"push_enabled" boolean DEFAULT true,
	"sms_enabled" boolean DEFAULT false NOT NULL,
	"phone" text,
	"updated_at" timestamp with time zone DEFAULT now(),
	"notification_time" time DEFAULT '08:00:00' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "calendar_settings" ADD CONSTRAINT "calendar_settings_calendar_id_fkey" FOREIGN KEY ("calendar_id") REFERENCES "public"."calendars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendars" ADD CONSTRAINT "calendars_owner_uid_fkey" FOREIGN KEY ("owner_uid") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ics_tokens" ADD CONSTRAINT "ics_tokens_calendar_id_fkey" FOREIGN KEY ("calendar_id") REFERENCES "public"."calendars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ics_tokens" ADD CONSTRAINT "ics_tokens_owner_uid_fkey" FOREIGN KEY ("owner_uid") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_calendar_id_fkey" FOREIGN KEY ("calendar_id") REFERENCES "public"."calendars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medicine_box_conditions" ADD CONSTRAINT "medicine_box_conditions_box_id_fkey" FOREIGN KEY ("box_id") REFERENCES "public"."medicine_boxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medicine_boxes" ADD CONSTRAINT "fk_medicine_boxes_code_fmd" FOREIGN KEY ("code_fmd") REFERENCES "public"."medicaments_afmps"("code_fmd") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medicine_boxes" ADD CONSTRAINT "medicine_boxes_calendar_id_fkey" FOREIGN KEY ("calendar_id") REFERENCES "public"."calendars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_calendar_id_fkey" FOREIGN KEY ("calendar_id") REFERENCES "public"."calendars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_medication_id_fkey" FOREIGN KEY ("medication_id") REFERENCES "public"."medicine_boxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_sender_uid_fkey" FOREIGN KEY ("sender_uid") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_shared_calendar_id_fkey" FOREIGN KEY ("shared_calendar_id") REFERENCES "public"."shared_calendars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pillbox_uses" ADD CONSTRAINT "pillbox_uses_calendar_id_fkey" FOREIGN KEY ("calendar_id") REFERENCES "public"."calendars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pillbox_uses" ADD CONSTRAINT "pillbox_uses_prepared_by_fkey" FOREIGN KEY ("prepared_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_tokens" ADD CONSTRAINT "fcm_tokens_uid_fkey" FOREIGN KEY ("uid") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_calendar_settings" ADD CONSTRAINT "shared_calendar_settings_shared_calendar_id_fkey" FOREIGN KEY ("shared_calendar_id") REFERENCES "public"."shared_calendars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_calendars" ADD CONSTRAINT "calendar_shared_users_calendar_id_fkey" FOREIGN KEY ("calendar_id") REFERENCES "public"."calendars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_calendars" ADD CONSTRAINT "calendar_shared_users_receiver_uid_fkey" FOREIGN KEY ("receiver_uid") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_tokens" ADD CONSTRAINT "shared_tokens_calendar_id_fkey" FOREIGN KEY ("calendar_id") REFERENCES "public"."calendars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_tokens" ADD CONSTRAINT "shared_tokens_owner_uid_fkey" FOREIGN KEY ("owner_uid") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_id_fkey" FOREIGN KEY ("id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invitations_calendar_id_idx" ON "invitations" USING btree ("calendar_id" uuid_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "invitations_token_idx" ON "invitations" USING btree ("token" uuid_ops);--> statement-breakpoint
CREATE INDEX "idx_medicaments_afmps_name_pattern" ON "medicaments_afmps" USING btree ("name" text_pattern_ops);
-- Triggers kept from the previous schema (not modelled by Drizzle).
CREATE FUNCTION public.ensure_calendar_settings() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  INSERT INTO public.calendar_settings (calendar_id)  -- valeurs par défaut déjà en DEFAULT
  VALUES (NEW.id)
  ON CONFLICT (calendar_id) DO NOTHING;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION public.ensure_shared_calendar_settings() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  INSERT INTO public.shared_calendar_settings (shared_calendar_id)
  VALUES (NEW.id)
  ON CONFLICT (shared_calendar_id) DO NOTHING;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION public.touch_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER trg_ensure_calendar_settings AFTER INSERT ON public.calendars FOR EACH ROW EXECUTE FUNCTION public.ensure_calendar_settings();
--> statement-breakpoint
CREATE TRIGGER trg_ensure_shared_calendar_settings AFTER INSERT ON public.shared_calendars FOR EACH ROW EXECUTE FUNCTION public.ensure_shared_calendar_settings();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_bis_medicaments_afmps BEFORE UPDATE ON public.medicaments_afmps FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_calendar_settings BEFORE UPDATE ON public.calendar_settings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_calendars BEFORE UPDATE ON public.calendars FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_fcm_tokens BEFORE UPDATE ON public.push_tokens FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_ics_tokens BEFORE UPDATE ON public.ics_tokens FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_invitations BEFORE UPDATE ON public.invitations FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_medicine_box_conditions BEFORE UPDATE ON public.medicine_box_conditions FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_medicine_boxes BEFORE UPDATE ON public.medicine_boxes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_notifications BEFORE UPDATE ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_pillbox_preparations BEFORE UPDATE ON public.pillbox_uses FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_shared_calendar_settings BEFORE UPDATE ON public.shared_calendar_settings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_shared_calendars BEFORE UPDATE ON public.shared_calendars FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_shared_tokens BEFORE UPDATE ON public.shared_tokens FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_touch_updated_at_users BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
