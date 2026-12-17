ALTER TABLE "procedure_drafts" ADD COLUMN "announced_commit" text;--> statement-breakpoint
ALTER TABLE "procedure_drafts" ADD COLUMN "announced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "procedure_drafts" ADD COLUMN "prior_commit" text;--> statement-breakpoint
ALTER TABLE "procedure_drafts" ADD COLUMN "prior_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "procedure_drafts" ADD COLUMN "scope_by" text;--> statement-breakpoint
ALTER TABLE "procedure_drafts" ADD COLUMN "effective_on" date;