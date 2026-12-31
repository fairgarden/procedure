-- Undoes 0023_emails.sql. What anybody was still to be sent an email about they
-- are not: each of those is on a page all the same. A draft that every member was
-- still to be told of counts its notice from when it was put in review, as the
-- release before has it for all of them; so where nobody was told, tell them.
DROP TABLE "procedure_notices";
--> statement-breakpoint
DROP TABLE "procedure_emails";
--> statement-breakpoint
ALTER TABLE "procedure_drafts" DROP COLUMN "ready_told";
--> statement-breakpoint
ALTER TABLE "procedure_drafts" DROP COLUMN "unreached";
--> statement-breakpoint
ALTER TABLE "procedure_drafts" DROP COLUMN "told_by";
