package org.fairgarden.meetings.policies["ordering-the-agenda_test"]

import data.org.fairgarden.authorities.meeting_test
import data.org.fairgarden.authorities.nearest_test
import data.org.fairgarden.meetings.policies["ordering-the-agenda"] as ordering
import rego.v1

asking(body, roles) := {"facts": {"body": body, "roles": roles}}

test_whoever_runs_the_meeting_or_keeps_its_minutes_may if {
	every asked in [
		asking("membership", ["President"]),
		asking("membership", ["secretary"]),
		asking("board", ["Chair of the Board"]),
		asking("board", ["Secretary"]),
		asking("committee:tools", ["Tool Committee Head"]),
		asking("committee:tools", ["Tool Committee Secretary"]),
		asking("committee:events", ["Events Coordinator"]),
	] {
		ordering.decision.allow with data.handbook as meeting_test.garden with input as asked
	}
}

test_nobody_else_may if {
	every asked in [
		asking("membership", ["Treasurer"]),
		asking("membership", []),
		asking("board", ["President"]),
		asking("committee:tools", ["Tool Committee"]),
		asking("committee:events", ["Secretary"]),
	] {
		answer := ordering.decision with data.handbook as meeting_test.garden with input as asked
		not answer.allow
		object.keys(answer.reasons) == {"not-theirs"}
	}
}

test_whoever_is_on_a_committee_that_nobody_heads_yet_may if {
	ordering.decision.allow with data.handbook as meeting_test.garden
		with input as asking("committee:seed-swap", ["Seed Swap Task Force"])
	not ordering.decision.allow with data.handbook as meeting_test.garden
		with input as asking("committee:seed-swap", ["President"])
}

test_an_officer_may_where_nobody_runs_the_members_meeting if {
	unnamed := {"maple": {
		"organization": {},
		"positions": {"treasurer": {"title": "Treasurer", "on": ["officers"]}},
	}}
	ordering.decision.allow with data.handbook as unnamed with input as asking("membership", ["Treasurer"])
	not ordering.decision.allow with data.handbook as unnamed with input as asking("membership", ["greeter"])
}

# Whoever the documents leave the agenda to does it as well as those two, at the members' meeting alone.
test_whoever_keeps_the_agenda_may if {
	every keepers in [
		{"decision": {"outcome": "whoever", "authority": "position:treasurer"}},
		{"decision": {"outcome": "whoever", "any_of": ["committee:events", "position:treasurer"]}},
	] {
		ordering.decision.allow with data.handbook as meeting_test.garden
			with data.org.fairgarden.meetings.policies["agenda-keepers"] as keepers
			with input as asking("membership", ["Treasurer"])
		ordering.decision.allow with data.handbook as meeting_test.garden
			with data.org.fairgarden.meetings.policies["agenda-keepers"] as keepers
			with input as asking("membership", ["President"])
		not ordering.decision.allow with data.handbook as meeting_test.garden
			with data.org.fairgarden.meetings.policies["agenda-keepers"] as keepers
			with input as asking("committee:tools", ["Treasurer"])
	}
}

test_it_says_what_it_was_not_told if {
	answer := ordering.decision with data.handbook as meeting_test.garden with input as {"facts": {}}
	not answer.allow
	answer.missing == ["body", "roles"]
}

test_it_has_no_answer_for_what_the_documents_do_not_have if {
	not ordering.decision with data.handbook as meeting_test.garden
		with input as asking("committee:choir", ["President"])
	not ordering.decision with data.handbook as {"maple": {"organization": {}}}
		with input as asking("membership", ["President"])
}

# An organization that this one is a part of has a rule on it as well.
test_each_of_several_may_where_another_organization_has_a_rule if {
	several := {
		"outcome": "whoever",
		"label": "the Events Committee or the treasurer",
		"any_of": ["committee:events", "position:treasurer"],
		"missing": [],
	}
	ordering.decision.allow with data.handbook as meeting_test.garden
		with data.org.fairgarden.meetings.policies["agenda-keepers"] as {"decision": nearest_test.together(several)}
		with input as asking("membership", ["Treasurer"])
}
