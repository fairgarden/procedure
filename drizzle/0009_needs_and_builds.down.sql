-- Undoes 0009_needs_and_builds.sql. What an officer said may go to the
-- repository beside a draft is forgotten: a draft that still needs it is sent
-- with it, or not, as the release before decides. An older deployment opened
-- after a later one brings its own documents back.
ALTER TABLE "procedure_pulls" DROP COLUMN "also";
--> statement-breakpoint
ALTER TABLE "procedure_pulls" DROP COLUMN "needs";
--> statement-breakpoint
ALTER TABLE "procedure_adoptions" DROP COLUMN "built_at";
