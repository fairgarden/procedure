-- Undoes 0024_notices_by_letter.sql. A notice that is on its way still is, and
-- an earlier version of this service asks an officer about it an hour after it
-- was tried first.
ALTER TABLE "procedure_notices" DROP COLUMN "letters";
--> statement-breakpoint
ALTER TABLE "procedure_notices" DROP COLUMN "overdue";
