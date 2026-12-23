CREATE TABLE "procedure_app_grants" (
	"tenant" text NOT NULL,
	"sub" text NOT NULL,
	"app" text NOT NULL,
	"standards" jsonb NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_app_grants_tenant_sub_app_pk" PRIMARY KEY("tenant","sub","app")
);
--> statement-breakpoint
ALTER TABLE "procedure_drafts" ADD COLUMN "via" jsonb;