-- Undoes 0002_notice.sql. When the members were told of a draft is gone with it,
-- so notice counts from when it was last put in review; and so is the day a
-- draft was to take effect, which is then as soon as it is adopted.
ALTER TABLE "procedure_drafts" DROP COLUMN "announced_commit";
--> statement-breakpoint
ALTER TABLE "procedure_drafts" DROP COLUMN "announced_at";
--> statement-breakpoint
ALTER TABLE "procedure_drafts" DROP COLUMN "prior_commit";
--> statement-breakpoint
ALTER TABLE "procedure_drafts" DROP COLUMN "prior_at";
--> statement-breakpoint
ALTER TABLE "procedure_drafts" DROP COLUMN "scope_by";
--> statement-breakpoint
ALTER TABLE "procedure_drafts" DROP COLUMN "effective_on";
