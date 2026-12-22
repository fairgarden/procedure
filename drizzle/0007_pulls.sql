CREATE TABLE "procedure_pulls" (
	"tenant" text NOT NULL,
	"draft" text NOT NULL,
	"repository" text NOT NULL,
	"branch" text NOT NULL,
	"base" text NOT NULL,
	"digest" text NOT NULL,
	"saved" text,
	"head" text,
	"documents" jsonb,
	"made_of" text,
	"number" integer,
	"url" text,
	"node" text,
	"title" text,
	"draft_there" boolean DEFAULT false NOT NULL,
	"as_of" timestamp with time zone,
	"merged_at" timestamp with time zone,
	"merge_commit" text,
	"closed_at" timestamp with time zone,
	"problem" text,
	"busy_until" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_pulls_tenant_draft_pk" PRIMARY KEY("tenant","draft")
);
--> statement-breakpoint
ALTER TABLE "procedure_drafts" ADD COLUMN "approved_by" text;