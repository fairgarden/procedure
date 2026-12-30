package org.fairgarden.authorities.consistent_cases_test

import rego.v1

# The rest of the cases: the money, and what comes before a meeting that there isn't.

# The budget.

cases["a budget after its year has begun"] := {
	"says": books_from("january", 1),
	"lines": [budget("march")],
	"found": {"budget-late": {"policies": ["our-books", "our-year"], "says": ["january"], "months": ["march"]}},
}

cases["a budget after the year of an organization above has begun"] := {
	"says": {"year": {"month": "may", "day": 1, "of": {"id": "sponsor", "name": "The Sponsor"}}},
	"lines": [budget("june")],
	"found": {"budget-late": {
		"policies": ["our-year"], "of": {"id": "sponsor", "name": "The Sponsor"},
		"says": ["may"], "months": ["june"],
	}},
}

cases["a budget on or after the day its year begins"] := {
	"says": books_from("january", 1),
	"lines": [budget("january")],
	"found": {"budget-late": {}},
}

cases["a budget in the month its year begins, and before the day"] := {
	"says": books_from("january", 15),
	"lines": [budget("january")],
	"found": {},
}

cases["a budget in time, and what is changed of it later"] := {
	"says": books_from("january", 1),
	"lines": [budget("november"), with_these(budget("june"), {"id": "looked-over"})],
	"found": {},
}

cases["two votes on the budget, and neither in time"] := {
	"says": books_from("january", 1),
	"lines": [budget("february"), with_these(budget("may"), {"id": "looked-over"})],
	"found": {"budget-late": {"says": ["january"]}},
}

cases["a budget in time"] := {
	"says": books_from("january", 1),
	"settled": meets_in(calendar),
	"lines": [budget("october")],
	"found": {},
	"compared": {"budget", "meetings"},
	"uncompared": set(),
}

cases["a budget, and nothing says when the year begins"] := {
	"settled": meets_in(calendar),
	"lines": [budget("march")],
	"found": {},
	"uncompared": {["budget", "no-rule"]},
}

cases["a budget for something else, whatever it is called"] := {
	"says": books_from("january", 1),
	"settled": meets_in(calendar),
	"lines": [line("fair", "The budget for next year’s street fair", "motion", ["march"])],
	"found": {},
	"uncompared": {["budget", "no-line"]},
}

# The dues.

cases["the dues in another month than the rule has"] := {
	"says": pays_in("april"),
	"settled": meets_in(calendar),
	"lines": [dues("september")],
	"found": {"dues-month": {"policies": ["our-dues", "our-year"], "says": ["april"], "months": ["september"]}},
}

cases["the dues in their month"] := {
	"says": pays_in("april"),
	"settled": meets_in(calendar),
	"lines": [dues("april")],
	"found": {},
	"compared": {"dues", "meetings"},
}

cases["the dues at the meeting before"] := {
	"says": pays_in("april"),
	"settled": meets_in(calendar),
	"lines": [dues("march")],
	"found": {},
}

cases["the dues at the first meeting after a month without one"] := {
	"says": pays_in("january"),
	"settled": meets_in(season),
	"lines": [dues("march")],
	"found": {},
}

cases["the dues well after a month without a meeting"] := {
	"says": pays_in("january"),
	"settled": meets_in(season),
	"lines": [dues("june")],
	"found": {"dues-month": {"says": ["january"], "months": ["june"]}},
}

cases["dues renewed in time, with one meeting a year"] := {
	"says": pays_in("january"),
	"settled": meets_in(["january"]),
	"lines": [dues("january")],
	"found": {},
}

cases["dues in parts, which are in no month alone"] := {
	"says": {"said": {on_dues: {"policy": "our-dues", "months": []}}},
	"settled": meets_in(calendar),
	"lines": [dues("september")],
	"found": {},
	"uncompared": {["dues", "unread"]},
}

cases["the dues, and nobody says when the members meet"] := {
	"says": pays_in("january"),
	"lines": [dues("june")],
	"found": {},
	"compared": set(),
	"uncompared": {["dues", "no-months"], ["meetings", "no-months"]},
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
	"compared": set(),
}

cases["work for a committee is wanted before its month"] := {
	"says": elects_in("may"),
	"settled": meets_in(season),
	"lines": [line("gutters", "Cleaning the gutters", "task", ["november"])],
	"found": {},
	"uncompared": {["year", "no-line"]},
}

cases["nobody says when they meet"] := {
	"lines": [report(quarters)],
	"found": {},
	"compared": set(),
	"uncompared": {["meetings", "no-months"]},
}

painting := with_these(line("painting", "What to paint", "discussion", ["december"]), {"body": "committee:repairs"})

cases["a committee that does not meet then, by its own record"] := {
	"lines": [painting],
	"found": {"nobody-meets": {"policies": ["our-year"], "months": ["december"]}},
	"compared": {"meetings"},
	"uncompared": set(),
}

cases["the same, noted from this"] := {
	"lines": [painting],
	"noted": [{
		"id": "nobody-meets", "in": "our-year",
		"routine": "painting", "line": "painting", "months": ["december"],
	}],
	"found": {},
}

cases["the same, with another line of that policy noted"] := {
	"lines": [painting],
	"noted": [{
		"id": "nobody-meets", "in": "our-year",
		"routine": "gutters", "line": "gutters", "months": ["december"],
	}],
	"found": {"nobody-meets": {"months": ["december"]}},
}

# What another body has because the members don't meet.

cases["the members meet then after all"] := {
	"settled": meets_in(calendar),
	"lines": [away(["january"])],
	"found": {"met-after-all": {"policies": ["our-year", "our-meetings"], "body": "executive", "months": ["january"]}},
}

cases["the members don't meet then"] := {
	"settled": meets_in(season),
	"lines": [away(["january"])],
	"found": {},
}

cases["what the members have again, where nobody says when the other body meets"] := {
	"settled": meets_in(calendar),
	"lines": [away(["january"])],
	"found": {"met-after-all": {}},
	"compared": {"meetings"},
}

cases["what was left with the other body is its own"] := {
	"settled": meets_in(calendar),
	"lines": [object.remove(away(["january"]), ["for"])],
	"found": {},
}

# The reports an organization above asks for.

asked_for_in(months) := {"kind": "parent", "reports": {"months": months}}

cases["a report asked for in a month without one"] := {
	"lines": [report(["march", "june", "september", "december"])],
	"above": asked_for_in(["january", "june"]),
	"found": {"report-not-asked-month": {
		"of": {"id": "sponsor", "name": "The Sponsor"}, "policies": ["our-year"],
		"says": ["january"],
	}},
}

cases["the same, noted of whoever asks for it"] := {
	"lines": [report(["march", "june", "september", "december"])],
	"above": asked_for_in(["january", "june"]),
	"noted": [{
		"id": "report-not-asked-month", "in": "our-year",
		"routine": "money", "line": "money", "of": "sponsor",
		"says": ["january"], "months": ["march", "june", "september", "december"],
	}],
	"found": {},
}

cases["the same, noted of another who asks for it"] := {
	"lines": [report(["march", "june", "september", "december"])],
	"above": asked_for_in(["january", "june"]),
	"noted": [{
		"id": "report-not-asked-month", "in": "our-year",
		"routine": "money", "line": "money", "of": "council",
		"says": ["january"], "months": ["march", "june", "september", "december"],
	}],
	"found": {"report-not-asked-month": {}},
}

cases["a report in each month it is asked for, whoever has it"] := {
	"settled": meets_in(season),
	"lines": [report(["april", "july", "october"]), away(["january"])],
	"above": asked_for_in(quarters),
	"found": {},
	"compared": {"reports", "meetings"},
}

cases["reports are asked for, and nothing in the year says that it is one"] := {
	"settled": meets_in(calendar),
	"lines": [line("money", "The treasurer’s report", "report", ["march"])],
	"above": asked_for_in(quarters),
	"found": {},
	"uncompared": {["reports", "no-line"]},
}

cases["reports in the year, and an organization above that names no month for them"] := {
	"settled": meets_in(calendar),
	"lines": [report(quarters)],
	"above": {"kind": "parent"},
	"found": {},
	"compared": {"meetings"},
	"uncompared": {["reports", "no-rule"]},
}

cases["no reports in the year, and an organization above that names no month for them"] := {
	"settled": meets_in(calendar),
	"lines": [line("fair", "The street fair", "discussion", ["march"])],
	"above": {"kind": "parent"},
	"found": {},
	"uncompared": set(),
}

cases["an organization above, whose documents nobody has here"] := {
	"says": {"not_here": ["sponsor"]},
	"settled": meets_in(calendar),
	"lines": [report(["june", "december"])],
	"above": {"kind": "parent"},
	"found": {},
	"uncompared": {["reports", "not-here"]},
}

cases["an organization that is no parent asks for nothing"] := {
	"settled": meets_in(calendar),
	"lines": [report(["june", "december"])],
	"above": {"kind": "standard", "reports": {"months": quarters}},
	"found": {},
	"uncompared": set(),
}

cases["a year with nothing in it"] := {
	"says": elects_in("may"),
	"lines": [],
	"above": asked_for_in(quarters),
	"found": {},
	"compared": set(),
	"uncompared": {["year", "no-line"]},
}
