-- Undoes 0022_which_meeting.sql. Every vote and every decision stays as it is.
-- Which meeting it was is forgotten, so of two meetings on one day nobody can
-- tell any more which was the later one; and a vote that was written down by
-- hand counts beside one that a service told of the same day, as it did.
-- What it worked with goes too: that is there for as long as the connection is,
-- and in the way of the same migration run on it again.
DROP FUNCTION IF EXISTS pg_temp.vote_with_meeting(jsonb);
--> statement-breakpoint
DROP FUNCTION IF EXISTS pg_temp.with_meeting(jsonb);
--> statement-breakpoint
DROP FUNCTION IF EXISTS pg_temp.meeting_of(text, text);
--> statement-breakpoint
ALTER TABLE "procedure_votes" ADD COLUMN "told_on" date;
--> statement-breakpoint
UPDATE "procedure_votes" SET "told_on" = "held_on" WHERE "recorded_by" LIKE 'service:%';
--> statement-breakpoint
ALTER TABLE "procedure_votes" DROP COLUMN "came_after";
--> statement-breakpoint
ALTER TABLE "procedure_votes" DROP COLUMN "meeting";
