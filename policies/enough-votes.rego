# METADATA
# title: Whether a vote is enough
# description: >-
#   The standard policy meetings.fairgarden.org/policies/enough-votes, as
#   procedure answers it for any organization, by every rule in its documents on
#   what the vote is about: so nobody else has to know which of them says it.
#   Asked with whose vote it is, how many were there and could have been, how
#   many were for it and against it, and in `matters` everything it is about:
#   `decision`, `again` for going back on one, `bylaws`,
#   `removing-an-officer`, and `ending-a-membership`.
#
#   `allow` and `reasons` are of the count alone. What else the documents ask
#   is in `also`: `unmet`, what is not so, and `unsaid`, what nobody told. A vote
#   can be enough and not count yet. `missing` has what the count itself turns
#   on and nobody told, and every number that cannot be so, as more people there
#   than there are: nothing is enough before that is told. `silent` has the matters of which the
#   documents do not say how many votes they take: the rules of order do.
#   `first-bylaws` is there, and true, where it is on the first bylaws, which
#   no rule of the group's is for: they take more for than against.
#   Procedure holds a vote to the same: see deciding.ts and approval.ts, and
#   the test that holds the two together.
package org.fairgarden.meetings.policies["enough-votes"]

import data.org.fairgarden.meetings.rules
import data.org.fairgarden.meetings.votes
import rego.v1

# METADATA
# title: Whether a vote is enough
# description: >-
#   Whether so many votes are enough for all that the vote is about, as far as
#   the documents say. There is no answer where they say nothing of it.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "meetings.fairgarden.org/policies/enough-votes"
decision := object.union(votes.answer, of_the_first)

default of_the_first := {}

of_the_first := {"first-bylaws": true} if {
	"amending-the-bylaws" in votes.answered
	rules.are_first
}
