package org.fairgarden.authorities.meeting_test

import data.org.fairgarden.authorities.meeting
import rego.v1

# A garden with a board beside its members, a committee that has a head and a
# secretary of its own, one with a head alone, a task force nobody heads yet,
# and a committee of the board's.
garden := {"maple": {
	"organization": {"leads": "both", "board": "Board of Trustees"},
	"committees": {
		"tools": {"name": "Tool Committee", "head": "tool-head", "secretary": "tool-secretary"},
		"events": {"name": "Events Committee", "head": "events-head"},
		"seed-swap": {"name": "Seed Swap Task Force", "taskForce": true},
		"money": {"name": "Finance Committee", "of": "board", "head": "treasurer"},
	},
	"positions": {
		"president": {"title": "President", "on": ["officers", "executive"]},
		"secretary": {"title": "Secretary", "on": ["officers", "executive"]},
		"treasurer": {"title": "Treasurer", "on": ["officers", "executive", "board", "committee:money"]},
		"trustee-chair": {"title": "Chair of the Board", "on": ["board"]},
		"tool-head": {"title": "Tool Committee Head", "on": ["committee:tools"]},
		"tool-secretary": {"title": "Tool Committee Secretary", "on": ["committee:tools"]},
		"events-head": {"title": "Events Coordinator", "on": ["committee:events"]},
	},
}}

test_every_body_there_is if {
	bodies := meeting.bodies with data.handbook as garden
	bodies == {
		["maple", "membership"],
		["maple", "board"],
		["maple", "executive"],
		["maple", "committee:tools"],
		["maple", "committee:events"],
		["maple", "committee:seed-swap"],
		["maple", "committee:money"],
	}
}

test_who_runs_each if {
	chairs := meeting.chairs with data.handbook as garden
	chairs == {"maple": {
		"membership": {"president"},
		"executive": {"president"},
		"board": {"trustee-chair"},
		"committee:tools": {"tool-head"},
		"committee:events": {"events-head"},
		"committee:money": {"treasurer"},
	}}
}

test_a_committee_without_a_secretary_leaves_the_minutes_to_its_head if {
	keeps := meeting.keeps_minutes with data.handbook as garden
	keeps == {"maple": {
		"membership": {"secretary"},
		"executive": {"secretary"},
		"board": {"secretary"},
		"committee:tools": {"tool-secretary"},
		"committee:events": {"events-head"},
		"committee:money": {"treasurer"},
	}}
}

# Someone else runs the members' meetings, as their rule on them says: the executive committee is the president's still.
test_the_rule_on_the_members_meeting_says_first if {
	rule := {"decision": {"terms": {"runs": "The Treasurer", "minutes": "tool committee secretary"}}}
	chairs := meeting.chairs with data.handbook as garden
		with data.org.fairgarden.meetings.policies["when-the-members-meet"] as rule
	chairs.maple.membership == {"treasurer"}
	chairs.maple.executive == {"president"}
	keeps := meeting.keeps_minutes with data.handbook as garden
		with data.org.fairgarden.meetings.policies["when-the-members-meet"] as rule
	keeps.maple.membership == {"tool-secretary"}
}

# "Whoever is asked to" is no position, so the president's office still is.
test_a_rule_that_names_no_position_says_nothing if {
	rule := {"decision": {"terms": {"runs": "whoever is asked to", "minutes": 7}}}
	chairs := meeting.chairs with data.handbook as garden
		with data.org.fairgarden.meetings.policies["when-the-members-meet"] as rule
	chairs.maple.membership == {"president"}
}

test_a_committee_goes_by_the_title_of_its_chair_where_none_is_named_its_head if {
	titled := {"maple": {
		"organization": {},
		"committees": {"tools": {"name": "Tool Committee"}, "plots": {"name": "Plot Committee", "head": "gone"}},
		"positions": {
			"one": {"title": "Chair of the Tool Committee", "on": ["committee:tools"]},
			"two": {"title": "Plot Committee Chair", "on": []},
		},
	}}
	chairs := meeting.chairs with data.handbook as titled
	chairs == {"maple": {"committee:tools": {"one"}}}
}

test_a_board_is_run_by_its_chair_and_the_members_by_the_president if {
	both := {"maple": {"organization": {"leads": "board"}, "positions": {
		"president": {"title": "President", "on": ["officers", "board"]},
		"chair": {"title": "Chair", "on": ["board"]},
	}}}
	chairs := meeting.chairs with data.handbook as both
	chairs == {"maple": {"membership": {"president"}, "board": {"chair"}}}
	alone := {"maple": {"organization": {"board_run": true}, "positions": both.maple.positions}}
	directors := meeting.chairs with data.handbook as alone
	directors == {"maple": {"membership": {"chair"}, "executive": {"president"}}}
}

test_a_president_who_is_no_director_does_not_run_the_board if {
	apart := {"maple": {"organization": {"leads": "board"}, "positions": {
		"president": {"title": "President", "on": ["officers"]},
		"director": {"title": "Director", "on": ["board"]},
	}}}
	chairs := meeting.chairs with data.handbook as apart
	chairs == {"maple": {"membership": {"president"}}}
}

# The land trust a garden is a part of has bodies of its own, which are none of the garden's.
test_a_parents_are_not_ours if {
	inherited := object.union(garden, {
		"trust": {
			"organization": {"leads": "board"},
			"committees": {"land": {"name": "Land Committee"}},
			"positions": {"director": {"title": "President", "on": ["board"]}},
		},
		"maple": {"organization": {"origins": [{"id": "trust", "kind": "parent"}]}},
	})
	bodies := meeting.bodies with data.handbook as inherited
	{namespace | some [namespace, _] in bodies} == {"maple"}
}

test_nothing_is_said_without_a_position_or_a_committee if {
	said := meeting.said with data.handbook as {"maple": {"organization": {}}}
	said == set()
	ours := meeting.said with data.handbook as garden
	ours == {"maple"}
}

# The land trust's own meetings are its own to say, and the garden's the garden's.
test_our_own_rule_counts_where_a_parent_has_one if {
	theirs := {"terms": {"runs": "the treasurer", "week": "last", "day": "friday"}}
	ours := {"terms": {"runs": "the secretary", "week": "first", "day": "tuesday"}}
	rule := {"decision": object.union(theirs, {"by": [
		{"by": "handbook.trust.policies.meeting", "decision": theirs},
		{"by": "handbook.maple.policies.meeting", "decision": ours},
	]})}
	chairs := meeting.chairs with data.handbook as garden
		with data.org.fairgarden.meetings.policies["when-the-members-meet"] as rule
	chairs.maple.membership == {"secretary"}
	documents := object.union(garden, {"maple": {"policies": {"meeting": {"terms": ours.terms}}}})
	meets := meeting.meets with data.handbook as documents
		with data.org.fairgarden.meetings.policies["when-the-members-meet"] as rule
	meets.maple.membership == {"often": "monthly", "week": "first", "day": "tuesday"}
}

# What one rule on the executive committee settles, in a garden that has one and no board.
executives(terms) := {"maple": {
	"organization": {},
	"positions": {"president": {"title": "President", "on": ["officers", "executive"]}},
	"policies": {"the-executives-meetings": {"terms": terms}},
}}

test_an_executive_committee_has_a_day_where_its_rule_names_one if {
	every_two := {"meets": {"every": 2, "unit": "month", "months": ["april", "may", "june", "july", "august"]}}
	fourth_monday := {"week": "fourth", "day": "monday"}
	every terms, expected in {
		object.union(fourth_monday, {"often": "quarterly"}): {object.union(fourth_monday, {"often": "quarterly"})},
		object.union(fourth_monday, every_two): {object.union(fourth_monday, {
			"often": "every-two-months",
			"months": ["april", "june", "august"],
		})},
		object.union(fourth_monday, {"often": "whenever"}): set(),
		every_two: set(),
	} {
		rule := {"decision": {"terms": terms}}
		meets := meeting.meets with data.handbook as executives(terms)
			with data.org.fairgarden.meetings.policies["executive-meetings"] as rule
		{day | some day in meets.maple} == expected
	}
}

test_the_months_an_executive_committee_meets_in if {
	every terms, expected in {
		{"meets": {"every": 2, "unit": "month", "months": ["april", "may", "june", "july"]}}: {["april", "june"]},
		{"meets": {"every": 2, "unit": "month"}}: set(),
		{"meets": {"every": 1, "unit": "month"}}: {meeting.calendar},
		{"week": "fourth", "day": "monday", "often": "quarterly"}: {["january", "april", "july", "october"]},
		{"months": ["may", "june"]}: {["may", "june"]},
		{"often": "monthly"}: {meeting.calendar},
		{"plans": "once a year"}: set(),
	} {
		rule := {"decision": {"terms": terms}}
		known := meeting.months_met with data.handbook as executives(terms)
			with data.org.fairgarden.meetings.policies["executive-meetings"] as rule
		{months | some months in known.maple} == expected
	}
}

# What the bylaws say of whoever acts between meetings: where that is the executive committee.
test_the_bylaws_say_when_nothing_else_does if {
	terms := {"meets": "monthly"}
	rule := {"decision": {"terms": terms}}
	alone := meeting.months_met with data.handbook as executives(terms)
		with data.org.fairgarden.membership.policies.board as rule
	alone == {"maple": {"executive": meeting.calendar}}
	led := object.union(executives(terms), {"maple": {"organization": {"leads": "both"}}})
	beside_a_board := meeting.months_met with data.handbook as led
		with data.org.fairgarden.membership.policies.board as rule
	beside_a_board == {}
}

test_the_months_of_a_committee_are_by_how_often_it_meets if {
	documents := json.patch(garden, [
		{"op": "add", "path": "/maple/committees/tools/meets", "value": {"often": "weekly", "day": "monday"}},
		{"op": "add", "path": "/maple/committees/money/meets", "value": {"often": "yearly", "week": "last", "day": "monday"}},
		{"op": "add", "path": "/maple/committees/events/meets", "value": {
			"often": "every-two-months",
			"week": "last",
			"day": "monday",
			"months": ["march", "may", "july", "september"],
		}},
	])
	known := meeting.months_met with data.handbook as documents
	known == {"maple": {
		"committee:tools": meeting.calendar,
		"committee:money": ["january"],
		"committee:events": ["march", "may", "july", "september"],
	}}
}
