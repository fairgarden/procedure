package org.fairgarden.authorities.consistent_test

import data.org.fairgarden.authorities.consistent
import data.org.fairgarden.authorities.consistent_cases_test as every_case
import rego.v1

# Each case of `consistent_cases_test.rego`, asked of the documents that it has.

documents(case) := {
	"organization": {
		"leads": "executive",
		"origins": [object.union({"id": "sponsor", "name": "The Sponsor"}, object.get(case, "above", {"kind": "standard"}))],
	},
	"positions": {"treasurer": {"title": "Treasurer", "on": ["officers", "executive"]}},
	"committees": {"repairs": {
		"name": "Repairs Committee",
		"meets": {"often": "monthly", "week": "first", "day": "monday", "months": every_case.season},
	}},
	"policies": object.union(
		{name: {"terms": terms} | some name, terms in object.get(case, "settled", {})},
		{"our-year": {"terms": {}, "agenda": {"title": "Our year", "lines": case.lines}}},
	),
	"inconsistencies": {"list": [note |
		some from in object.get(case, "noted", [])
		note := object.union(
			{"title": "The year", "question": "Which is right?", "says": "They differ.", "policies": ["our-year"]},
			{"finding": from | is_object(from)},
		)
	]},
}

meetings(case) := {"regular-meetings": {"decision": {"terms": object.get(case, ["settled", "our-meetings"], {})}}}

subjects := {
	"election": [
		"meetings.fairgarden.org/policies/officer-elections",
		"meetings.fairgarden.org/policies/elections",
	],
	"nominations": ["meetings.fairgarden.org/policies/nominations"],
	"budget": ["finances.fairgarden.org/policies/budget"],
	"dues": ["membership.fairgarden.org/policies/dues-payment"],
	"reports": ["finances.fairgarden.org/policies/reports"],
}

asked(case) := object.union(
	{"subjects": subjects, "said": {}, "usual_nominations": false, "not_here": []},
	object.get(case, "says", {}),
)

# Whether all that is found is what should be.
is_as_said(findings, said) if {
	{finding.id | some finding in findings} == object.keys(said)
	every finding in findings {
		object.subset(finding, said[finding.id])
	}
}

# Whether what is told is what a case says of it, where it says any.
is_what(_, case, key) if not case[key]

is_what(told, case, key) if told == case[key]

reasons(its) := {[one.about, why] | some one in its.uncompared; some why in one.why}

wrong_in(its, case) := union({
	{"found" | not is_as_said(its.findings, case.found)},
	{"compared" | not is_what(its.compared, case, "compared")},
	{"uncompared" | not is_what(reasons(its), case, "uncompared")},
	{"standards" | not is_what({one.standard | some one in its.uncompared}, case, "standards")},
	{"noted" | not is_what(its.noted, case, "count")},
})

test_every_case if {
	wrong := {[name, what] |
		some name, case in every_case.cases
		its := consistent.comparison.elm with input as asked(case)
			with data.handbook as {"elm": documents(case)}
			with data.org.fairgarden.meetings.policies as meetings(case)
		some what in wrong_in(its, case)
	}
	wrong == set()
}

# Another organization that is built with these has what is found in its own.
test_each_is_held_to_its_own if {
	case := every_case.cases["the election in another month than the rule on it has"]
	other := every_case.cases["a year with nothing in it"]
	both := consistent.comparison with input as asked(case)
		with data.handbook as {"elm": documents(case), "oak": documents(other)}
		with data.org.fairgarden.meetings.policies as meetings(case)
	{name | some name, one in both; count(one.findings) > 0} == {"elm"}
}
