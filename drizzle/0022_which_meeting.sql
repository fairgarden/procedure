ALTER TABLE "procedure_votes" ADD COLUMN "meeting" jsonb;--> statement-breakpoint
ALTER TABLE "procedure_votes" ADD COLUMN "came_after" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
-- Which meeting it was, of what a service told before it said so: by the address
-- of its minutes, as that service writes them, or else by its day. When it began
-- nobody knows any more, so it is noon of that day.
CREATE FUNCTION pg_temp.meeting_of(minutes text, held_on text) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object(
    'id', coalesce(substring(minutes from '/([A-Za-z0-9][A-Za-z0-9._:-]{0,99})/minutes$'), 'held-on-' || held_on),
    'startedAt', held_on || 'T12:00:00.000Z'
  )
$$;--> statement-breakpoint
-- The same of the spec of a decision, and of what put it right.
CREATE FUNCTION pg_temp.with_meeting(told jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object('meeting', pg_temp.meeting_of(told ->> 'minutes', told ->> 'heldOn'))
    || told
    || CASE WHEN jsonb_typeof(told -> 'corrected') = 'object'
      THEN jsonb_build_object('corrected', jsonb_build_object('meeting', pg_temp.meeting_of(told #>> '{corrected,minutes}', told #>> '{corrected,heldOn}')) || (told -> 'corrected'))
      ELSE '{}'::jsonb END
$$;--> statement-breakpoint
-- And of a vote, with those of the meetings before it under it.
CREATE FUNCTION pg_temp.vote_with_meeting(vote jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  IF vote IS NULL OR jsonb_typeof(vote) <> 'object' THEN RETURN vote; END IF;
  RETURN jsonb_build_object('after', '[]'::jsonb, 'meeting', CASE WHEN vote ->> 'recordedBy' LIKE 'service:%' THEN pg_temp.meeting_of(vote ->> 'minutes', vote ->> 'heldOn') END)
    || vote
    || jsonb_build_object('was', pg_temp.vote_with_meeting(vote -> 'was'));
END
$$;--> statement-breakpoint
UPDATE "procedure_votes" SET
  "meeting" = CASE WHEN "recorded_by" LIKE 'service:%' THEN pg_temp.meeting_of("minutes", "held_on"::text) END,
  "was" = pg_temp.vote_with_meeting("was");--> statement-breakpoint
UPDATE "procedure_drafts" SET "taken_back" = (
  SELECT jsonb_agg(jsonb_build_object('meeting', pg_temp.meeting_of(one ->> 'minutes', one ->> 'heldOn')) || one ORDER BY place)
  FROM jsonb_array_elements("taken_back") WITH ORDINALITY AS of_them(one, place)
) WHERE "taken_back" <> '[]'::jsonb;--> statement-breakpoint
UPDATE "procedure_decisions" SET
  "spec" = pg_temp.with_meeting("spec"),
  "approved" = CASE WHEN "approved" IS NULL THEN NULL ELSE pg_temp.with_meeting("approved") END,
  "was" = coalesce((
    SELECT jsonb_agg(one || jsonb_build_object('spec', pg_temp.with_meeting(one -> 'spec')) ORDER BY place)
    FROM jsonb_array_elements("was") WITH ORDINALITY AS of_them(one, place)
  ), '[]'::jsonb);--> statement-breakpoint
ALTER TABLE "procedure_votes" DROP COLUMN "told_on";
