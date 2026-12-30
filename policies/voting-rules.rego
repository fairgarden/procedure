# METADATA
# title: The rules that a vote is held to
# description: >-
#   What each standard that says what a vote takes makes of the facts, side by
#   side: only those named in `asked`, and only those that the documents answer.
#   A fact that one of them says is known to the others, such as whether there
#   is a quorum. For procedure's own policies, which put them together: see
#   votes.rego. It is asked again for each way that something could be, so
#   nothing here looks at whose vote it is.
package org.fairgarden.meetings.rules

import data.org.fairgarden.authorities.policies.organizations
import data.org.fairgarden.meetings.policies["board-decisions"] as board_decisions
import data.org.fairgarden.meetings.policies["board-quorum"] as board_quorum
import data.org.fairgarden.meetings.policies["changing-a-decision"] as changing
import data.org.fairgarden.meetings.policies.deciding
import data.org.fairgarden.meetings.policies.quorum
import data.org.fairgarden.membership.policies.expulsion
import data.org.fairgarden.membership.policies["officer-removal"] as officer_removal
import data.org.fairgarden.membership.policies["removal-by-members"] as by_members
import data.org.fairgarden.membership.policies["removal-from-office"] as from_office
import data.org.fairgarden.procedure.policies["amending-the-bylaws"] as amending
import rego.v1

# Whether there is a quorum, by the rule that is only of that.
by_its_rule["quorum-present"] := quorum.decision.allow if count(quorum.decision.missing) == 0

# The same for a rule on something else, where how many have to be there is
# said with what a decision takes: nothing could be decided, though everybody
# there were for it.
known["quorum-present"] := there if some there in by_its_rule

known["quorum-present"] := said.allow if {
	not quorum.decision
	there := input.facts["members-present"]

	# regal ignore:with-outside-test-context
	said := deciding.decision with input.facts as object.union(
		input.facts,
		{"votes-for": there, "votes-against": 0, "votes-cast": there},
	)
	count(said.missing) == 0
}

# How many make a quorum, for a rule that asks for as many votes: the fewest
# that are one; and where all of them are too few for it, one more than that.
known["quorum-votes"] := min(quorums) if {
	"quorum-votes" in amending.decision.missing
	count(quorums) > 0
}

known["quorum-votes"] := input.facts["voting-members"] + 1 if {
	"quorum-votes" in amending.decision.missing
	count(quorums) == 0

	# regal ignore:with-outside-test-context
	quorum.decision.allow with input.facts["members-present"] as 1000000000
}

# Where so many are a quorum, more of them are one too. So it is looked for in
# steps, each smaller than the one before, and not among all of a million: the
# most that are too few, and then the fewest that are not.
too_few_by_far contains number if {
	some times in numbers.range(1, 31)
	number := times * 32768
	number <= input.facts["voting-members"]

	# regal ignore:with-outside-test-context
	not quorum.decision.allow with input.facts["members-present"] as number
}

too_few contains number if {
	some times in numbers.range(1, 31)
	number := far + (times * 1024)
	number <= input.facts["voting-members"]

	# regal ignore:with-outside-test-context
	not quorum.decision.allow with input.facts["members-present"] as number
}

just_too_few contains number if {
	some times in numbers.range(1, 31)
	number := near + (times * 32)
	number <= input.facts["voting-members"]

	# regal ignore:with-outside-test-context
	not quorum.decision.allow with input.facts["members-present"] as number
}

far := max({0} | too_few_by_far)

near := max({far} | too_few)

nearest := max({near} | just_too_few)

quorums contains number if {
	some more in numbers.range(1, 32)
	number := nearest + more
	number <= input.facts["voting-members"]

	# regal ignore:with-outside-test-context
	quorum.decision.allow with input.facts["members-present"] as number
}

with_known := object.union(input.facts, known)

decisions["quorum"] := quorum.decision if "quorum" in input.asked

decisions["deciding"] := said if {
	"deciding" in input.asked

	# regal ignore:with-outside-test-context
	said := deciding.decision with input.facts as object.union(input.facts, by_its_rule)
}

decisions["board-quorum"] := board_quorum.decision if "board-quorum" in input.asked

# The executive committee's own, by its name: beside a board, that is no
# quorum of the board's.
decisions["executive-quorum"] := said if {
	"executive-quorum" in input.asked
	some namespace in organizations.own
	said := data.handbook[namespace].policies["a-quorum-of-the-executive"].decision
}

decisions["board-decisions"] := board_decisions.decision if "board-decisions" in input.asked

decisions["changing-a-decision"] := said if {
	"changing-a-decision" in input.asked

	# regal ignore:with-outside-test-context
	said := changing.decision with input.facts as with_known
}

decisions["amending-the-bylaws"] := said if {
	"amending-the-bylaws" in input.asked

	# regal ignore:with-outside-test-context
	said := amending.decision with input.facts as with_known
}

# The first bylaws change none, and no documents say what they take: they are
# adopted as any new group's are, by more for than against. Nothing passes
# without that, so there is nothing more to it. See enough-votes.rego.
decisions["amending-the-bylaws"] := {"allow": true, "reasons": {}, "missing": []} if {
	"amending-the-bylaws" in input.asked
	are_first
}

are_first if {
	not amending.decision
	some namespace in organizations.own
	data.handbook[namespace].bylaws.changes.no_bylaws_yet
}

decisions["officer-removal"] := said if {
	"officer-removal" in input.asked

	# regal ignore:with-outside-test-context
	said := officer_removal.decision with input.facts as with_known
}

decisions["removal-by-members"] := said if {
	"removal-by-members" in input.asked

	# regal ignore:with-outside-test-context
	said := by_members.decision with input.facts as with_known
}

decisions["removal-from-office"] := from_office.decision if "removal-from-office" in input.asked

decisions["expulsion"] := said if {
	"expulsion" in input.asked

	# regal ignore:with-outside-test-context
	said := expulsion.decision with input.facts as with_known
}
