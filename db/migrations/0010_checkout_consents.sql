CREATE TABLE "checkout_consents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item" text NOT NULL,
	"checks" jsonb NOT NULL,
	"versions" jsonb NOT NULL,
	"user_id" uuid,
	"hotmart_transaction" text,
	"linked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "checkout_consents" ADD CONSTRAINT "checkout_consents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "checkout_consents_user_idx" ON "checkout_consents" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "checkout_consents_created_idx" ON "checkout_consents" USING btree ("created_at");