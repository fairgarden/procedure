package org.fairgarden.meetings.policies["place-keepers_test"]

import data.org.fairgarden.authorities.meeting_test
import data.org.fairgarden.meetings.policies["place-keepers"] as keepers
import rego.v1

# A garden with a vice president beside its other officers.
garden := object.union(meeting_test.garden, {"maple": {"positions": {"vice-president": {
	"title": "Vice President",
	"on": ["officers", "executive"],
}}}})

its_head := {"outcome": "its-head", "label": "the head of that committee", "missing": []}

left_to(answer) := object.union({"outcome": "whoever", "missing": []}, answer)

the_vice_president := left_to({"authority": "position:vice-president"})

# What a rule says of any meeting, and of a committee's own, which is its head's.
apart(answer) := {"any": left_to(answer), "its-own": its_head}

test_the_vice_president_and_each_committees_own_head if {
	answer := keepers.decision with data.handbook as garden
		with keepers.said as apart({"authority": "position:vice-president"})
	answer.terms == {"positions": ["Vice President"], "committee-heads": true}
	answer.missing == []
}

test_the_same_person_for_a_committee_as_for_any_other if {
	answer := keepers.decision with data.handbook as garden
		with keepers.said as {"any": the_vice_president, "its-own": the_vice_president}
	answer.terms == {"positions": ["Vice President"], "committee-heads": false}
}

test_a_rule_that_always_says_the_same_is_asked_of_both if {
	rule := {"decision": left_to({"any_of": ["position:vice-president", "position:secretary"]})}
	answer := keepers.decision with data.handbook as garden
		with data.org.fairgarden.meetings.policies["place-bookers"] as rule
	answer.terms == {"positions": ["Secretary", "Vice President"], "committee-heads": false}
}

# Those of an organization it is a part of come first, and what it says itself last.
test_its_own_rule_counts_where_another_organization_has_one if {
	theirs := {"by": "handbook.trust.policies.place", "decision": left_to({"authority": "position:president"})}
	ours := {"by": "handbook.maple.policies.place", "decision": left_to({"any_of": ["position:secretary"]})}
	rule := {"decision": {"outcome": "whoever", "authority": null, "by": [theirs, ours]}}
	answer := keepers.decision with data.handbook as garden
		with data.org.fairgarden.meetings.policies["place-bookers"] as rule
	answer.terms == {"positions": ["Secretary"], "committee-heads": false}
}

test_a_committee_is_whoever_heads_it_and_everybody_on_it_where_nobody_does if {
	led := keepers.decision.terms.positions with data.handbook as garden
		with keepers.said as apart({"authority": "committee:events"})
	led == ["Events Coordinator"]
	helped := object.union(garden, {"maple": {"positions": {"swap-helper": {
		"title": "Swap Helper",
		"on": ["committee:seed-swap"],
	}}}})
	unled := keepers.decision.terms.positions with data.handbook as helped
		with keepers.said as apart({"authority": "committee:seed-swap"})
	unled == ["Swap Helper"]
}

test_the_officers_are_each_of_them if {
	each := keepers.decision.terms.positions with data.handbook as garden
		with keepers.said as apart({"authority": "officers"})
	each == ["President", "Secretary", "Treasurer", "Vice President"]
}

test_the_officers_are_the_executive_body_where_nobody_is_called_one if {
	council := {"maple": {"organization": {}, "positions": {
		"facilitator": {"title": "Facilitator", "on": ["executive"]},
		"greeter": {"title": "Greeter", "on": []},
	}}}
	each := keepers.decision.terms.positions with data.handbook as council
		with keepers.said as apart({"authority": "officers"})
	each == ["Facilitator"]
}

# Its words say something else since, which names nobody, or somebody: the id stands for nothing.
test_an_answer_whose_words_changed_is_not_the_head if {
	every since in [{"any_of": []}, {"authority": "position:secretary"}] {
		answer := keepers.decision with data.handbook as garden
			with keepers.said as {"any": the_vice_president, "its-own": object.union(its_head, since)}
		answer.terms["committee-heads"] == false
	}
}

test_it_has_no_answer_where_the_documents_do_not_say_or_name_nobody if {
	not keepers.decision with data.handbook as garden
	nobody := left_to({"label": "the caretaker"})
	not keepers.decision with data.handbook as garden with keepers.said as {"any": nobody, "its-own": nobody}
}
