-- Undoes 0010_limits_and_consent.sql. The day another organization agreed to a
-- change of the bylaws is forgotten: a draft that waits for that, and is not in
-- force yet, is asked for it again by the release after. A parent that is not
-- followed any more is forgotten to have been left, so what the services were
-- given of it stays with them until something is adopted.
DROP INDEX "procedure_people_assigned";
--> statement-breakpoint
ALTER TABLE "procedure_votes" DROP COLUMN "agreed_on";
--> statement-breakpoint
ALTER TABLE "procedure_parent_documents" DROP COLUMN "tried_at";
--> statement-breakpoint
ALTER TABLE "procedure_parent_documents" DROP COLUMN "left_at";
