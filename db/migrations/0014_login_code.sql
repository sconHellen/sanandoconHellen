ALTER TYPE "public"."access_token_purpose" ADD VALUE 'login_code';--> statement-breakpoint
ALTER TABLE "access_tokens" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;