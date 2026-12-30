# METADATA
# title: The positions there are
# description: >-
#   The standard policy authorities.fairgarden.org/policies/positions, as
#   procedure answers it for any organization: every position its own documents
#   have, whoever holds it, with what it is called and what it sits on. The
#   officers first, then the board, whoever acts between meetings, the
#   committees, and those that sit on nothing. Each says whether somebody is
#   elected to it: as its record has it, and where that says nothing, an
#   officer and a director are. How long a term is, in years, and how many
#   there are of a position, are said only where the documents say.
package org.fairgarden.authorities.policies.positions

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.meeting
import data.org.fairgarden.authorities.policies.organizations
import data.org.fairgarden.membership.policies.board as the_board
import data.org.fairgarden.membership.policies.officers as the_officers
import rego.v1

# Each, with what it goes after: its place, and then its title.
listed contains [place(position.on), lower(position.title), described] if {
	some namespace in organizations.own
	some id, position in documents.positions[namespace]
	described := object.union_n([
		{"id": id, "title": position.title, "elected": [namespace, id] in elected, "on": sort(position.on)},
		known("term", object.get(years, [namespace, id], null)),
		known("seats", object.get(seats, [namespace, id], null)),
	])
}

places := {"officers": 1, "board": 2, "executive": 3}

place(on) := min({object.get(places, body, 4) | some body in on} | {5})

known(_, value) := {} if not is_number(value)

known(what, value) := {what: value} if is_number(value)

elected contains [namespace, id] if {
	some namespace, id
	meeting.chosen[namespace][id] == "elected"
}

# Where the documents say nothing of how, officers and directors are elected, as Robert's Rules have it.
elected contains [namespace, id] if {
	some namespace in organizations.own
	some id, position in documents.positions[namespace]
	not meeting.chosen[namespace][id]
	some body in position.on
	body in {"officers", "board"}
}

# What the organization's own documents settle of its officers and its board,
# and not those of one it follows, which are about officers of its own.
settled.officers contains namespace if {
	some namespace in organizations.own
	some said in documents.terms[namespace]
	said == the_officers.decision.terms
}

settled.board contains namespace if {
	some namespace in organizations.own
	some said in documents.terms[namespace]
	said == the_board.decision.terms
}

# Of a director, that is in the policy on the board, or in the one that is on the directors alone.
of_directors[namespace] := object.union(usual, the_board.decision.terms) if {
	some namespace in settled.board
	usual := object.get(documents.terms[namespace], "the-directors", {})
}

of_directors[namespace] := documents.terms[namespace]["the-directors"] if {
	some namespace in organizations.own
	not namespace in settled.board
}

# How long a term is: an officer's, and for whoever is on the board and is none, a director's.
years[namespace][id] := object.get(the_officers.decision.terms, "term", null) if {
	some namespace in settled.officers
	some id, position in documents.positions[namespace]
	"officers" in position.on
}

years[namespace][id] := object.get(of_directors[namespace], "term", null) if {
	some namespace, ids in directors
	some id in ids
	not "officers" in documents.positions[namespace][id].on
}

# How many directors there are, where that is one position, held by all of them.
seats[namespace][id] := object.get(of_directors[namespace], "directors", null) if {
	some namespace, ids in directors
	count(ids) == 1
	some id in ids
}

directors[namespace] contains id if {
	some namespace in organizations.own
	some id, position in documents.positions[namespace]
	"board" in position.on
}

# METADATA
# title: The positions there are
# description: >-
#   Every position the documents have, what it is called and what it sits on,
#   whether somebody is elected to it, and for how long.
# entrypoint: true
# custom:
#   kind: statement
#   terms:
#     - positions
#   standard: "authorities.fairgarden.org/policies/positions"
decision := {
	"statement": "The positions there are, as the documents have them.",
	"terms": {"positions": [described | some [_, _, described] in sort(listed)]},
	"missing": [],
} if {
	count(listed) > 0
}
