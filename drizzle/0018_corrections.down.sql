-- Undoes 0018_corrections.sql. What is in force stays as the minutes put it
-- right; what it was before that is in the documents’ own history. Which
-- minutes were approved, and what they put right, is in the minutes, and gone
-- from here.
ALTER TABLE "procedure_decisions" DROP COLUMN "approved";
--> statement-breakpoint
ALTER TABLE "procedure_decisions" DROP COLUMN "was";
--> statement-breakpoint
ALTER TABLE "procedure_decisions" DROP COLUMN "commit";
