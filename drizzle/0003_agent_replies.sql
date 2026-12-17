CREATE TABLE "procedure_agent_replies" (
	"tenant" text NOT NULL,
	"draft" text NOT NULL,
	"person" text NOT NULL,
	"reply" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_agent_replies_tenant_draft_person_pk" PRIMARY KEY("tenant","draft","person")
);
