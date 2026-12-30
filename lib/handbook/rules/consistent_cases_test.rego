package org.fairgarden.authorities.consistent_cases_test

import data.org.fairgarden.authorities.meeting
import rego.v1

# Every case: what the rules of a tenants' association say of its election, its
# dues, and its fiscal year; what comes round in its year; and what is found of
# it, each kind by its id with as much of it as is worth saying. Where a case
# says what was compared, or what could not be, or how many are noted, that is
# held to as well.

calendar := meeting.calendar

season := array.slice(calendar, 2, 10)

quarters := ["january", "april", "july", "october"]

line(id, title, does, months) := {
	"id": id, "routine": id, "title": title, "as": does,
	"body": "membership", "months": months, "every": 1, "unit": "year",
}

with_these(brought, others) := object.union(brought, others)

about(brought, standard) := object.union(brought, {"about": standard})

officers := "meetings.fairgarden.org/policies/officer-elections"

# An election of anybody: a board's directors, or a council.
anybody := "meetings.fairgarden.org/policies/elections"

on_nominations := "meetings.fairgarden.org/policies/nominations"

on_dues := "membership.fairgarden.org/policies/dues-payment"

election(month) := about(line("vote", "Who is in office next", "election", [month]), officers)

election_of_others(month) := about(line("directors", "Who is on the board next", "election", [month]), anybody)

nominations(month) := about(line("names", "Who would like to be", "nominations", [month]), on_nominations)

budget(month) := about(
	line("spending", "What we spend", "motion", [month]),
	"finances.fairgarden.org/policies/budget",
)

dues(month) := about(line("paying", "What everybody pays", "report", [month]), on_dues)

report(months) := with_these(
	line("money", "How the money stands", "report", months),
	{"every": 3, "unit": "month", "from": "position:treasurer", "about": "finances.fairgarden.org/policies/reports"},
)

# What the executive committee has in place of the members.
away(months) := with_these(report(months), {"id": "money-between", "body": "executive", "for": "membership"})

meets_in(months) := {"our-meetings": {"often": "monthly", "week": "first", "day": "tuesday", "months": months}}

# What each policy says, as the documents are read before the rules are asked: see `subjects.ts`.
said_in(policy, months) := {"policy": policy, "months": months}

elects_in(month) := {"said": {officers: said_in("our-elections", [month])}, "usual_nominations": true}

elects_others_in(month) := {"said": {anybody: said_in("our-board", [month])}}

nominates_in(month) := {"said": {on_nominations: said_in("our-nominations", [month])}}

pays_in(month) := {"said": {on_dues: said_in("our-dues", [month])}}

serves_for(years) := {"term": {"policy": "our-officers", "years": years}}

books_from(month, day) := {"year": {"month": month, "day": day, "by": "our-books"}}

# The election.

noted_election := {
	"id": "election-month", "in": "our-year", "routine": "vote", "line": "vote",
	"says": ["may"], "months": ["january"],
}

cases["the election in another month than the rule on it has"] := {
	"says": elects_in("may"),
	"lines": [election("january")],
	"found": {"election-month": {
		"policies": ["our-elections", "our-year"], "in": "our-year", "routine": "vote", "line": "vote",
		"title": "Who is in office next", "as": "election", "body": "membership",
		"says": ["may"], "months": ["january"],
	}},
}

cases["the election in the same month"] := {
	"says": elects_in("may"),
	"settled": meets_in(calendar),
	"lines": [election("may")],
	"found": {},
	"compared": {"election", "meetings"},
	"uncompared": {["term", "no-rule"]},
}

cases["the election of somebody else, whatever it is called"] := {
	"says": elects_in("may"),
	"settled": meets_in(calendar),
	"lines": [line("safety", "The election of the safety officer", "election", ["january"])],
	"found": {},
	"compared": {"meetings"},
	"uncompared": {["election", "no-line"]},
}

cases["what is said of the election before it is held"] := {
	"says": elects_in("may"),
	"settled": meets_in(calendar),
	"lines": [about(
		line("before", "Whether anybody stands", "discussion", ["april"]),
		"meetings.fairgarden.org/policies/officer-elections",
	)],
	"found": {},
	"uncompared": {["election", "no-line"]},
}

cases["a rule on elections that names no month"] := {
	"says": {"said": {officers: {"policy": "our-elections", "months": []}}},
	"settled": meets_in(calendar),
	"lines": [election("january")],
	"found": {},
	"compared": {"meetings"},
	"uncompared": {["election", "unread"], ["term", "no-rule"]},
}

cases["an election, and no rule on it"] := {
	"settled": meets_in(calendar),
	"lines": [election("january")],
	"found": {},
	"uncompared": {["election", "no-rule"], ["term", "no-rule"]},
}

# What the bylaws say of the directors, who are elected in March, says nothing of the officers.
cases["the officers' election, and a rule on that of the directors"] := {
	"says": elects_others_in("march"),
	"settled": meets_in(calendar),
	"lines": [election("may")],
	"found": {},
	"compared": {"meetings"},
	"uncompared": {["election", "no-rule"], ["term", "no-rule"]},
	"standards": {officers},
}

cases["the election of the directors, and a rule on that of the officers"] := {
	"says": elects_in("may"),
	"settled": meets_in(calendar),
	"lines": [election_of_others("march")],
	"found": {},
	"compared": {"meetings"},
	"uncompared": {["election", "no-rule"]},
	"standards": {anybody},
}

cases["both elections, each in another month than its own rule has"] := {
	"says": object.union(elects_in("may"), elects_others_in("march")),
	"lines": [election("march"), election_of_others("march")],
	"found": {"election-month": {"line": "vote", "says": ["may"]}},
}

cases["a rule on the election of the directors, and none in the year"] := {
	"says": elects_others_in("march"),
	"settled": meets_in(calendar),
	"lines": [report(quarters)],
	"found": {},
	"uncompared": {["election", "no-line"]},
	"standards": {anybody},
}

cases["the election, noted from this"] := {
	"says": elects_in("may"),
	"lines": [election("january")],
	"noted": [noted_election],
	"found": {},
	"count": 1,
}

cases["the election, noted when the rule on it had another month"] := {
	"says": elects_in("may"),
	"lines": [election("january")],
	"noted": [with_these(noted_election, {"says": ["august"]})],
	"found": {"election-month": {}},
	"count": 0,
}

cases["the election, noted when the year had it in another month"] := {
	"says": elects_in("may"),
	"lines": [election("january")],
	"noted": [with_these(noted_election, {"months": ["august"]})],
	"found": {"election-month": {}},
}

cases["the election, noted with nothing of what was found"] := {
	"says": elects_in("may"),
	"lines": [election("january")],
	"noted": [object.remove(noted_election, ["says", "months"])],
	"found": {"election-month": {}},
}

cases["an election too seldom, noted when it was another number of years"] := {
	"says": serves_for(1),
	"lines": [with_these(election("may"), {"every": 3})],
	"noted": [{
		"id": "election-after-term", "in": "our-year", "routine": "vote", "line": "vote",
		"years": 1, "every": 2,
	}],
	"found": {"election-after-term": {}},
}

cases["the election, noted by somebody in their own words"] := {
	"says": elects_in("may"),
	"lines": [election("january")],
	"noted": [null],
	"found": {"election-month": {}},
	"count": 0,
}

cases["the election, noted, and the nominations for it not"] := {
	"says": elects_in("may"),
	"settled": meets_in(calendar),
	"lines": [election("january"), nominations("december")],
	"noted": [noted_election],
	"found": {"nominations-month": {}},
}

cases["another kind noted of the same line"] := {
	"says": object.union(elects_in("may"), serves_for(1)),
	"lines": [with_these(election("january"), {"every": 2})],
	"noted": [noted_election],
	"found": {"election-after-term": {}},
}

# Who is up for it.

cases["nominations long before the election"] := {
	"says": elects_in("march"),
	"settled": meets_in(calendar),
	"lines": [nominations("september")],
	"found": {"nominations-month": {"says": ["march"], "months": ["september"], "by": "february"}},
}

cases["nominations at the meeting before, however long ago that is"] := {
	"says": elects_in("march"),
	"settled": meets_in(season),
	"lines": [nominations("october")],
	"found": {},
}

cases["nominations, and nobody says when the members meet"] := {
	"says": elects_in("march"),
	"lines": [nominations("september")],
	"found": {},
	"uncompared": {["election", "no-line"], ["nominations", "no-months"], ["meetings", "no-months"]},
}

cases["nominations in another month than the rule on them has"] := {
	"says": object.union(elects_in("october"), nominates_in("september")),
	"settled": meets_in(calendar),
	"lines": [nominations("june")],
	"found": {"nominations-rule": {"policies": ["our-nominations", "our-year"], "months": ["june"]}},
}

cases["nominations after the election, and no rule on either"] := {
	"lines": [nominations("november"), election("october")],
	"found": {"nominations-late": {"policies": ["our-year"], "says": ["october"], "months": ["november"]}},
}

cases["nominations at the meeting before the election, half a year from it"] := {
	"settled": meets_in(["january", "august"]),
	"lines": [nominations("january"), election("august")],
	"found": {},
}

cases["two elections a year, each with nominations the month before"] := {
	"lines": [
		nominations("march"), election("april"),
		with_these(nominations("september"), {"id": "autumn-names"}),
		with_these(election("october"), {"id": "autumn-vote"}),
	],
	"found": {},
}

cases["nominations after both of the elections"] := {
	"lines": [nominations("november"), election("october"), election_of_others("september")],
	"found": {"nominations-late": {"says": ["september", "october"], "months": ["november"]}},
}

# They can be for the directors, who are elected in April.
cases["nominations that the officers' election would have at another time"] := {
	"says": object.union(elects_in("october"), elects_others_in("april")),
	"settled": meets_in(calendar),
	"lines": [nominations("march"), election("october"), election_of_others("april")],
	"found": {},
	"compared": {"election", "nominations", "meetings"},
}

cases["nominations in the election's own month, or some months before it"] := {
	"lines": [nominations("october"), with_these(nominations("june"), {"id": "early"}), election("october")],
	"found": {},
}

cases["nominations where they were, and the election moved from its month"] := {
	"says": object.union(elects_in("october"), nominates_in("september")),
	"settled": meets_in(calendar),
	"lines": [nominations("september"), election("june")],
	"found": {"election-month": {"months": ["june"]}},
}

# How long they serve.

cases["a term that ends before the next election"] := {
	"says": serves_for(1),
	"lines": [with_these(election("may"), {"every": 2})],
	"found": {"election-after-term": {"policies": ["our-officers", "our-year"], "years": 1, "every": 2}},
}

cases["a term as long as it is from one election to the next"] := {
	"says": serves_for(1),
	"lines": [election("may")],
	"found": {},
	"compared": {"term"},
}

cases["a longer term, where some are elected each year"] := {
	"says": serves_for(2),
	"lines": [election("may")],
	"found": {},
}

cases["a term of the officers, and an election of others"] := {
	"says": object.union(serves_for(1), elects_others_in("may")),
	"settled": meets_in(calendar),
	"lines": [with_these(election_of_others("may"), {"every": 3})],
	"found": {},
	"compared": {"election", "meetings"},
	"uncompared": {["term", "others"]},
}

# One line can be about one of the two: what it would take is said once.
cases["a term of the officers, and a rule on an election that is not in the year"] := {
	"says": object.union(serves_for(1), elects_others_in("may")),
	"settled": meets_in(calendar),
	"lines": [report(quarters)],
	"found": {},
	"uncompared": {["election", "no-line"], ["term", "others"]},
	"standards": {officers, anybody},
}

cases["a term that only its words say"] := {
	"says": {"term": {"policy": "our-officers"}},
	"settled": meets_in(calendar),
	"lines": [with_these(election("may"), {"every": 2})],
	"found": {},
	"uncompared": {["election", "no-rule"], ["term", "unread"]},
}

# How the bylaws change, in numbers and in words.

asks_less(lines) := {"bylaws": {"policy": "our-amendments", "less": lines}}

two_weeks := {"line": "notice", "asked": "14"}

cases["a policy that asks for less notice than the numbers for changing the bylaws"] := {
	"says": asks_less([two_weeks]),
	"settled": meets_in(calendar),
	"lines": [],
	"found": {"bylaws-ask-less": {
		"in": "our-amendments", "policies": ["our-amendments"], "routine": "changing-the-bylaws", "line": "notice",
		"title": "How the bylaws change", "as": "motion", "body": "membership", "asked": "14",
	}},
	"compared": {"bylaws"},
}

cases["a policy that asks for as much as those numbers"] := {
	"says": asks_less([]),
	"settled": meets_in(calendar),
	"lines": [],
	"found": {},
	"compared": {"bylaws"},
}

noted_notice := {
	"id": "bylaws-ask-less", "in": "our-amendments", "routine": "changing-the-bylaws",
	"line": "notice", "asked": "14",
}

cases["the same that they have noted"] := {
	"says": asks_less([two_weeks]),
	"lines": [],
	"noted": [noted_notice],
	"found": {},
	"count": 1,
}

cases["the same that they have noted, of a number that they had before"] := {
	"says": asks_less([two_weeks]),
	"lines": [],
	"noted": [object.union(noted_notice, {"asked": "7"})],
	"found": {"bylaws-ask-less": {"asked": "14"}},
	"count": 0,
}
