ALTER TABLE "procedure_adoptions" ADD COLUMN "built_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "procedure_pulls" ADD COLUMN "needs" jsonb;--> statement-breakpoint
ALTER TABLE "procedure_pulls" ADD COLUMN "also" jsonb;