CREATE TABLE "procedure_emails" (
	"tenant" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"sub" text NOT NULL,
	"about" jsonb NOT NULL,
	"preview" boolean DEFAULT false NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "procedure_emails_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "procedure_notices" (
	"tenant" text NOT NULL,
	"draft" text NOT NULL,
	"commit" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"preview" boolean DEFAULT false NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_at" timestamp with time zone NOT NULL,
	"begun" boolean DEFAULT false NOT NULL,
	"again" boolean DEFAULT false NOT NULL,
	"failed" boolean DEFAULT false NOT NULL,
	"tried_at" timestamp with time zone,
	CONSTRAINT "procedure_notices_tenant_draft_pk" PRIMARY KEY("tenant","draft")
);
--> statement-breakpoint
ALTER TABLE "procedure_drafts" ADD COLUMN "told_by" text;--> statement-breakpoint
ALTER TABLE "procedure_drafts" ADD COLUMN "unreached" integer;--> statement-breakpoint
ALTER TABLE "procedure_drafts" ADD COLUMN "ready_told" text;--> statement-breakpoint
CREATE INDEX "procedure_emails_next" ON "procedure_emails" USING btree ("tenant","next_at");--> statement-breakpoint
CREATE INDEX "procedure_notices_next" ON "procedure_notices" USING btree ("next_at");