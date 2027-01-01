CREATE TYPE "public"."ai_report_kind" AS ENUM('daily', 'weekly');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'reportDaily';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'reportWeekly';--> statement-breakpoint
CREATE TABLE "ai_notes" (
	"key" text PRIMARY KEY NOT NULL,
	"note" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "ai_report_kind" NOT NULL,
	"day" date NOT NULL,
	"facts" jsonb NOT NULL,
	"links" jsonb NOT NULL,
	"note" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_reports_kind_day_uq" ON "ai_reports" USING btree ("kind","day");--> statement-breakpoint
CREATE INDEX "ai_usage_user_idx" ON "ai_usage" USING btree ("user_id","created_at");