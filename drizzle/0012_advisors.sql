ALTER TABLE "procedure_people" ADD COLUMN "advisor" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "procedure_people" ADD COLUMN "sessions_ended_at" timestamp with time zone;