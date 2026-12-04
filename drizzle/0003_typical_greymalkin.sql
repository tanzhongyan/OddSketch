CREATE TABLE "flag_settings" (
	"name" varchar(64) PRIMARY KEY NOT NULL,
	"value" boolean NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "flag_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "partner_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand" text NOT NULL,
	"contact_name" text NOT NULL,
	"email" text NOT NULL,
	"website" text,
	"idea" text NOT NULL,
	"timing" varchar(16) NOT NULL,
	"status" varchar(16) DEFAULT 'new' NOT NULL,
	"admin_note" text,
	"handled_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partner_applications_timing_values" CHECK ("partner_applications"."timing" in ('asap', 'month', 'later')),
	CONSTRAINT "partner_applications_status_values" CHECK ("partner_applications"."status" in ('new', 'contacted', 'approved', 'declined', 'archived'))
);
--> statement-breakpoint
ALTER TABLE "partner_applications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "partner_applications_status_created_idx" ON "partner_applications" USING btree ("status","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "partner_applications_repeat_idx" ON "partner_applications" USING btree (lower("email"),"brand","created_at");