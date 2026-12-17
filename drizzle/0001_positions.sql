DROP TABLE "procedure_seats" CASCADE;--> statement-breakpoint
ALTER TABLE "procedure_people" ADD COLUMN "roles" jsonb DEFAULT '[]'::jsonb NOT NULL;