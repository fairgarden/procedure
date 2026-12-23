-- Undoes 0012_advisors.sql. Whoever advises the group is nobody here to the
-- release before, which lets in only members, and a session that was ended
-- lasts as long as it would have.
ALTER TABLE "procedure_people" DROP COLUMN "sessions_ended_at";
--> statement-breakpoint
ALTER TABLE "procedure_people" DROP COLUMN "advisor";
