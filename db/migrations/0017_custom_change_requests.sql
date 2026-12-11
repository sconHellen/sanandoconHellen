CREATE TABLE "custom_change_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"custom_meditation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"message" text NOT NULL,
	"after_delivery" boolean DEFAULT false NOT NULL,
	"crisis" boolean DEFAULT false NOT NULL,
	"moderation" jsonb,
	"answered_at" timestamp with time zone,
	"answered_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "custom_change_requests" ADD CONSTRAINT "custom_change_requests_custom_meditation_id_custom_meditations_id_fk" FOREIGN KEY ("custom_meditation_id") REFERENCES "public"."custom_meditations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_change_requests" ADD CONSTRAINT "custom_change_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_change_requests" ADD CONSTRAINT "custom_change_requests_answered_by_users_id_fk" FOREIGN KEY ("answered_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "custom_change_requests_custom_idx" ON "custom_change_requests" USING btree ("custom_meditation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "custom_change_requests_open_uq" ON "custom_change_requests" USING btree ("custom_meditation_id") WHERE "custom_change_requests"."answered_at" is null;