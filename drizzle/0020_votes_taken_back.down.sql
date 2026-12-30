-- Undoes 0020_votes_taken_back.sql. The votes stay as they are, each without
-- the one that it took the place of. Which votes were none after all is
-- forgotten, so one of them that is still on its way would be written down.
ALTER TABLE "procedure_votes" DROP COLUMN "was";
--> statement-breakpoint
ALTER TABLE "procedure_drafts" DROP COLUMN "taken_back";
