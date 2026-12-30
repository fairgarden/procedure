-- Undoes 0017_decisions.sql. What meetings decided stays in the documents, in
-- the words it was adopted in; who moved it and how it was voted on is in the
-- minutes, and gone from here. A vote that nobody counted has no count for the
-- release before to go by, which would read it as one that nobody was for: it
-- goes, and an officer writes it down again with a count.
DELETE FROM "procedure_votes" WHERE "present" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "procedure_votes" DROP COLUMN "noticed_on";
--> statement-breakpoint
ALTER TABLE "procedure_votes" DROP COLUMN "present";
--> statement-breakpoint
DROP TABLE "procedure_decisions";
