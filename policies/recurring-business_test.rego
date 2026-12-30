package org.fairgarden.meetings.policies["recurring-business_test"]

import data.org.fairgarden.meetings.policies["recurring-business"] as recurring
import rego.v1

season := ["march", "april", "may", "june", "july", "august", "september", "october"]

# A tenants' association whose members meet from March to October, with a
# committee that has a day of its own; and the federation that it is a part of,
# whose year is the federation's.
handbook := {
	"elm": {
		"organization": {"origins": [{"id": "federation", "name": "The Federation", "kind": "parent"}]},
		"positions": {"treasurer": {"title": "Treasurer", "on": ["officers", "executive"]}},
		"committees": {
			"repairs": {"name": "Repairs Committee"},
			"events": {"name": "Events Committee", "meets": {"often": "monthly", "week": "first", "day": "monday"}},
		},
		"policies": {
			"holding-the-regular-meeting": {"terms": {"week": "second", "day": "monday", "months": season}},
			"the-year": {"agenda": {"title": "The year", "lines": [
				{
					"routine": "fall", "id": "officers", "title": "Nominations for the officers", "as": "nominations",
					"body": "membership", "every": 1, "unit": "year", "months": ["september"],
				},
				{
					"routine": "fall", "id": "budget", "title": "The budget", "as": "motion", "body": "membership",
					"from": "position:treasurer", "motion": "That the budget be adopted as presented",
					"every": 1, "unit": "year", "months": ["september"],
				},
				{
					"routine": "reports", "id": "money", "title": "The financial report", "as": "report", "body": "membership",
					"every": 3, "unit": "month", "months": ["february", "may", "august", "november"],
				},
				{
					"routine": "insurance", "id": "insurance", "title": "The insurance", "as": "discussion", "body": "executive",
					"every": 1, "unit": "year",
				},
				{
					"routine": "gutters", "id": "gutters", "title": "Clearing the gutters", "as": "task", "body": "membership",
					"to": "committee:repairs", "every": 1, "unit": "year", "months": ["november"],
				},
				{
					"routine": "bulbs", "id": "bulbs", "title": "Planting the bulbs", "as": "task", "body": "membership",
					"every": 1, "unit": "year", "months": ["november"],
				},
			]}},
			"care-of-the-building": {"agenda": {"title": "Care of the building", "lines": [{
				"routine": "boiler", "id": "boiler", "title": "Having the boiler looked at", "as": "task", "body": "membership",
				"to": "committee:repairs", "standing": true, "every": 1, "unit": "year", "months": ["october"],
			}]}},
		},
	},
	"federation": {
		"organization": {"leads": "board"},
		"positions": {"chair": {"title": "Chair", "on": ["board"]}},
		"policies": {"the-federations-year": {"agenda": {"title": "The federation’s year", "lines": [{
			"routine": "audit", "id": "audit", "title": "The audit", "as": "report", "body": "membership",
			"every": 1, "unit": "year", "months": ["september"],
		}]}}},
	},
}

meeting_rule := {"decision": handbook.elm.policies["holding-the-regular-meeting"]}

# Asking what comes before a meeting.
asking(facts) := {"facts": facts}

ids(answer) := [line.id | some line in answer.terms.business]

test_what_comes_up_in_a_month if {
	answer := recurring.decision with input as asking({"body": "membership", "month": "september"})
		with data.handbook as handbook
		with data.org.fairgarden.meetings.policies["regular-meetings"] as meeting_rule
	answer == {
		"statement": "What comes before a meeting by itself, by the routines in the documents.",
		"missing": [],
		"terms": {
			"body": "membership", "known": true, "meets": true, "months": season,
			"business": [
				{
					"routine": "fall", "id": "officers", "title": "Nominations for the officers", "as": "nominations",
					"every": 1, "unit": "year", "months": ["september"],
					"policy": {"id": "the-year", "title": "The year", "path": "/policies/the-year"},
				},
				{
					"routine": "fall", "id": "budget", "title": "The budget", "as": "motion",
					"from": "position:treasurer", "motion": "That the budget be adopted as presented",
					"every": 1, "unit": "year", "months": ["september"],
					"policy": {"id": "the-year", "title": "The year", "path": "/policies/the-year"},
				},
			],
		},
	}
}

test_a_month_that_it_does_not_meet_in_is_said_and_has_its_business_all_the_same if {
	answer := recurring.decision with input as asking({"body": "membership", "month": "november"})
		with data.handbook as handbook
		with data.org.fairgarden.meetings.policies["regular-meetings"] as meeting_rule
	answer.terms.meets == false
	ids(answer) == ["money"]
	june := recurring.decision with input as asking({"body": "membership", "month": "june"})
		with data.handbook as handbook
		with data.org.fairgarden.meetings.policies["regular-meetings"] as meeting_rule
	june.terms.meets == true
	june.terms.business == []
}

# Work for a committee is wanted before its month, and what says no month is in none: both are in the year.
test_the_whole_year if {
	answer := recurring.decision with input as asking({"body": "membership"})
		with data.handbook as handbook
		with data.org.fairgarden.meetings.policies["regular-meetings"] as meeting_rule
	not answer.terms.meets
	answer.terms.months == season
	ids(answer) == ["officers", "budget", "money", "gutters", "bulbs"]
	[line.to | some line in answer.terms.business; line.to] == ["committee:repairs"]
}

test_what_a_committee_has_been_given_is_its_own if {
	answer := recurring.decision with input as asking({"body": "committee:repairs"})
		with data.handbook as handbook
		with data.org.fairgarden.meetings.policies["regular-meetings"] as meeting_rule
	answer.terms.known == false
	not answer.terms.months
	ids(answer) == ["boiler"]
	answer.terms.business[0].standing == true
	answer.terms.business[0].policy.id == "care-of-the-building"
	october := recurring.decision with input as asking({"body": "committee:repairs", "month": "october"})
		with data.handbook as handbook
		with data.org.fairgarden.meetings.policies["regular-meetings"] as meeting_rule
	october.terms.business == []

	# Nobody says when it meets, so it may.
	october.terms.meets == true
	events := recurring.decision with input as asking({"body": "committee:events", "month": "october"})
		with data.handbook as handbook
		with data.org.fairgarden.meetings.policies["regular-meetings"] as meeting_rule
	events.terms.known == true
	events.terms.meets == true
	count(events.terms.months) == 12
}

test_what_says_no_month_is_in_the_year_alone if {
	year := recurring.decision with input as asking({"body": "executive"}) with data.handbook as handbook
	ids(year) == ["insurance"]
	every month in ["january", "march"] {
		answer := recurring.decision with input as asking({"body": "executive", "month": month})
			with data.handbook as handbook
		ids(answer) == []
	}
}

test_what_is_missing if {
	every facts, missing in {
		{}: ["body"],
		{"body": 7, "month": "march"}: ["body"],
		{"month": "smarch"}: ["body", "month"],
		{"body": "membership", "month": null}: ["month"],
		{"body": "membership", "month": 3}: ["month"],
	} {
		answer := recurring.decision with input as asking(facts) with data.handbook as handbook
		answer.missing == missing
		answer.terms == {}
	}
	nothing := recurring.decision with input as {} with data.handbook as handbook
	nothing.missing == ["body"]
}

test_a_body_that_is_not_there_has_no_answer if {
	every body in ["committee:chess", "board", "nobody"] {
		not recurring.decision with input as asking({"body": body}) with data.handbook as handbook
	}
}

# Documents with nothing that comes before a meeting say so.
test_nothing_comes_up_where_nothing_is_said_to if {
	answer := recurring.decision with input as {"facts": {"body": "membership", "month": "march"}}
		with data.handbook as {"elm": object.remove(handbook.elm, ["policies"])}
	answer.terms == {"body": "membership", "known": false, "meets": true, "business": []}
}
