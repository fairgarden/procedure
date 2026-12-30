# METADATA
# title: What somebody sits on
# description: >-
#   The standard policy authorities.fairgarden.org/policies/seats, as procedure
#   answers it for any organization: from what its documents say of who holds
#   which position, and of what each sits on. Asked with the roles somebody
#   has, as the service that assigns them names them, it answers with the
#   bodies they are on, those whose meetings they run, and those whose minutes
#   they keep, by the names other services have for each: `board`,
#   `committee:tools`. That everybody who belongs is of the membership is not
#   said here, since no role says who does. It has no answer where the
#   documents name no position and no committee.
package org.fairgarden.authorities.policies.seats

import data.org.fairgarden.authorities.meeting
import data.org.fairgarden.authorities.policies.roles
import rego.v1

# What they are on, of the bodies there are.
bodies contains body if {
	some [_, body] in meeting.bodies
	body in roles.are
}

bodies contains "officers" if "officers" in roles.are

# An officer is on the executive committee.
bodies contains "executive" if {
	"officers" in roles.are
	some [_, "executive"] in meeting.bodies
}

chairs contains body if {
	some [namespace, id] in roles.held
	some body, ids in meeting.chairs[namespace]
	id in ids
}

# An office the documents do not have, which somebody holds all the same: they
# were elected to it, and nobody has written that down yet.
chairs contains body if {
	some [namespace, body] in meeting.of_everybody
	is_of_theirs(body)
	not meeting.chairs[namespace][body]
	some titles in meeting.presiding(namespace, body)
	some role in roles.roles
	role in titles
}

keeps_minutes contains body if {
	some [namespace, id] in roles.held
	some body, ids in meeting.keeps_minutes[namespace]
	id in ids
}

keeps_minutes contains body if {
	"secretary" in roles.roles
	some [namespace, body] in meeting.of_everybody
	not meeting.keeps_minutes[namespace][body]
}

# A president runs the members' meetings and those of whoever acts between them; a board's only where they are on it.
is_of_theirs(body) if body in {"membership", "executive"}

is_of_theirs("board") if "board" in roles.are

missing contains "roles" if not roles.told_roles

# METADATA
# title: What somebody sits on
# description: >-
#   The bodies somebody is on by the roles they have, those whose meetings they
#   run, and those whose minutes they keep.
# entrypoint: true
# custom:
#   kind: statement
#   terms:
#     - bodies
#     - chairs
#     - keeps-minutes
#   standard: "authorities.fairgarden.org/policies/seats"
decision := {
	"statement": "What somebody sits on, by the positions and the committees in the documents.",
	"terms": {"bodies": sort(bodies), "chairs": sort(chairs), "keeps-minutes": sort(keeps_minutes)},
	"missing": sort(missing),
} if {
	count(meeting.said) > 0
}
