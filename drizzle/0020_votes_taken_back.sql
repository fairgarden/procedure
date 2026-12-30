ALTER TABLE "procedure_drafts" ADD COLUMN "taken_back" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "procedure_votes" ADD COLUMN "was" jsonb;