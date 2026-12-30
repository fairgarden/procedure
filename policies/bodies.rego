# METADATA
# title: The bodies that meet
# description: >-
#   The standard policy authorities.fairgarden.org/policies/bodies, as
#   procedure answers it for any organization: every body its documents have
#   that holds meetings. The membership first, then the board and whoever acts
#   between meetings, then each committee and task force by its name. Each is
#   named as other services name it, `committee:tools`, with what it is called,
#   and the titles of whoever runs its meetings and keeps its minutes, where
#   the documents have somebody for that. A committee has how people join it as
#   well, where they say: `open` to whoever may be on one, `head` for asking
#   its head, or `vote` for a vote of the committee. Who may be on one at all is
#   for membership/committee-membership to say. And any of them has the day of
#   its regular meeting, `meets`, where they name one: one without it may meet
#   all the same.
package org.fairgarden.authorities.policies.bodies

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.meeting
import rego.v1

# Each, with what it goes after: its place, and then its name.
listed contains [place(body), lower(called(namespace, body)), described] if {
	some [namespace, body] in meeting.bodies
	described := object.union_n([
		{"id": body, "name": called(namespace, body)},
		titled("chair", titles(meeting.chairs, namespace, body)),
		titled("keeps-minutes", titles(meeting.keeps_minutes, namespace, body)),
		joined(namespace, body),
		{"meets": day | day := meeting.meets[namespace][body]},
	])
}

places := {"membership": 1, "board": 2, "executive": 3}

place(body) := object.get(places, body, 4)

# What it is called, as a heading has it: "Executive committee".
called(namespace, "membership") := with_a_capital(together(namespace))

called(namespace, body) := with_a_capital(documents.bodies[namespace][body])

called(namespace, body) := documents.committees[namespace][trim_prefix(body, "committee:")] if {
	startswith(body, "committee:")
}

# Whoever votes, all of them together: the group's own word, and the board where that alone does.
together(namespace) := "board" if meeting.is_board(namespace, "membership")

together(namespace) := object.get(data.handbook[namespace].organization, ["member", "many"], "members") if {
	not meeting.is_board(namespace, "membership")
}

with_a_capital(words) := concat("", [upper(substring(words, 0, 1)), substring(words, 1, -1)])

# The titles of the positions that do something for a body: one, or more where several share it.
titles(doing, namespace, body) := sort({documents.positions[namespace][id].title |
	some id in doing[namespace][body]
})

titled(_, held) := {} if count(held) == 0

titled(what, held) := {what: concat(", ", held)} if count(held) > 0

joined(namespace, body) := {"joining": meeting.joining[namespace][trim_prefix(body, "committee:")]} if {
	startswith(body, "committee:")
}

else := {}

# METADATA
# title: The bodies that meet
# description: >-
#   Every body the documents have that holds meetings, what it is called, who
#   runs its meetings, who keeps its minutes, when it has its regular meeting,
#   and how people join a committee.
# entrypoint: true
# custom:
#   kind: statement
#   terms:
#     - bodies
#   standard: "authorities.fairgarden.org/policies/bodies"
decision := {
	"statement": "The bodies that meet, by the positions and the committees in the documents.",
	"terms": {"bodies": [described | some [_, _, described] in sort(listed)]},
	"missing": [],
} if {
	count(listed) > 0
}
