-- Undoes 0015_revocations.sql. Whoever had all of their sessions ended still has
-- to sign in again, by the one moment the release before goes by, which is this
-- database's: so where the id service ended them, by its own clock, that is now.
-- One session or sign-in that is over by itself is not any more: a copy of its
-- cookie is good again until it ends. Of somebody who never came in nothing is
-- kept, as before; whoever that release let in since is a member or an advisor,
-- whatever else their row says.
UPDATE "procedure_people" SET "sessions_ended_at" = "ended"."at"
FROM (
  SELECT "tenant", "id", max(CASE "kind" WHEN 'begun' THEN "before" ELSE now() END) AS "at"
  FROM "procedure_revocations" WHERE "kind" IN ('begun', 'told') GROUP BY "tenant", "id"
) AS "ended"
WHERE "procedure_people"."tenant" = "ended"."tenant" AND "procedure_people"."sub" = "ended"."id";
--> statement-breakpoint
DELETE FROM "procedure_people" WHERE "forget_at" IS NOT NULL AND NOT "member" AND NOT "advisor";
--> statement-breakpoint
DROP INDEX "procedure_people_forget";
--> statement-breakpoint
ALTER TABLE "procedure_people" DROP COLUMN "forget_at";
--> statement-breakpoint
ALTER TABLE "procedure_people" DROP COLUMN "told";
--> statement-breakpoint
DROP TABLE "procedure_revocations";
