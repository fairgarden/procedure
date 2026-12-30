package org.fairgarden.authorities.policies.positions_test

import data.org.fairgarden.authorities.policies.positions
import rego.v1

garden := {"maple": {
	"organization": {"leads": "board"},
	"committees": {"tools": {"name": "Tool Committee", "head": "tool-head"}},
	"positions": {
		"secretary": {"title": "Secretary", "on": ["officers"]},
		"treasurer": {"title": "Treasurer", "chosen": "appointed", "on": ["officers"]},
		"director": {"title": "Director", "on": ["board"]},
		"greeter": {"title": "Greeter", "chosen": "volunteers", "on": []},
		"tool-head": {"title": "Tool Committee Head", "chosen": "elected", "on": ["committee:tools"]},
		"tool-secretary": {"title": "Tool Committee Secretary", "on": ["committee:tools"]},
	},
	"policies": {
		"the-officers": {"terms": {"offices": {"secretary": "a Secretary"}, "term": 1}},
		"the-board": {"terms": {"directors": 5, "term": 3}},
	},
}}

officers := {"decision": {"terms": garden.maple.policies["the-officers"].terms}}

board := {"decision": {"terms": garden.maple.policies["the-board"].terms}}

test_every_position_with_whether_somebody_is_elected_to_it if {
	answer := positions.decision with data.handbook as garden
		with data.org.fairgarden.membership.policies.officers as officers
		with data.org.fairgarden.membership.policies.board as board
	answer.terms.positions == [
		{"id": "secretary", "title": "Secretary", "elected": true, "on": ["officers"], "term": 1},
		{"id": "treasurer", "title": "Treasurer", "elected": false, "on": ["officers"], "term": 1},
		{"id": "director", "title": "Director", "elected": true, "on": ["board"], "term": 3, "seats": 5},
		{"id": "tool-head", "title": "Tool Committee Head", "elected": true, "on": ["committee:tools"]},
		{"id": "tool-secretary", "title": "Tool Committee Secretary", "elected": false, "on": ["committee:tools"]},
		{"id": "greeter", "title": "Greeter", "elected": false, "on": []},
	]
	answer.missing == []
}

test_no_term_and_no_seats_where_the_documents_do_not_say if {
	silent := json.patch(garden, [{"op": "remove", "path": "/maple/policies"}])
	answer := positions.decision with data.handbook as silent
	every position in answer.terms.positions {
		object.keys(position) == {"id", "title", "elected", "on"}
	}
}

director(answer) := [position | some position in answer.terms.positions; position.id == "director"][0]

test_how_long_a_director_serves_where_that_is_a_policy_of_its_own if {
	apart := json.patch(garden, [
		{"op": "add", "path": "/maple/policies/the-board", "value": {"terms": {"directors": 5}}},
		{"op": "add", "path": "/maple/policies/the-directors", "value": {"terms": {"term": 2, "in-a-row": 3}}},
	])
	both := positions.decision with data.handbook as apart
		with data.org.fairgarden.membership.policies.board as {"decision": {"terms": {"directors": 5}}}
	director(both) == {"id": "director", "title": "Director", "elected": true, "on": ["board"], "term": 2, "seats": 5}
	alone := positions.decision with data.handbook as apart
	director(alone) == {"id": "director", "title": "Director", "elected": true, "on": ["board"], "term": 2}
}

# Its parent has officers as well, for as long as it says: not the garden's.
test_the_terms_of_another_organization_are_its_own if {
	silent := json.patch(garden, [
		{"op": "remove", "path": "/maple/policies"},
		{"op": "add", "path": "/maple/organization/origins", "value": [{"id": "trust", "kind": "parent"}]},
		{"op": "add", "path": "/trust", "value": {
			"organization": {},
			"positions": {"chair": {"title": "Chair", "on": ["officers"]}},
			"policies": garden.maple.policies,
		}},
	])
	answer := positions.decision with data.handbook as silent
		with data.org.fairgarden.membership.policies.officers as officers
	{position.id | some position in answer.terms.positions} == object.keys(garden.maple.positions)
	every position in answer.terms.positions {
		not position.term
	}
}

# Officers who are directors too: how many others there are is for no rule to guess.
test_how_many_directors_is_said_of_one_position_alone if {
	both := json.patch(garden, [{"op": "add", "path": "/maple/positions/secretary/on", "value": ["officers", "board"]}])
	answer := positions.decision with data.handbook as both
		with data.org.fairgarden.membership.policies.board as board
	every position in answer.terms.positions {
		not position.seats
	}
}

test_it_has_no_answer_where_there_is_no_position if {
	not positions.decision with data.handbook as {}
	not positions.decision with data.handbook as {"maple": {"organization": {}, "committees": garden.maple.committees}}
}
