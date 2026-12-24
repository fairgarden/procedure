-- Undoes 0014_comments.sql. What was said about particular lines of a draft,
-- and what was answered, is gone with it. Reviews are in a table of their own,
-- and stay: no draft is any further on, or any less, for this.
DROP TABLE "procedure_comments";
