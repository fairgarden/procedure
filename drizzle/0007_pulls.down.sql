-- Undoes 0007_pulls.sql. The branches and pull requests themselves stay in the
-- repository, and nothing here says which draft each is of any more. A draft
-- that was agreed to and waited for the repository is in review again.
UPDATE "procedure_drafts" SET "state" = 'review' WHERE "state" = 'approved';
--> statement-breakpoint
ALTER TABLE "procedure_drafts" DROP COLUMN "approved_by";
--> statement-breakpoint
DROP TABLE "procedure_pulls";
