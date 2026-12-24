CREATE TABLE "procedure_comments" (
	"tenant" text NOT NULL,
	"id" text NOT NULL,
	"draft" text NOT NULL,
	"commit" text,
	"person" text NOT NULL,
	"body" text NOT NULL,
	"reply_to" text,
	"path" text,
	"first" integer,
	"last" integer,
	"lines" jsonb,
	"settled_at" timestamp with time zone,
	"settled_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_comments_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE INDEX "procedure_comments_draft" ON "procedure_comments" USING btree ("tenant","draft","created_at");