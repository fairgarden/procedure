# METADATA
# title: Who may put an agenda in order
# description: >-
#   The standard policy meetings.fairgarden.org/policies/ordering-the-agenda,
#   as procedure answers it for any organization: from who runs the meetings of
#   a body and who keeps its minutes, as its documents have it, and from whom
#   they leave the agenda of the members' meeting to. Asked with the body that
#   meets and the roles somebody has, it answers whether they may put its
#   agenda in order. Where the documents have nobody who runs it and nobody who
#   keeps its minutes, whoever is on it may, and for the membership its
#   officers. It has no answer for a body the documents do not have.
package org.fairgarden.meetings.policies["ordering-the-agenda"]

import data.org.fairgarden.authorities.meeting
import data.org.fairgarden.authorities.nearest
import data.org.fairgarden.authorities.policies.roles
import data.org.fairgarden.authorities.policies.seats
import data.org.fairgarden.meetings.policies["agenda-keepers"] as keepers
import rego.v1

told_body if is_string(input.facts.body)

missing contains "roles" if not roles.told_roles

missing contains "body" if not told_body

# It is a body of the organization's, and its documents name somebody to go by.
answers if {
	count(meeting.said) > 0
	some [_, body] in meeting.bodies
	body == input.facts.body
}

answers if {
	count(meeting.said) > 0
	not told_body
}

theirs if input.facts.body in seats.chairs

theirs if input.facts.body in seats.keeps_minutes

# Whoever the documents leave the agenda of the members' meeting to: one role, or any of several.
theirs if {
	input.facts.body == "membership"
	some role in nearest.named(nearest.own(keepers.decision))
	role in roles.are
}

# A committee that nobody heads yet still meets, and somebody has to.
theirs if {
	nobody_does
	input.facts.body in seats.bodies
}

theirs if {
	nobody_does
	input.facts.body == "membership"
	"officers" in roles.are
}

nobody_does if {
	count({namespace | some namespace, run in meeting.chairs; run[input.facts.body]}) == 0
	count({namespace | some namespace, kept in meeting.keeps_minutes; kept[input.facts.body]}) == 0
}

reasons["not-theirs"] := "Whoever runs the meeting does this, or whoever keeps its minutes." if {
	count(missing) == 0
	not theirs
}

default allow := false

allow if {
	count(missing) == 0
	count(reasons) == 0
}

# METADATA
# title: Who may put an agenda in order
# description: >-
#   Whether somebody may put the agenda of a body's meeting in order: whoever
#   runs its meetings, or keeps its minutes.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "meetings.fairgarden.org/policies/ordering-the-agenda"
decision := {"allow": allow, "reasons": reasons, "missing": sort(missing)} if answers
