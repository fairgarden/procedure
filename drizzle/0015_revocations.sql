CREATE TABLE "procedure_revocations" (
	"tenant" text NOT NULL,
	"kind" text NOT NULL,
	"id" text NOT NULL,
	"before" timestamp with time zone,
	"until" timestamp with time zone NOT NULL,
	CONSTRAINT "procedure_revocations_tenant_kind_id_pk" PRIMARY KEY("tenant","kind","id")
);
--> statement-breakpoint
ALTER TABLE "procedure_people" ADD COLUMN "told" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "procedure_people" ADD COLUMN "forget_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "procedure_revocations_until" ON "procedure_revocations" USING btree ("tenant","until");--> statement-breakpoint
CREATE INDEX "procedure_people_forget" ON "procedure_people" USING btree ("tenant","forget_at") WHERE "procedure_people"."forget_at" is not null;--> statement-breakpoint
-- Whoever the members service ended the sessions of, for as long as one can
-- last. "sessions_ended_at" itself stays for now: the release that runs while
-- this one is put in its place reads it with every page. The next may drop it.
INSERT INTO "procedure_revocations" ("tenant", "kind", "id", "before", "until")
SELECT "tenant", 'begun', "sub", "sessions_ended_at", "sessions_ended_at" + interval '13 hours'
FROM "procedure_people" WHERE "sessions_ended_at" > now() - interval '13 hours';
