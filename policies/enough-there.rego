# METADATA
# title: Whether there are enough to decide
# description: >-
#   The standard policy meetings.fairgarden.org/policies/enough-there, as
#   procedure answers it for any organization: whether enough of a body are
#   there for it to decide anything. It is asked as a vote is, as if everybody
#   there were for whatever comes up. So what is in the way then is how many
#   there are, whichever rule says it. See votes.rego.
package org.fairgarden.meetings.policies["enough-there"]

import data.org.fairgarden.meetings.votes
import rego.v1

default told := {}

told := input.facts if is_object(input.facts)

default all_for_it := {}

all_for_it := {"votes-for": told.present} if is_number(told.present)

facts := object.union_n([told, {"matters": ["decision"], "votes-for": 0, "votes-against": 0}, all_for_it])

answer := said if {
	# regal ignore:with-outside-test-context
	said := votes.answer with input.facts as facts
}

# regal ignore:with-outside-test-context
is_said if votes.says_who_is_there with input.facts as facts

# What only the vote turns on, whoever is there: whether so many can decide
# anything does not wait for it.
beside := said if {
	# regal ignore:with-outside-test-context
	said := votes.only_of_the_vote with input.facts as facts
}

missing := [fact | some fact in answer.missing; not fact in beside]

# Nobody at all is no meeting, whatever the documents leave open.
reasons := {"nobody": "Nobody is here, so the meeting cannot decide anything."} if told.present == 0

else := object.remove(answer.reasons, ["not-more-for"])

# What a rule on the quorum asks beside how many there are. What a decision asks
# beside its votes is for whoever asks about one.
also[how] := {key: words |
	some key, words in said
	split(key, "/")[0] in {"quorum", "board-quorum", "executive-quorum"}
} if {
	some how, said in answer.also
}

# Where they say nothing of who has to be there, and what a decision takes could
# not be had though everybody there were for it, that is an answer as well: it
# takes the votes of more of the members than there are here.
speaks if is_said

speaks if count(reasons) > 0

# Nor can it say anything where it was not told enough.
speaks if {
	some fact in missing
	fact in {"body", "present", "entire-body"}
}

# METADATA
# title: Whether there are enough to decide
# description: >-
#   Whether enough of a body are there for it to decide anything, as far as the
#   documents say. There is no answer where they say nothing of it.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "meetings.fairgarden.org/policies/enough-there"
decision := {
	"allow": (count(reasons) + count(missing)) == 0,
	"reasons": reasons,
	"missing": missing,
	"also": also,
} if {
	speaks
}
