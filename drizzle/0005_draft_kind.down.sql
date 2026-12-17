-- Undoes 0005_draft_kind.sql. Which draft was started for taking in
-- improvements is forgotten: it is a draft like any other.
ALTER TABLE "procedure_drafts" DROP COLUMN "kind";
