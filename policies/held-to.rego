# METADATA
# title: What a vote is held to
# description: >-
#   Whose vote it is, what it is about, and which of the standards that say
#   what a vote takes are about both: so many rules of the documents, each by
#   the name of what it answers. And what was told of it that cannot be, as more
#   people there than there are. For votes.rego, which asks each of those rules.
package org.fairgarden.meetings.held_to

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.policies.organizations
import rego.v1

default told := {}

told := input.facts if is_object(input.facts)

has_board if {
	some namespace in organizations.own
	documents.bodies[namespace].board
}

# A board, and beside it an executive committee that acts for it between its meetings.
has_both if {
	some namespace in organizations.own
	documents.bodies[namespace].board
	documents.bodies[namespace].executive
}

is_a_body if told.body in {"membership", "officers"}

is_a_body if {
	some namespace in organizations.own
	documents.bodies[namespace][told.body]
}

is_a_body if {
	startswith(told.body, "committee:")
	some namespace in organizations.own
	documents.committees[namespace][trim_prefix(told.body, "committee:")]
}

# The officers meet as the executive committee, which they are.
is_the_executive if told.body in {"executive", "officers"}

# The one that acts between the members' meetings: the board where there is
# one, and else the executive committee.
leads if {
	has_board
	told.body == "board"
}

leads if {
	not has_board
	is_the_executive
}

# There are both, and no policy on a quorum but the executive committee's.
is_the_executives_alone if {
	has_both
	some namespace in organizations.own
	data.handbook[namespace].organization.executives_quorum_alone
}

# What the position sits on, whose holder is removed.
sits_on contains body if {
	some namespace in organizations.own
	some body in documents.positions[namespace][told.position].on
}

# Whom a rule of the checklist's leaves something to, where that is another
# body than the one that votes.
is_anothers(policy) if {
	some namespace in organizations.own
	whose := documents.responsibilities[namespace].policies[policy][policy].authority
	whose in {"membership", "board", "executive"}
	whose != told.body
}

# A quorum of the board is of whichever that is. But where there are both, a
# policy by the executive committee's own name is of that committee, and of
# nobody else, whatever it says of a board.
goes_by.decision contains "board-quorum" if {
	leads
	not is_the_executives_alone
}

goes_by.decision contains "executive-quorum" if {
	has_both
	is_the_executive
}

goes_by.decision contains rule if {
	told.body == "membership"
	some rule in {"quorum", "deciding"}
}

goes_by.decision contains "board-decisions" if told.body == "board"

goes_by.again contains "changing-a-decision" if told.body == "membership"

goes_by.bylaws contains "amending-the-bylaws" if told.body == "membership"

goes_by["removing-an-officer"] contains "officer-removal" if {
	"officers" in sits_on
	not is_anothers("removing-an-officer")
}

goes_by["removing-an-officer"] contains rule if {
	"board" in sits_on
	not "officers" in sits_on
	rule := {"membership": "removal-by-members", "board": "removal-from-office"}[told.body]
}

goes_by["ending-a-membership"] contains "expulsion" if not is_anothers("ending-a-membership")

# What it is about, with that a vote on most of it decides something as any
# other does. Changing the bylaws has a rule for all of that.
matters contains matter if some matter in told.matters

matters contains "decision" if {
	some matter in told.matters
	matter in {"again", "removing-an-officer", "ending-a-membership"}
}

asked contains rule if {
	some matter in matters
	some rule in goes_by[matter]
}

# What it always has to be told, and was not. A number that cannot be is as
# good as none: nobody can say what comes of that.
needed contains fact if {
	some fact in {"body", "present", "entire-body", "votes-for", "votes-against", "matters"}
	not has_said(fact)
}

needed contains "position" if {
	"removing-an-officer" in told.matters
	not has_said("position")
}

needed contains fact if some fact in cannot_be

has_said(fact) if is_number(told[fact])

has_said(fact) if {
	fact in {"body", "position"}
	is_string(told[fact])
}

has_said("matters") if {
	some _ in told.matters
}

how_many := {
	"present", "entire-body", "votes-for", "votes-against", "votes-cast",
	"officers-present", "executive-present", "executive-size", "all-members", "in-office",
}

is_how_many(number) if {
	is_number(number)
	number >= 0
	number == floor(number)
}

# None of the first of each is more than there are of the second.
no_more_than := [
	["present", "entire-body"],
	["executive-present", "executive-size"],
	["votes-cast", "present"],
]

# On a board, where some seats can be empty. Of the members, neither is asked.
nor_on_a_board := [
	["present", "in-office"],
	["in-office", "entire-body"],
	["officers-present", "present"],
]

# Only a number is more than another.
said_in_numbers[fact] := number if {
	some fact in how_many
	number := told[fact]
	is_number(number)
}

votes := said_in_numbers["votes-for"] + said_in_numbers["votes-against"]

cannot_be contains fact if {
	some fact in how_many
	number := told[fact]
	not is_how_many(number)
}

cannot_be contains fact if {
	some pair in no_more_than
	said_in_numbers[pair[0]] > said_in_numbers[pair[1]]
	some fact in pair
}

cannot_be contains fact if {
	told.body != "membership"
	some pair in nor_on_a_board
	said_in_numbers[pair[0]] > said_in_numbers[pair[1]]
	some fact in pair
}

cannot_be contains fact if {
	told.body == "membership"
	said_in_numbers["entire-body"] > said_in_numbers["all-members"]
	some fact in {"entire-body", "all-members"}
}

# Nor are there more votes than people who are there to give one.
cannot_be contains fact if {
	votes > said_in_numbers.present
	some fact in {"votes-for", "votes-against", "present"}
}

cannot_be contains fact if {
	votes > said_in_numbers["votes-cast"]
	some fact in {"votes-for", "votes-against", "votes-cast"}
}
