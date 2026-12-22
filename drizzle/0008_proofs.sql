CREATE TABLE "procedure_confirmed_keys" (
	"tenant" text NOT NULL,
	"url" text NOT NULL,
	"thumbprint" text NOT NULL,
	"statement" text NOT NULL,
	"confirmed_by" text NOT NULL,
	"confirmed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_confirmed_keys_tenant_url_thumbprint_pk" PRIMARY KEY("tenant","url","thumbprint")
);
--> statement-breakpoint
CREATE TABLE "procedure_key_links" (
	"tenant" text NOT NULL,
	"kid" text NOT NULL,
	"after" text NOT NULL,
	"link" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_key_links_tenant_kid_pk" PRIMARY KEY("tenant","kid")
);
--> statement-breakpoint
CREATE TABLE "procedure_signed_papers" (
	"tenant" text NOT NULL,
	"policy" text NOT NULL,
	"digest" text NOT NULL,
	"side" text NOT NULL,
	"file" text NOT NULL,
	"kept_by" text NOT NULL,
	"kept_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_signed_papers_tenant_policy_digest_side_pk" PRIMARY KEY("tenant","policy","digest","side")
);
