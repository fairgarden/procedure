ALTER TABLE "procedure_decisions" ADD COLUMN "commit" text;--> statement-breakpoint
ALTER TABLE "procedure_decisions" ADD COLUMN "was" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "procedure_decisions" ADD COLUMN "approved" jsonb;