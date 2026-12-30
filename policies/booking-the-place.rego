# METADATA
# title: Who may book the place for a meeting
# description: >-
#   The standard policy meetings.fairgarden.org/policies/booking-the-place, as
#   procedure answers it for any organization: from whom its documents leave
#   the place of a meeting to. Asked with the body that meets and the roles
#   somebody has, it answers whether they may book a place for it, and write
#   down that it is booked. Whoever the documents name may, for any meeting;
#   where they leave a committee's own to its head, that head may; and so may
#   any officer. It has no answer where the documents do not say, nor for a
#   body they do not have.
package org.fairgarden.meetings.policies["booking-the-place"]

import data.org.fairgarden.authorities.meeting
import data.org.fairgarden.authorities.policies.roles
import data.org.fairgarden.authorities.policies.seats
import data.org.fairgarden.meetings.policies["place-keepers"] as keepers
import rego.v1

told_body if is_string(input.facts.body)

missing contains "roles" if not roles.told_roles

missing contains "body" if not told_body

# The documents say whose it is, and it is a body of the organization's.
answers if {
	count(keepers.said) > 0
	some [_, body] in meeting.bodies
	body == input.facts.body
}

answers if {
	count(keepers.said) > 0
	not told_body
}

# Whoever may: an officer, and whoever the documents leave it to.
may contains "officers"

may contains role if some role in keepers.named.any

may contains role if {
	startswith(input.facts.body, "committee:")
	some role in keepers.named["its-own"]
}

theirs if count(may & roles.are) > 0

theirs if {
	keepers.committee_heads
	startswith(input.facts.body, "committee:")
	input.facts.body in seats.chairs
}

reasons["not-theirs"] := "An officer does this, or whoever the documents leave it to." if {
	count(missing) == 0
	not theirs
}

default allow := false

allow if {
	count(missing) == 0
	count(reasons) == 0
}

# METADATA
# title: Who may book the place for a meeting
# description: >-
#   Whether somebody may book the place for a body's meeting: whoever the
#   documents leave it to may, and any officer.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "meetings.fairgarden.org/policies/booking-the-place"
decision := {"allow": allow, "reasons": reasons, "missing": sort(missing)} if answers
