ALTER TABLE "procedure_notices" ADD COLUMN "overdue" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "procedure_notices" ADD COLUMN "letters" integer DEFAULT 0 NOT NULL;