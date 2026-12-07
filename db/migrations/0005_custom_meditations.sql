CREATE TABLE "custom_meditations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"call_name" text NOT NULL,
	"intention" text NOT NULL,
	"crisis" boolean DEFAULT false NOT NULL,
	"moderation" jsonb,
	"brief_at" timestamp with time zone NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"media_key" text,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "custom_meditations" ADD CONSTRAINT "custom_meditations_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_meditations" ADD CONSTRAINT "custom_meditations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "custom_meditations_order_uq" ON "custom_meditations" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "custom_meditations_user_idx" ON "custom_meditations" USING btree ("user_id");