# METADATA
# title: Who books the places to meet
# description: >-
#   The standard policy meetings.fairgarden.org/policies/place-keepers, as
#   procedure answers it for any organization: from whom its documents leave
#   the place of a meeting to, and from who heads each of its committees. It
#   settles two things: the titles of the positions whose task it is, and
#   whether a committee's own head sees to it for that committee. A committee
#   or a body that it is left to is whoever runs its meetings, or everybody on
#   it where nobody does. Where the documents do not say, or name nobody there
#   is, it has no answer.
package org.fairgarden.meetings.policies["place-keepers"]

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.meeting
import data.org.fairgarden.authorities.nearest
import data.org.fairgarden.authorities.policies.organizations
import data.org.fairgarden.authorities.policies.roles
import data.org.fairgarden.meetings.policies["place-bookers"] as bookers
import rego.v1

# What the documents say, of any meeting, and of one that is a committee's own.
said.any := nearest.own(answer) if {
	# regal ignore:with-outside-test-context
	answer := bookers.decision with input.facts["committee-meeting"] as false
}

said["its-own"] := nearest.own(answer) if {
	# regal ignore:with-outside-test-context
	answer := bookers.decision with input.facts["committee-meeting"] as true
}

# Whoever it names, for each.
named[which] contains role if {
	some which, answer in said
	some role in nearest.named(answer)
}

# A committee's own head, by the id of that answer, for as long as its words
# say so: `any_of` is there, and empty, where they are not those any more.
default committee_heads := false

committee_heads if {
	said["its-own"].outcome == "its-head"
	not said["its-own"].any_of
	not named["its-own"]
}

# What each comes to: the position it is, by its title.
titles[role] contains position.title if {
	some role in named.any
	some namespace in organizations.own
	position := documents.positions[namespace][trim_prefix(role, "position:")]
}

# Of a committee or a body, whoever runs its meetings.
titles[body] contains documents.positions[namespace][id].title if {
	some body in named.any
	some namespace in organizations.own
	some id in meeting.chairs[namespace][body]
}

# Or everybody on it, where nobody does, as of the officers.
titles[body] contains position.title if {
	some body in named.any
	some namespace in organizations.own
	not meeting.chairs[namespace][body]
	some position in documents.positions[namespace]
	is_on(namespace, position, body)
}

is_on(_, position, body) if meeting.sits_on(position, body)

# Documents that put nobody among the officers have an executive body that is all of them.
is_on(namespace, position, "officers") if {
	"executive" in position.on
	not roles.has_officers(namespace)
}

# METADATA
# title: Who books the places to meet
# description: >-
#   The positions whose task it is to book the place for a meeting, by their
#   titles, and whether a committee's own head does it for that committee.
# entrypoint: true
# custom:
#   kind: statement
#   terms:
#     - positions
#     - committee-heads
#   standard: "meetings.fairgarden.org/policies/place-keepers"
decision := {
	"statement": "Who books the place for a meeting, by the positions and the committees in the documents.",
	"terms": {"positions": sort({title | some those in titles; some title in those}), "committee-heads": committee_heads},
	"missing": [],
} if {
	settles
}

settles if {
	some those in titles
	count(those) > 0
}

settles if committee_heads
