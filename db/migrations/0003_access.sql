ALTER TYPE "public"."access_token_purpose" ADD VALUE 'revoke_device';--> statement-breakpoint
CREATE TABLE "playback_locks" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"playback_id" text NOT NULL,
	"session_id" uuid,
	"heartbeat_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "access_tokens" ADD COLUMN "device_id" uuid;--> statement-breakpoint
ALTER TABLE "playback_locks" ADD CONSTRAINT "playback_locks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playback_locks" ADD CONSTRAINT "playback_locks_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;