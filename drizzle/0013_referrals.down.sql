-- Undoes 0013_referrals.sql. Which committee a draft was referred to is
-- forgotten: whoever works on it besides is as it was, and each committee
-- approves its own part.
ALTER TABLE "procedure_drafts" DROP COLUMN "referrals";
