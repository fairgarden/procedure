package org.fairgarden.meetings.policies["enough-votes_test"]

import data.org.fairgarden.meetings.policies["enough-there"] as enough_there
import data.org.fairgarden.meetings.policies["enough-votes"] as enough
import rego.v1

# What the documents of an organization's own say of a vote is tried in
# test/what-a-vote-takes.test.ts, with rules that turn on the count. Here each
# rule says the same whatever it is told: so what it says is not of the count.

settled(reasons) := {"decision": {"allow": count(reasons) == 0, "reasons": reasons, "missing": []}}

more_than_half := {"numerator": 1, "denominator": 2, "at-least": false}

third := {"numerator": 1, "denominator": 3, "at-least": true}

positions := {
	"treasurer": {"title": "Treasurer", "on": ["officers"]},
	"director": {"title": "Director", "on": ["board"]},
}

maple := {"maple": {
	"organization": {"leads": "executive"},
	"positions": positions,
	"committees": {"repairs": {"name": "Repairs Committee"}},
	"policies": {
		"acting-between-meetings": {"terms": {"quorum": more_than_half}},
		"what-committees-decide": {"terms": {"quorum": third}},
	},
	"templates": {"answers": {"deciding": {"rule": "majority", "going-back": "same"}}},
}}

with_a_board := object.union(maple, {"maple": {"organization": {"leads": "board"}}})

vote := {
	"body": "membership",
	"matters": ["decision"],
	"present": 9,
	"entire-body": 12,
	"votes-for": 5,
	"votes-against": 4,
	"members-told": true,
}

asking(changed) := object.union(vote, changed)

test_what_it_has_to_be_told if {
	answer := enough.decision with input.facts as {} with data.handbook as maple
	not answer.allow
	answer.missing == ["body", "entire-body", "matters", "present", "votes-against", "votes-for"]
}

test_whose_office_it_is if {
	answer := enough.decision with input.facts as asking({"matters": ["removing-an-officer"]}) with data.handbook as maple
	answer.missing == ["position"]
}

test_enough_voted_for_it_and_it_does_not_count if {
	answer := enough.decision with input.facts as asking({"matters": ["bylaws"]})
		with data.handbook as maple
		with data.org.fairgarden.procedure.policies["amending-the-bylaws"] as settled({"notice": "Too late."})
	answer.allow
	answer.reasons == {}
	answer.also == {"unmet": {"amending-the-bylaws/notice": "Too late."}, "unsaid": {}}
	answer.silent == []
}

test_the_same_sentence_once if {
	answer := enough.decision with input.facts as asking({"matters": ["again"]})
		with data.handbook as maple
		with data.org.fairgarden.meetings.policies.deciding as settled({"said": "Nobody was told."})
		with data.org.fairgarden.meetings.policies["changing-a-decision"] as settled({"told": "Nobody was told."})
	answer.also.unmet == {"deciding/said": "Nobody was told."}
}

test_nothing_passes_with_more_against_it if {
	answer := enough.decision with input.facts as asking({"votes-for": 4, "votes-against": 5})
		with data.handbook as maple
		with data.org.fairgarden.meetings.policies.deciding as settled({})
	not answer.allow
	answer.reasons == {"not-more-for": "There are not more votes for it than against it."}
}

test_the_same_as_any_decision_is_an_answer if {
	answer := enough.decision with input.facts as asking({"matters": ["again"]})
		with data.handbook as maple
		with data.org.fairgarden.meetings.policies.deciding as settled({})
	answer.allow
	answer.silent == []
}

test_what_the_documents_leave_out_is_said if {
	answer := enough.decision with input.facts as asking({"matters": ["again", "ending-a-membership"]})
		with data.handbook as json.remove(maple, ["maple/templates"])
		with data.org.fairgarden.meetings.policies.deciding as settled({})
	answer.silent == ["again", "ending-a-membership"]
}

test_no_answer_where_they_say_nothing if {
	not enough.decision with input.facts as asking({"matters": ["bylaws"]}) with data.handbook as maple
	not enough.decision with input.facts as asking({"body": "gardeners"}) with data.handbook as maple
}

without_bylaws := object.union(maple, {"maple": {"bylaws": {"changes": {"no_bylaws_yet": true}}}})

# No rule of theirs is for the first bylaws: that is said, and what they take is known.
test_the_first_bylaws_take_more_for_than_against if {
	answer := enough.decision with input.facts as asking({"matters": ["bylaws"]}) with data.handbook as without_bylaws
	answer.allow
	answer["first-bylaws"]
	answer.also == {"unmet": {}, "unsaid": {}}
	answer.silent == []
	lost := enough.decision with input.facts as asking({"matters": ["bylaws"], "votes-for": 4, "votes-against": 4})
		with data.handbook as without_bylaws
	not lost.allow
	lost.reasons == {"not-more-for": "There are not more votes for it than against it."}
}

test_a_rule_they_have_is_for_the_first_too if {
	answer := enough.decision with input.facts as asking({"matters": ["bylaws"]})
		with data.handbook as without_bylaws
		with data.org.fairgarden.procedure.policies["amending-the-bylaws"] as settled({"notice": "Too late."})
	answer.also.unmet == {"amending-the-bylaws/notice": "Too late."}
	not answer["first-bylaws"]
}

test_nothing_is_said_of_the_first_bylaws_in_another_vote if {
	answer := enough.decision with input.facts as asking({})
		with data.handbook as without_bylaws
		with data.org.fairgarden.meetings.policies.deciding as settled({})
	not answer["first-bylaws"]
}

# The members' own rules are not a committee's, and the board's are not the members'.
test_a_rule_is_of_one_body if {
	deciding := settled({"said": "Of the members."})
	of_the_board := settled({"said": "Of the board."})
	of_repairs := enough.decision with input.facts as asking({"body": "committee:repairs"})
		with data.handbook as with_a_board
		with data.org.fairgarden.meetings.policies.deciding as deciding
		with data.org.fairgarden.meetings.policies["board-decisions"] as of_the_board
	of_repairs == {
		"allow": true,
		"reasons": {},
		"missing": [],
		"also": {"unmet": {}, "unsaid": {}},
		"silent": ["decision"],
	}
	of_a_board := enough.decision with input.facts as asking({"body": "board"})
		with data.handbook as with_a_board
		with data.org.fairgarden.meetings.policies.deciding as deciding
		with data.org.fairgarden.meetings.policies["board-decisions"] as of_the_board
	of_a_board.also.unmet == {"board-decisions/said": "Of the board."}
}

# How a director is removed is not how an officer is.
test_whose_office_a_rule_is_on if {
	officers := settled({"said": "Of an officer."})
	directors := settled({"said": "Of a director."})
	facts := {"matters": ["removing-an-officer"], "position": "treasurer"}
	treasurer := enough.decision with input.facts as asking(facts)
		with data.handbook as with_a_board
		with data.org.fairgarden.membership.policies["officer-removal"] as officers
		with data.org.fairgarden.membership.policies["removal-by-members"] as directors
	treasurer.also.unmet == {"officer-removal/said": "Of an officer."}
	director := enough.decision with input.facts as asking(object.union(facts, {"position": "director"}))
		with data.handbook as with_a_board
		with data.org.fairgarden.membership.policies["officer-removal"] as officers
		with data.org.fairgarden.membership.policies["removal-by-members"] as directors
	director.also.unmet == {"removal-by-members/said": "Of a director."}
}

of_six(body, present) := {"body": body, "present": present, "entire-body": 6}

test_how_many_of_a_committee_have_to_be_there if {
	enough_there.decision.allow with input.facts as of_six("committee:repairs", 2) with data.handbook as maple
	too_few := "To decide anything, it takes at least one-third of the people on it being there."
	answer := enough_there.decision with input.facts as of_six("committee:repairs", 1) with data.handbook as maple
	answer.reasons == {"what-committees-decide/quorum": too_few}
}

# The one that acts between the members' meetings: the board where there is one, and else the executive committee.
test_how_many_of_those_who_lead_have_to_be_there if {
	enough_there.decision.allow with input.facts as of_six("executive", 4) with data.handbook as maple
	words := "To decide anything, it takes more than 50% of the people on it being there."
	too_few := {"acting-between-meetings/quorum": words}
	enough_there.decision.reasons == too_few with input.facts as of_six("executive", 3) with data.handbook as maple
	enough_there.decision.reasons == too_few with input.facts as of_six("officers", 3) with data.handbook as maple
	enough_there.decision.reasons == too_few with input.facts as of_six("board", 3) with data.handbook as with_a_board
	not enough_there.decision with input.facts as of_six("executive", 3) with data.handbook as with_a_board
}

test_nobody_is_no_meeting if {
	answer := enough_there.decision with input.facts as of_six("executive", 0) with data.handbook as maple
	answer.reasons == {"nobody": "Nobody is here, so the meeting cannot decide anything."}
}

test_who_is_there_has_to_be_told if {
	answer := enough_there.decision with input.facts as {} with data.handbook as maple
	not answer.allow
	answer.missing == ["body", "entire-body", "present"]
}

test_no_answer_where_they_say_nothing_of_who_is_there if {
	not enough_there.decision with input.facts as of_six("membership", 3) with data.handbook as maple
}

# No quorum, as a group decided it.
test_nobody_in_particular_has_to_be_there if {
	said := {"rule": "own", "own-quorum": "none"}
	documents := object.union(maple, {"maple": {"templates": {"answers": {"deciding": said}}}})
	enough_there.decision.allow with input.facts as of_six("membership", 1)
		with data.handbook as documents
		with data.org.fairgarden.meetings.policies.deciding as settled({})
}

their_own := {"decision": {"allow": false, "reasons": {"three": "Three of them have to be there."}, "missing": []}}

with_both := object.union(with_a_board, {"maple": {
	"organization": {"leads": "both"},
	"policies": {"a-quorum-of-the-executive": their_own},
}})

# Beside a board, the executive committee has its own policy by its name, and
# the board has whichever is on a quorum of the board.
test_the_executive_committee_has_its_own_quorum_beside_a_board if {
	of_the_board := settled({"five": "Five directors have to be there."})
	every body in ["executive", "officers"] {
		answer := enough_there.decision with input.facts as of_six(body, 4)
			with data.handbook as with_both
			with data.org.fairgarden.meetings.policies["board-quorum"] as of_the_board
		answer.also.unmet == {"executive-quorum/three": "Three of them have to be there."}
	}
	board := enough_there.decision with input.facts as of_six("board", 4)
		with data.handbook as with_both
		with data.org.fairgarden.meetings.policies["board-quorum"] as of_the_board
	board.also.unmet == {"board-quorum/five": "Five directors have to be there."}
}

test_no_other_policy_is_taken_for_the_executive_committees if {
	documents := json.remove(with_both, ["maple/policies/a-quorum-of-the-executive"])
	of_the_board := settled({"five": "Five directors have to be there."})
	not enough_there.decision with input.facts as of_six("executive", 4)
		with data.handbook as documents
		with data.org.fairgarden.meetings.policies["board-quorum"] as of_the_board
}

# The only policy on a quorum is the executive committee's, so that is what the
# build gives for the board's: the board is not held to it.
test_the_board_is_not_held_to_the_executive_committees if {
	alone := object.union(with_both, {"maple": {"organization": {"executives_quorum_alone": true}}})
	answer := enough_there.decision with input.facts as of_six("board", 4)
		with data.handbook as alone
		with data.org.fairgarden.meetings.policies["board-quorum"] as their_own
	answer.allow
	answer.also == {"unmet": {}, "unsaid": {}}
}

# What cannot be is as good as not told, and never enough.
test_what_cannot_be_is_not_enough if {
	cases := [
		{"changed": {"present": 13}, "missing": ["entire-body", "present"]},
		{"changed": {"present": "nine"}, "missing": ["present"]},
		{"changed": {"matters": "decision"}, "missing": ["matters"]},
		{"changed": {"present": 8}, "missing": ["present", "votes-against", "votes-for"]},
		{"changed": {"votes-against": -1}, "missing": ["votes-against"]},
		{"changed": {"votes-for": 5.5, "votes-against": 3}, "missing": ["votes-for"]},
		{"changed": {"executive-present": 4, "executive-size": 3}, "missing": ["executive-present", "executive-size"]},
		{"changed": {"votes-cast": 7}, "missing": ["votes-against", "votes-cast", "votes-for"]},
		{"changed": {"all-members": 11}, "missing": ["all-members", "entire-body"]},
	]
	every case in cases {
		answer := enough.decision with input.facts as asking(case.changed)
			with data.handbook as maple
			with data.org.fairgarden.meetings.policies.deciding as settled({})
		not answer.allow
		answer.missing == case.missing
	}
}

# Nobody sits on a seat that is empty, and an officer who is there is one of them.
test_nor_can_more_of_a_board_be_there_than_are_in_office if {
	cases := [
		{"changed": {"in-office": 5, "officers-present": 2}, "missing": [], "allow": true},
		{"changed": {"in-office": 3}, "missing": ["in-office", "present"], "allow": false},
		{"changed": {"in-office": 7}, "missing": ["entire-body", "in-office"], "allow": false},
		{"changed": {"officers-present": 5}, "missing": ["officers-present", "present"], "allow": false},
		{"changed": {"present": "four"}, "missing": ["present"], "allow": false},
	]
	every case in cases {
		answer := enough_there.decision with input.facts as object.union(of_six("board", 4), case.changed)
			with data.handbook as with_a_board
			with data.org.fairgarden.meetings.policies["board-quorum"] as settled({})
		answer.missing == case.missing
		answer.allow == case.allow
	}
}

turns_on(facts) := {"decision": {"allow": false, "reasons": {}, "missing": facts}}

# A rule can turn on something that is no number and no yes or no: then the
# count is not known to be enough. But there can be enough there all the same.
test_enough_is_not_said_before_everything_is_told if {
	of_the_kind := turns_on(["kind-of-decision"])
	answer := enough.decision with input.facts as vote
		with data.handbook as maple
		with data.org.fairgarden.meetings.policies.deciding as of_the_kind
	not answer.allow
	answer.missing == ["kind-of-decision"]
	answer.also.unsaid == {}
	enough_there.decision.allow with input.facts as of_six("membership", 3)
		with data.handbook as maple
		with data.org.fairgarden.meetings.policies.quorum as settled({})
		with data.org.fairgarden.meetings.policies.deciding as of_the_kind
}
