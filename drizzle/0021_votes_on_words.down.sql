-- Undoes 0021_votes_on_words.sql. The votes stay as they are. Which words the
-- service said each was on is forgotten, so a later telling of the same vote
-- is taken to be of those that it is written down with.
ALTER TABLE "procedure_votes" DROP COLUMN "version";
