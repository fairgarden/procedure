package org.fairgarden.authorities.consistent_test

import data.org.fairgarden.authorities.consistent
import data.org.fairgarden.authorities.meeting
import rego.v1

# Every case: what the rules of a tenants' association settle, what comes round
# in its year, and what is found of it, each kind by its id with as much of it
# as is worth saying.

calendar := meeting.calendar

season := array.slice(calendar, 2, 10)

quarters := ["january", "april", "july", "october"]

line(id, title, does, months) := {
	"id": id, "routine": id, "title": title, "as": does,
	"body": "membership", "months": months, "every": 1, "unit": "year",
}

with_these(brought, others) := object.union(brought, others)

election(month) := line("vote", "The election of the officers", "election", [month])

nominations(month) := line("names", "Nominations for the officers", "nominations", [month])

budget(month) := line("spending", "The budget for the coming year", "motion", [month])

dues(month) := line("paying", "Renewing the dues", "report", [month])

report(months) := with_these(
	line("money", "The treasurer’s report", "report", months),
	{"every": 3, "unit": "month", "from": "position:treasurer"},
)

# What the executive committee has in place of the members.
away(months) := with_these(report(months), {"id": "money-between", "body": "executive", "for": "membership"})

elects_in(month) := {"our-elections": {"month": month, "nominated": "anyone"}}

meets_in(months) := {"our-meetings": {"often": "monthly", "week": "first", "day": "tuesday", "months": months}}

elects_and_meets(month, months) := object.union(elects_in(month), meets_in(months))

books_from(month, day) := {"our-books": {"starts-in": month, "starts-on": day}}

serves_for(years) := {"our-officers": {"term": years}}

pays_and_meets(ways, months) := object.union({"our-dues": ways}, meets_in(months))

once_in(month) := {"each-year": {"every": 1, "unit": "year", "months": [month]}}

# The election.

cases["the election in another month than the rule on it has"] := {
	"settled": elects_in("may"),
	"lines": [election("january")],
	"found": {"election-month": {
		"policies": ["our-elections", "our-year"], "in": "our-year", "routine": "vote", "line": "vote",
		"title": "The election of the officers", "as": "election", "body": "membership",
		"says": ["may"], "months": ["january"],
	}},
}

cases["the election in the same month"] := {"settled": elects_in("may"), "lines": [election("may")], "found": {}}

cases["a rule on elections that names no month"] := {
	"settled": {"our-elections": {"nominated": "anyone"}},
	"lines": [election("january")],
	"found": {},
}

cases["a month that no program can read"] := {
	"settled": elects_in("the spring"),
	"lines": [election("january")],
	"found": {},
}

cases["a year without an election"] := {"settled": elects_in("may"), "lines": [], "found": {}}

cases["a committee elects its head whenever it likes"] := {
	"settled": elects_in("may"),
	"lines": [with_these(line("head", "Its head", "election", ["june"]), {"body": "committee:repairs"})],
	"found": {},
}

cases["the election, noted already"] := {
	"settled": elects_in("may"),
	"lines": [election("january")],
	"noted": {"When we elect": ["our-year", "our-elections"]},
	"found": {},
}

cases["the election, with something else noted"] := {
	"settled": elects_in("may"),
	"lines": [election("january")],
	"noted": {"When we meet": ["our-year", "our-meetings"], "The election": ["our-year"]},
	"found": {"election-month": {}},
}

# Who is up for it.

cases["nominations long before the election"] := {
	"settled": elects_and_meets("march", calendar),
	"lines": [nominations("september")],
	"found": {"nominations-month": {"says": ["march"], "months": ["september"], "by": "february"}},
}

cases["nominations at the meeting before, however long ago that is"] := {
	"settled": elects_and_meets("march", season),
	"lines": [nominations("october")],
	"found": {},
}

cases["nominations at the election"] := {
	"settled": elects_and_meets("march", season),
	"lines": [nominations("march")],
	"found": {},
}

cases["nominations, and nobody says when the members meet"] := {
	"settled": elects_in("march"),
	"lines": [nominations("september")],
	"found": {},
}

# How long they serve.

cases["a term that ends before the next election"] := {
	"settled": serves_for(1),
	"lines": [with_these(election("may"), {"every": 2})],
	"found": {"election-after-term": {"policies": ["our-officers", "our-year"], "years": 1, "every": 2}},
}

cases["a term as long as it is from one election to the next"] := {
	"settled": serves_for(1),
	"lines": [election("may")],
	"found": {},
}

cases["a longer term, where some are elected each year"] := {
	"settled": serves_for(2),
	"lines": [election("may")],
	"found": {},
}

cases["a term that nothing says"] := {
	"settled": {},
	"lines": [with_these(election("may"), {"every": 2})],
	"found": {},
}

# The budget.

cases["a budget after its year has begun"] := {
	"settled": books_from("january", 1),
	"lines": [budget("march")],
	"found": {"budget-late": {"policies": ["our-books", "our-year"], "says": ["january"], "months": ["march"]}},
}

cases["a budget on or after the day its year begins"] := {
	"settled": books_from("january", 1),
	"lines": [budget("january")],
	"found": {"budget-late": {}},
}

cases["a budget in the month its year begins, and before the day"] := {
	"settled": books_from("january", 15),
	"lines": [budget("january")],
	"found": {},
}

cases["a budget in time"] := {"settled": books_from("january", 1), "lines": [budget("october")], "found": {}}

cases["a budget, and nothing says when the year begins"] := {"settled": {}, "lines": [budget("march")], "found": {}}

cases["a budget for something else"] := {
	"settled": books_from("january", 1),
	"lines": [line("fair", "The budget for the street fair", "motion", ["march"])],
	"found": {},
}

# The dues.

cases["the dues in another month than the rule has"] := {
	"settled": pays_and_meets(once_in("april"), calendar),
	"lines": [dues("september")],
	"found": {"dues-month": {"policies": ["our-dues", "our-year"], "says": ["april"], "months": ["september"]}},
}

cases["the dues in their month"] := {
	"settled": pays_and_meets(once_in("april"), calendar),
	"lines": [dues("april")],
	"found": {},
}

cases["the dues at the meeting before"] := {
	"settled": pays_and_meets(once_in("april"), calendar),
	"lines": [dues("march")],
	"found": {},
}

cases["the dues at the first meeting after a month without one"] := {
	"settled": pays_and_meets(once_in("january"), season),
	"lines": [dues("march")],
	"found": {},
}

cases["the dues well after a month without a meeting"] := {
	"settled": pays_and_meets(once_in("january"), season),
	"lines": [dues("june")],
	"found": {"dues-month": {"says": ["january"], "months": ["june"]}},
}

cases["dues in parts, which are in more months than one"] := {
	"settled": pays_and_meets({"each-month": {"every": 1, "unit": "month"}}, calendar),
	"lines": [dues("september")],
	"found": {},
}

# In a month without a meeting for it.

cases["something in a month nobody meets in"] := {
	"settled": meets_in(season),
	"lines": [report(quarters)],
	"found": {"nobody-meets": {"policies": ["our-year", "our-meetings"], "months": ["january"]}},
}

cases["what is in every month is at each meeting there is"] := {
	"settled": meets_in(season),
	"lines": [report(calendar)],
	"found": {},
}

cases["work for a committee is wanted before its month"] := {
	"settled": meets_in(season),
	"lines": [line("gutters", "Cleaning the gutters", "task", ["november"])],
	"found": {},
}

cases["nobody says when they meet"] := {"settled": {}, "lines": [report(quarters)], "found": {}}

painting := with_these(line("painting", "What to paint", "discussion", ["december"]), {"body": "committee:repairs"})

cases["a committee that does not meet then, by its own record"] := {
	"settled": {},
	"lines": [painting],
	"found": {"nobody-meets": {"policies": ["our-year"], "months": ["december"]}},
}

cases["the same, noted by what it is called"] := {
	"settled": {},
	"lines": [painting],
	"noted": {"When we say what to paint": ["our-year"]},
	"found": {},
}

cases["the same, with something else of that policy noted"] := {
	"settled": {},
	"lines": [painting],
	"noted": {"When the gutters are cleaned": ["our-year"]},
	"found": {"nobody-meets": {"months": ["december"]}},
}

# What another body has because the members don't meet.

cases["the members meet then after all"] := {
	"settled": meets_in(calendar),
	"lines": [away(["january"])],
	"found": {"met-after-all": {"policies": ["our-year", "our-meetings"], "body": "executive", "months": ["january"]}},
}

cases["the members don't meet then"] := {"settled": meets_in(season), "lines": [away(["january"])], "found": {}}

cases["what was left with the other body is its own"] := {
	"settled": meets_in(calendar),
	"lines": [object.remove(away(["january"]), ["for"])],
	"found": {},
}

# The reports an organization above asks for.

cases["a report asked for in a month without one"] := {
	"settled": {},
	"lines": [report(["march", "june", "september", "december"])],
	"above": {"kind": "parent", "reports": {"months": ["january", "june"]}},
	"found": {"report-not-asked-month": {"of": "sponsor", "policies": ["our-year"], "says": ["january"]}},
}

cases["a report in each month it is asked for, whoever has it"] := {
	"settled": meets_in(season),
	"lines": [report(["april", "july", "october"]), away(["january"])],
	"above": {"kind": "parent", "reports": {"months": quarters}},
	"found": {},
}

cases["reports are asked for, and the year has none"] := {
	"settled": {},
	"lines": [],
	"above": {"kind": "parent", "reports": {"months": quarters}},
	"found": {},
}

cases["an organization that is no parent asks for nothing"] := {
	"settled": {},
	"lines": [report(["june", "december"])],
	"above": {"kind": "standard", "reports": {"months": quarters}},
	"found": {},
}

documents(case) := {
	"organization": {
		"tenants": ["elm.example"],
		"leads": "executive",
		"origins": [with_these({"id": "sponsor"}, object.get(case, "above", {"kind": "standard"}))],
	},
	"positions": {"treasurer": {"title": "Treasurer", "on": ["officers", "executive"]}},
	"committees": {"repairs": {
		"name": "Repairs Committee",
		"meets": {"often": "monthly", "week": "first", "day": "monday", "months": season},
	}},
	"policies": object.union(
		{name: {"terms": terms} | some name, terms in case.settled},
		{"our-year": {"terms": {}, "agenda": {"title": "Our year", "lines": case.lines}}},
	),
	"inconsistencies": {"list": [note |
		some title, policies in object.get(case, "noted", {})
		note := {"title": title, "question": "Which is right?", "says": "They differ.", "policies": policies}
	]},
}

# Another that is built with it, whose year goes by its rules.
beside := object.union(
	documents({"settled": elects_in("may"), "lines": [election("may")]}),
	{"organization": {"tenants": ["oak.example"], "leads": "executive", "origins": []}},
)

answering(case, policy) := {"decision": {"terms": object.get(case.settled, policy, {})}}

meetings(case) := {
	"regular-meetings": answering(case, "our-meetings"),
	"officer-elections": answering(case, "our-elections"),
}

membership(case) := {"officers": answering(case, "our-officers"), "dues-payment": answering(case, "our-dues")}

finances(case) := {"fiscal-year": answering(case, "our-books")}

# Whether all that is found is what should be.
is_as_said(findings, said) if {
	{finding.id | some finding in findings} == object.keys(said)
	every finding in findings {
		object.subset(finding, said[finding.id])
	}
}

test_every_case if {
	wrong := {name |
		some name, case in cases
		findings := consistent.findings with input as {"tenant": "elm.example"}
			with data.handbook as {"elm": documents(case), "oak": beside}
			with data.org.fairgarden.meetings.policies as meetings(case)
			with data.org.fairgarden.membership.policies as membership(case)
			with data.org.fairgarden.finances.policies as finances(case)
		not is_as_said(object.get(findings, "elm", set()), case.found)
	}
	wrong == set()
}

test_each_is_held_to_its_own if {
	case := cases["the election in another month than the rule on it has"]
	findings := consistent.findings with input as {"tenant": "oak.example"}
		with data.handbook as {"elm": documents(case), "oak": beside}
		with data.org.fairgarden.meetings.policies as meetings(case)
	findings == {}
}
