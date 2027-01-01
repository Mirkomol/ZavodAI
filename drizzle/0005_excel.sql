CREATE TYPE "public"."excel_kind" AS ENUM('items', 'stock', 'bom', 'requisition', 'newRequisition');--> statement-breakpoint
CREATE TYPE "public"."excel_import_status" AS ENUM('mapping', 'review', 'applied');--> statement-breakpoint
CREATE TABLE "excel_exports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "excel_kind" NOT NULL,
	"entity_id" uuid,
	"headers" jsonb NOT NULL,
	"rows" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "excel_imports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" "excel_import_status" NOT NULL,
	"file_name" text NOT NULL,
	"sheets" jsonb NOT NULL,
	"kind" "excel_kind",
	"entity_id" uuid,
	"export_id" uuid,
	"mapping" jsonb,
	"result_href" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "excel_mappings" (
	"kind" "excel_kind" NOT NULL,
	"signature" text NOT NULL,
	"columns" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "excel_mappings_kind_signature_pk" PRIMARY KEY("kind","signature")
);
--> statement-breakpoint
ALTER TABLE "excel_exports" ADD CONSTRAINT "excel_exports_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "excel_imports" ADD CONSTRAINT "excel_imports_export_id_excel_exports_id_fk" FOREIGN KEY ("export_id") REFERENCES "public"."excel_exports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "excel_imports" ADD CONSTRAINT "excel_imports_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "excel_imports_author_idx" ON "excel_imports" USING btree ("created_by","created_at");