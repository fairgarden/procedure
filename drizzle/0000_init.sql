CREATE TABLE "procedure_groups" (
	"tenant" text NOT NULL,
	"id" text NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"purpose" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "procedure_groups_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "procedure_adoptions" (
	"tenant" text NOT NULL,
	"number" integer NOT NULL,
	"commit" text NOT NULL,
	"draft" text NOT NULL,
	"bundle" text,
	"adopted_by" text NOT NULL,
	"adopted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_adoptions_tenant_number_pk" PRIMARY KEY("tenant","number")
);
--> statement-breakpoint
CREATE TABLE "procedure_bundles" (
	"tenant" text NOT NULL,
	"digest" text NOT NULL,
	"revision" text NOT NULL,
	"key" text NOT NULL,
	"size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_bundles_tenant_digest_pk" PRIMARY KEY("tenant","digest")
);
--> statement-breakpoint
CREATE TABLE "procedure_check_runs" (
	"tenant" text NOT NULL,
	"id" text NOT NULL,
	"draft" text NOT NULL,
	"head" text NOT NULL,
	"base" text NOT NULL,
	"passed" boolean NOT NULL,
	"report" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_check_runs_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "procedure_client_keys" (
	"tenant" text NOT NULL,
	"kid" text NOT NULL,
	"sealed" text NOT NULL,
	"sealed_with" text NOT NULL,
	"due" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_client_keys_tenant_kid_pk" PRIMARY KEY("tenant","kid")
);
--> statement-breakpoint
CREATE TABLE "procedure_commits" (
	"tenant" text NOT NULL,
	"id" text NOT NULL,
	"tree" jsonb NOT NULL,
	"parents" jsonb NOT NULL,
	"author" text NOT NULL,
	"contributors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"group_ref" text,
	"message" text NOT NULL,
	"bundle" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "procedure_commits_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "procedure_drafts" (
	"tenant" text NOT NULL,
	"id" text NOT NULL,
	"title" text NOT NULL,
	"summary" text,
	"author" text NOT NULL,
	"groups" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"state" text DEFAULT 'open' NOT NULL,
	"head" text,
	"base" text,
	"working" jsonb,
	"editors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"review_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_drafts_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "procedure_objects" (
	"tenant" text NOT NULL,
	"hash" text NOT NULL,
	"content" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_objects_tenant_hash_pk" PRIMARY KEY("tenant","hash")
);
--> statement-breakpoint
CREATE TABLE "procedure_operations" (
	"token" text PRIMARY KEY NOT NULL,
	"operation" text NOT NULL,
	"performed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "procedure_people" (
	"tenant" text NOT NULL,
	"sub" text NOT NULL,
	"email" text,
	"name" text,
	"member" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_people_tenant_sub_pk" PRIMARY KEY("tenant","sub")
);
--> statement-breakpoint
CREATE TABLE "procedure_reviews" (
	"tenant" text NOT NULL,
	"id" text NOT NULL,
	"draft" text NOT NULL,
	"commit" text NOT NULL,
	"person" text NOT NULL,
	"verdict" text NOT NULL,
	"body" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_reviews_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "procedure_seats" (
	"tenant" text NOT NULL,
	"group_ref" text NOT NULL,
	"sub" text NOT NULL,
	"title" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_seats_tenant_group_ref_sub_pk" PRIMARY KEY("tenant","group_ref","sub")
);
--> statement-breakpoint
CREATE TABLE "procedure_votes" (
	"tenant" text NOT NULL,
	"draft" text NOT NULL,
	"commit" text NOT NULL,
	"held_on" date NOT NULL,
	"in_favor" integer NOT NULL,
	"against" integer NOT NULL,
	"abstained" integer NOT NULL,
	"entitled" integer NOT NULL,
	"minutes" text,
	"recorded_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedure_votes_tenant_draft_commit_pk" PRIMARY KEY("tenant","draft","commit")
);
--> statement-breakpoint
ALTER TABLE "procedure_seats" ADD CONSTRAINT "procedure_seats_person_fk" FOREIGN KEY ("tenant","sub") REFERENCES "public"."procedure_people"("tenant","sub") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "procedure_adoptions_commit" ON "procedure_adoptions" USING btree ("tenant","commit");--> statement-breakpoint
CREATE INDEX "procedure_check_runs_draft" ON "procedure_check_runs" USING btree ("tenant","draft","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "procedure_client_keys_sealed_with" ON "procedure_client_keys" USING btree ("sealed_with");--> statement-breakpoint
CREATE INDEX "procedure_drafts_state" ON "procedure_drafts" USING btree ("tenant","state","updated_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "procedure_people_email" ON "procedure_people" USING btree ("tenant","email");--> statement-breakpoint
CREATE INDEX "procedure_reviews_draft" ON "procedure_reviews" USING btree ("tenant","draft","created_at");--> statement-breakpoint
CREATE INDEX "procedure_seats_sub" ON "procedure_seats" USING btree ("tenant","sub");