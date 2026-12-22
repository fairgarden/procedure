ALTER TABLE "procedure_parent_documents" ADD COLUMN "left_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "procedure_parent_documents" ADD COLUMN "tried_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "procedure_votes" ADD COLUMN "agreed_on" date;--> statement-breakpoint
CREATE INDEX "procedure_people_assigned" ON "procedure_people" USING btree ("tenant") WHERE "procedure_people"."roles" <> '[]'::jsonb;