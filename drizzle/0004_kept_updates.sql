CREATE TABLE "procedure_kept_updates" (
	"tenant" text NOT NULL,
	"key" text NOT NULL,
	"kept_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_kept_updates_tenant_key_pk" PRIMARY KEY("tenant","key")
);
