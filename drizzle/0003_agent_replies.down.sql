-- Undoes 0003_agent_replies.sql. What an agent gave back and nobody has put in
-- a draft yet is gone with it; what was put in is in the draft.
DROP TABLE "procedure_agent_replies";
