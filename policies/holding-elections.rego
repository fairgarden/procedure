# METADATA
# title: How an election is held
# description: >-
#   The standard policy meetings.fairgarden.org/policies/holding-elections, as
#   procedure answers it for any organization, asked with a position: whether a
#   nomination is seconded, what happens where nobody wins, whether one
#   candidate alone is elected without a vote, how everybody votes, when
#   whoever is elected starts, how long before it everybody has the list of
#   candidates, and how long a term is. It is put together from what the
#   documents say of how the officers are elected and of how long an officer or
#   a director serves. What they do not say is left out, for whoever asks to go
#   by the rules of order. It has no answer for a position they do not have.
package org.fairgarden.meetings.policies["holding-elections"]

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.nearest
import data.org.fairgarden.authorities.policies.organizations
import data.org.fairgarden.meetings.policies["officer-elections"] as elections
import data.org.fairgarden.membership.policies.officers as the_officers
import rego.v1

told_position if is_string(input.facts.position)

# What the position sits on, in the organization's own documents.
sits[namespace] := documents.positions[namespace][input.facts.position].on if some namespace in organizations.own

an_officer if {
	some on in sits
	"officers" in on
}

# Whoever is elected as the officers are: each of them, and a director who is
# none, where the policy on the directors says so.
as_officers if an_officer

as_officers if {
	not an_officer
	some namespace, on in sits
	"board" in on
	contains(
		data.handbook[namespace].policies["the-directors"].decision.statement,
		"The members elect directors the way they elect officers.",
	)
}

# How the officers are elected, by what each question about it was answered.
how := nearest.own(elections.decision).terms if as_officers

# How long an officer serves, how often in a row, and from when.
settled[term] := value if {
	an_officer
	some term, value in nearest.own(the_officers.decision).terms
	term in {"begins", "term", "in-a-row", "two-offices"}
}

# How long a director serves who is no officer, as the policy on the directors says.
settled[term] := value if {
	not an_officer
	some namespace, on in sits
	"board" in on
	some term, value in documents.terms[namespace]["the-directors"]
	term in {"term", "in-a-row"}
}

settled["seconded"] := {"anyone": false, "seconded": true}[how.nominated]

# Where the most votes win, only those who are tied are voted on again.
settled["runoff"] := {"majority": "everyone", "runoff": "two-most", "most": "tied"}[how.win]

settled["declared"] := {"declared": true, "vote": false}[how.unopposed]

settled["method"] := {"secret": "ballot", "hands": "hands"}[how.ballot]

# How long everybody has the list of candidates, as the procedure on electing officers says it.
settled["candidates-days"] := days if {
	as_officers
	some namespace in organizations.own
	days := data.handbook[namespace].procedures["electing-officers"].candidates_days
}

# METADATA
# title: How an election is held
# description: >-
#   How somebody is elected to a position, as far as the documents say: what
#   they leave open is left out.
# entrypoint: true
# custom:
#   kind: statement
#   terms:
#     - seconded
#     - runoff
#     - declared
#     - method
#     - begins
#     - candidates-days
#     - term
#     - in-a-row
#     - two-offices
#   standard: "meetings.fairgarden.org/policies/holding-elections"
decision := {
	"statement": "How somebody is elected to it, as far as the documents say.",
	"terms": settled,
	"missing": [],
} if {
	count(sits) > 0
}

decision := {
	"statement": "",
	"terms": {},
	"missing": ["position"],
} if {
	count(documents.positions) > 0
	not told_position
}
