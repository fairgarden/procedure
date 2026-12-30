CREATE TABLE "procedure_decisions" (
	"tenant" text NOT NULL,
	"uid" text NOT NULL,
	"revision" integer NOT NULL,
	"spec" jsonb NOT NULL,
	"draft" text,
	"version" text,
	"carried" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_decisions_tenant_uid_pk" PRIMARY KEY("tenant","uid")
);
--> statement-breakpoint
ALTER TABLE "procedure_votes" ADD COLUMN "present" integer;--> statement-breakpoint
ALTER TABLE "procedure_votes" ADD COLUMN "noticed_on" date;--> statement-breakpoint
CREATE INDEX "procedure_decisions_draft" ON "procedure_decisions" USING btree ("tenant","draft");