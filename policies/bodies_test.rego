package org.fairgarden.authorities.policies.bodies_test

import data.org.fairgarden.authorities.meeting_test
import data.org.fairgarden.authorities.policies.bodies
import rego.v1

test_every_body_with_who_runs_it_and_who_keeps_its_minutes if {
	answer := bodies.decision with data.handbook as meeting_test.garden
	answer.terms.bodies == [
		{"id": "membership", "name": "Members", "chair": "President", "keeps-minutes": "Secretary"},
		{
			"id": "board",
			"name": "Board of Trustees",
			"chair": "Chair of the Board",
			"keeps-minutes": "Secretary",
		},
		{"id": "executive", "name": "Executive committee", "chair": "President", "keeps-minutes": "Secretary"},
		{
			"id": "committee:events",
			"name": "Events Committee",
			"chair": "Events Coordinator",
			"keeps-minutes": "Events Coordinator",
		},
		{"id": "committee:money", "name": "Finance Committee", "chair": "Treasurer", "keeps-minutes": "Treasurer"},
		{"id": "committee:seed-swap", "name": "Seed Swap Task Force"},
		{
			"id": "committee:tools",
			"name": "Tool Committee",
			"chair": "Tool Committee Head",
			"keeps-minutes": "Tool Committee Secretary",
		},
	]
	answer.missing == []
}

test_how_people_join_a_committee_where_the_documents_say if {
	joined := json.patch(meeting_test.garden, [
		{"op": "add", "path": "/maple/committees/tools/joining", "value": "open"},
		{"op": "add", "path": "/maple/committees/money/joining", "value": "vote"},
	])
	answer := bodies.decision with data.handbook as joined
	said := {body.id: body.joining | some body in answer.terms.bodies}
	said == {"committee:tools": "open", "committee:money": "vote"}
}

# The day of each: a committee's own, and what the rules on the members' meeting and on the board's settle.
test_the_day_each_has_its_regular_meeting_on if {
	first_monday := {"often": "monthly", "week": "first", "day": "monday", "starts": "18:30", "ends": "19:30"}
	every_wednesday := {"often": "weekly", "day": "wednesday"}
	regular := json.patch(meeting_test.garden, [
		{"op": "add", "path": "/maple/committees/tools/meets", "value": first_monday},
		{"op": "add", "path": "/maple/committees/events/meets", "value": every_wednesday},
	])
	first_tuesday := {"often": "monthly", "week": "first", "day": "tuesday", "starts": "18:30", "ends": "19:30"}
	members := settling(object.union(first_tuesday, {"runs": "the president"}))
	last_thursday := {"often": "quarterly", "week": "last", "day": "thursday"}
	answer := bodies.decision with data.handbook as saying(regular, [members, settling(last_thursday)])
		with data.org.fairgarden.meetings.policies["when-the-members-meet"] as members
		with data.org.fairgarden.meetings.policies["when-the-board-meets"] as settling(last_thursday)
	said := {body.id: body.meets | some body in answer.terms.bodies}
	said == {
		"membership": first_tuesday,
		"board": last_thursday,
		"committee:tools": first_monday,
		"committee:events": every_wednesday,
	}
}

test_nothing_is_said_of_a_day_that_the_documents_do_not_name if {
	half := {"often": "monthly", "week": "first"}
	every rule in [{}, settling({"runs": "the president"}), settling(half)] {
		answer := bodies.decision with data.handbook as saying(meeting_test.garden, [rule])
			with data.org.fairgarden.meetings.policies["when-the-members-meet"] as rule
		every body in answer.terms.bodies {
			not body.meets
		}
	}
}

# A rule in a group's own words can name a week and a day alone.
test_a_day_that_does_not_say_how_often_is_every_month if {
	rule := settling({"week": "second", "day": "friday"})
	answer := bodies.decision with data.handbook as saying(meeting_test.garden, [rule])
		with data.org.fairgarden.meetings.policies["when-the-members-meet"] as rule
	answer.terms.bodies[0].meets == {"often": "monthly", "week": "second", "day": "friday"}
}

# A garden that only holds its regular meeting by a rule, whose rule says the day, and in which months.
test_the_regular_meeting_says_when_where_no_other_rule_does if {
	season := ["march", "april", "may", "june", "july", "august", "september", "october"]
	second_monday := {"week": "second", "day": "monday", "starts": "18:30", "ends": "19:30", "months": season}
	rule := settling(object.union(second_monday, {"fallback": "the third Monday"}))
	garden := saying(meeting_test.garden, [rule])
	answer := bodies.decision with data.handbook as garden
		with data.org.fairgarden.meetings.policies["regular-meetings"] as rule
	answer.terms.bodies[0].meets == object.union({"often": "monthly"}, second_monday)

	# The rule on when they meet is gone by first.
	friday := settling({"often": "quarterly", "week": "last", "day": "friday"})
	both := bodies.decision with data.handbook as saying(meeting_test.garden, [rule, friday])
		with data.org.fairgarden.meetings.policies["regular-meetings"] as rule
		with data.org.fairgarden.meetings.policies["when-the-members-meet"] as friday
	both.terms.bodies[0].meets == friday.decision.terms
}

test_a_board_that_votes_alone_meets_when_either_rule_says if {
	alone := {"maple": {"organization": {"board_run": true}, "positions": helper}}
	day := {"often": "monthly", "week": "second", "day": "friday"}
	answer := bodies.decision with data.handbook as saying(alone, [settling(day)])
		with data.org.fairgarden.meetings.policies["when-the-board-meets"] as settling(day)
	answer.terms.bodies[0].meets == day
}

settling(terms) := {"decision": {"statement": "", "terms": terms, "missing": []}}

# The same documents, with a policy for each of those rules.
saying(documents, rules) := object.union(documents, {"maple": {"policies": {$"rule-{at}": rule.decision |
	some at, rule in rules
	rule.decision
}}})

# The land trust's board meets on Fridays. A garden that says nothing of its own board has no day for it.
test_a_parents_day_is_none_of_ours if {
	friday := settling({"often": "monthly", "week": "last", "day": "friday"})
	inherited := object.union(meeting_test.garden, {
		"trust": {"organization": {"leads": "board"}, "policies": {"board-meetings": friday.decision}},
		"maple": {"organization": {"leads": "both", "origins": [{"id": "trust", "kind": "parent"}]}},
	})
	answer := bodies.decision with data.handbook as inherited
		with data.org.fairgarden.meetings.policies["when-the-board-meets"] as friday
	every body in answer.terms.bodies {
		not body.meets
	}
}

test_whoever_votes_goes_by_the_groups_own_word if {
	every called, organization in {
		"Members": {},
		"Delegates": {"member": {"one": "delegate", "many": "delegates"}, "leads": "board"},
		"Board": {"board_run": true, "member": {"one": "trustee", "many": "trustees"}},
	} {
		answer := bodies.decision with data.handbook as {"maple": {"organization": organization, "positions": helper}}
		answer.terms.bodies[0] == {"id": "membership", "name": called}
	}
}

test_whoever_acts_between_meetings_goes_by_the_groups_own_word if {
	every called, organization in {
		"Executive committee": {},
		"Board of directors": {"leads": "board"},
		"Steering Committee": {"executive": "Steering Committee"},
	} {
		answer := bodies.decision with data.handbook as {"maple": {"organization": organization, "positions": helper}}
		answer.terms.bodies[1].name == called
	}
}

test_several_who_share_an_office if {
	shared := {"maple": {"organization": {"leads": "board"}, "positions": {
		"one": {"title": "Co-President", "on": ["officers"]},
		"two": {"title": "President", "on": ["officers"]},
	}}}
	answer := bodies.decision with data.handbook as shared
	answer.terms.bodies[0].chair == "Co-President, President"
}

# Whoever helps, and sits on nothing: enough for there to be somebody.
helper := {"helper": {"title": "Helper", "on": []}}

test_it_has_no_answer_without_an_organization if {
	not bodies.decision with data.handbook as {}
}

test_it_has_no_answer_before_there_is_anybody_to_sit_on_one if {
	not bodies.decision with data.handbook as {"maple": {"organization": {"leads": "board"}}}
}
