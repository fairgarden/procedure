package org.fairgarden.authorities.policies.seats_test

import data.org.fairgarden.authorities.meeting_test
import data.org.fairgarden.authorities.policies.seats
import rego.v1

asking(roles) := {"facts": {"roles": roles}}

test_an_officer_is_on_the_executive_committee if {
	answer := seats.decision.terms with data.handbook as meeting_test.garden
		with input as asking(["President"])
	answer == {
		"bodies": ["executive", "officers"],
		"chairs": ["executive", "membership"],
		"keeps-minutes": [],
	}
}

# The secretary writes down what the board does, and is not on it.
test_the_secretary_keeps_the_minutes_of_the_board_without_being_on_it if {
	answer := seats.decision.terms with data.handbook as meeting_test.garden
		with input as asking(["The Secretary"])
	answer == {
		"bodies": ["executive", "officers"],
		"chairs": [],
		"keeps-minutes": ["board", "executive", "membership"],
	}
}

test_somebody_with_several_seats if {
	answer := seats.decision.terms with data.handbook as meeting_test.garden
		with input as asking(["Treasurer", "Tool Committee Head", "seed swap task force"])
	answer == {
		"bodies": ["board", "committee:money", "committee:seed-swap", "committee:tools", "executive", "officers"],
		"chairs": ["committee:money", "committee:tools"],
		"keeps-minutes": ["committee:money"],
	}
}

test_somebody_who_is_simply_on_a_committee if {
	answer := seats.decision.terms with data.handbook as meeting_test.garden
		with input as asking(["Events Committee"])
	answer == {"bodies": ["committee:events"], "chairs": [], "keeps-minutes": []}
}

test_nobody_heads_the_task_force_yet if {
	answer := seats.decision.terms with data.handbook as meeting_test.garden
		with input as asking(["Seed Swap Task Force"])
	answer == {"bodies": ["committee:seed-swap"], "chairs": [], "keeps-minutes": []}
}

test_a_role_that_is_nothing_here_puts_nobody_on_anything if {
	every roles in [["Choir Committee", "greeter"], []] {
		answer := seats.decision.terms with data.handbook as meeting_test.garden with input as asking(roles)
		answer == {"bodies": [], "chairs": [], "keeps-minutes": []}
	}
}

# Its documents have a committee, and say nothing of who its officers are.
unnamed := {"maple": {"organization": {"leads": "both"}, "committees": {"tools": {"name": "Tool Committee"}}}}

test_an_office_nobody_has_written_down_counts_by_its_name if {
	president := seats.decision.terms with data.handbook as unnamed
		with input as asking(["president", "officers", "board"])
	president == {
		"bodies": ["board", "executive", "officers"],
		"chairs": ["board", "executive", "membership"],
		"keeps-minutes": [],
	}
	alone := seats.decision.terms with data.handbook as unnamed with input as asking(["President"])
	alone.chairs == ["executive", "membership"]
	secretary := seats.decision.terms with data.handbook as unnamed with input as asking(["Secretary"])
	secretary["keeps-minutes"] == ["board", "executive", "membership"]
}

# Where the documents have a president, somebody called the chair is not one.
test_nobody_takes_an_office_the_documents_have_by_another_name if {
	answer := seats.decision.terms with data.handbook as meeting_test.garden
		with input as asking(["Chair"])
	answer == {"bodies": [], "chairs": [], "keeps-minutes": []}
}

test_it_says_what_it_was_not_told if {
	answer := seats.decision with data.handbook as meeting_test.garden with input as {"facts": {}}
	answer.missing == ["roles"]
	answer.terms.bodies == []
}

test_it_has_no_answer_where_the_documents_name_nobody if {
	not seats.decision with data.handbook as {"maple": {"organization": {}}} with input as asking(["President"])
	not seats.decision with data.handbook as {} with input as asking(["President"])
}
