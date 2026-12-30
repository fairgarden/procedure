-- Undoes 0016_votes_told.sql. Every vote stays as it is written down. The release
-- before takes whichever telling of one comes last for the true one, and lets
-- nobody write down a later vote where a service told of one.
ALTER TABLE "procedure_votes" DROP COLUMN "told_on";
--> statement-breakpoint
ALTER TABLE "procedure_votes" DROP COLUMN "revision";
