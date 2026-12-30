-- Undoes 0019_votes_by_consent.sql. A vote that nobody objected to stays, with
-- how many were there, as one that the chair announced and nobody counted.
-- That nobody objected is in the minutes, and gone from here.
ALTER TABLE "procedure_votes" DROP COLUMN "consent";
