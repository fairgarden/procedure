package org.fairgarden.meetings.policies["holding-elections_test"]

import data.org.fairgarden.authorities.nearest_test
import data.org.fairgarden.meetings.policies["holding-elections"] as holding
import rego.v1

elect_directors := "The members elect directors the way they elect officers. A director serves 3 years."

garden := {"maple": {
	"organization": {"leads": "board"},
	"positions": {
		"secretary": {"title": "Secretary", "on": ["officers"]},
		"director": {"title": "Director", "on": ["board"]},
		"greeter": {"title": "Greeter", "on": []},
	},
	"procedures": {"electing-officers": {"candidates_days": 14}},
	"policies": {"the-directors": {
		"terms": {"most": 5, "term": 3, "staggered": true, "in-a-row": 2},
		"decision": {"statement": elect_directors},
	}},
}}

officers := {"decision": {"terms": {
	"offices": ["president", "secretary"],
	"term": 1,
	"until": "or",
	"begins": "close",
	"in-a-row": 2,
	"two-offices": false,
}}}

elections := {"decision": {"terms": {
	"month": "january",
	"nominated": "anyone",
	"ballot": "secret",
	"unopposed": "declared",
	"win": "majority",
}}}

test_an_officer if {
	answer := holding.decision with input.facts.position as "secretary"
		with data.handbook as garden
		with data.org.fairgarden.membership.policies.officers as officers
		with data.org.fairgarden.meetings.policies["officer-elections"] as elections
	answer.missing == []
	answer.terms == {
		"seconded": false,
		"runoff": "everyone",
		"declared": true,
		"method": "ballot",
		"begins": "close",
		"candidates-days": 14,
		"term": 1,
		"in-a-row": 2,
		"two-offices": false,
	}
}

# How long a director serves is not how long an officer does, and nothing says when one starts.
test_a_director_whom_the_members_elect if {
	answer := holding.decision with input.facts.position as "director"
		with data.handbook as garden
		with data.org.fairgarden.membership.policies.officers as officers
		with data.org.fairgarden.meetings.policies["officer-elections"] as elections
	answer.terms == {
		"seconded": false,
		"runoff": "everyone",
		"declared": true,
		"method": "ballot",
		"candidates-days": 14,
		"term": 3,
		"in-a-row": 2,
	}
}

test_a_director_of_whose_election_the_documents_say_nothing if {
	silent := json.patch(garden, [{
		"op": "replace",
		"path": "/maple/policies/the-directors/decision/statement",
		"value": "A director serves 3 years.",
	}])
	answer := holding.decision with input.facts.position as "director"
		with data.handbook as silent
		with data.org.fairgarden.membership.policies.officers as officers
		with data.org.fairgarden.meetings.policies["officer-elections"] as elections
	answer.terms == {"term": 3, "in-a-row": 2}
}

test_each_answer_another_way if {
	otherwise := {"nominated": "seconded", "ballot": "hands", "unopposed": "vote", "win": "runoff"}
	answer := holding.decision with input.facts.position as "secretary"
		with data.handbook as garden
		with data.org.fairgarden.meetings.policies["officer-elections"] as {"decision": {"terms": otherwise}}
	answer.terms == {
		"seconded": true,
		"runoff": "two-most",
		"declared": false,
		"method": "hands",
		"candidates-days": 14,
	}
}

test_the_most_votes_and_a_nominating_committee if {
	otherwise := {"nominated": "committee", "ballot": "secret", "unopposed": "vote", "win": "most"}
	answer := holding.decision with input.facts.position as "secretary"
		with data.handbook as garden
		with data.org.fairgarden.meetings.policies["officer-elections"] as {"decision": {"terms": otherwise}}
	answer.terms.runoff == "tied"
	not "seconded" in object.keys(answer.terms)
}

# What nobody wrote down is left out, and never filled in with the usual answer.
test_nothing_is_made_up if {
	silent := json.patch(garden, [{"op": "remove", "path": "/maple/procedures"}])
	answer := holding.decision with input.facts.position as "secretary" with data.handbook as silent
	answer == {"statement": "How somebody is elected to it, as far as the documents say.", "terms": {}, "missing": []}
}

test_a_position_that_is_on_nothing_has_no_rule_of_the_officers if {
	answer := holding.decision with input.facts.position as "greeter"
		with data.handbook as garden
		with data.org.fairgarden.membership.policies.officers as officers
		with data.org.fairgarden.meetings.policies["officer-elections"] as elections
	answer.terms == {}
}

test_the_organizations_own_rule_before_a_parents if {
	answered := nearest_test.together(elections.decision)
	answer := holding.decision with input.facts.position as "secretary"
		with data.handbook as garden
		with data.org.fairgarden.meetings.policies["officer-elections"] as {"decision": answered}
	answer.terms.runoff == "everyone"
	answer.terms.seconded == false
}

test_no_answer_for_a_position_there_is_not if {
	not holding.decision with input.facts.position as "beekeeper" with data.handbook as garden
	not holding.decision with input.facts.position as "secretary" with data.handbook as {}
}

test_it_says_what_it_was_not_told if {
	answer := holding.decision with input.facts as {} with data.handbook as garden
	answer.missing == ["position"]
}
