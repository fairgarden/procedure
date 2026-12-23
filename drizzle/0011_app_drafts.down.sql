-- Undoes 0011_app_drafts.sql. Whom somebody let write drafts for them is
-- forgotten, and is asked again by the release after. What an app wrote stays,
-- as its author's own.
ALTER TABLE "procedure_drafts" DROP COLUMN "via";
--> statement-breakpoint
DROP TABLE "procedure_app_grants";
