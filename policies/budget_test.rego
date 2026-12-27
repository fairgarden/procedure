package org.fairgarden.finances.policies["budget-spending_test"]

import data.org.fairgarden.finances.budgets
import data.org.fairgarden.finances.facts.budget as told
import data.org.fairgarden.finances.policies["budget-spending"] as budget_spending
import rego.v1

# A garden's budget for the year from May 1, 2025: dues coming in, the spring
# fair given to its Events Committee, tools to its Treasurer, the plant sale
# to a task force, and seeds given to nobody. And the budget before it, still
# kept, whose spring fair had less.
this_year := {
	"terms": {
		"fiscal-year": {"starts": "2025-05-01", "ends": "2026-04-30"},
		"dues": {"amount": 600, "flow": "income", "reason": "What members pay each year."},
		"spring-fair": {
			"amount": 400, "flow": "expense", "category": "Events",
			"spent-by": "the Events Committee", "reason": "The fair.",
		},
		"tools": {
			"amount": 250, "flow": "expense", "category": "Upkeep",
			"spent-by": "the Treasurer", "reason": "Repairs.",
		},
		"plant-sale": {
			"amount": 100, "flow": "expense", "category": "Events",
			"spent-by": "the Plant Sale Task Force", "reason": "Pots.",
		},
		"seeds": {"amount": 300, "flow": "expense", "category": "Growing", "reason": "Seeds and soil."},
	},
	"responsibilities": {
		"spending-spring-fair-2025": {
			"says": "Spends the spring fair, up to what The budget for 2025–26 gives",
			"outcome": "events",
			"label": "the Events Committee",
			"authority": "committee:events",
			"spends": "spring-fair",
			"budget": "the-budget",
		},
		"spending-tools-2025": {
			"says": "Spends tools, up to what The budget for 2025–26 gives",
			"outcome": "treasurer",
			"label": "the Treasurer",
			"authority": "position:treasurer",
			"spends": "tools",
			"budget": "the-budget",
		},
	},
}

last_year := {"terms": {
	"fiscal-year": {"starts": "2024-05-01", "ends": "2025-04-30"},
	"spring-fair": {"amount": 200, "flow": "expense", "category": "Events", "reason": "A smaller fair."},
}}

handbook := {"garden": {
	"organization": {"time_zone": "America/New_York"},
	"policies": {"the-budget": this_year, "the-previous-budget": last_year},
	"committees": {"events": {"responsibilities": {"approving-spring-fair-2025": {
		"says": "Approves what is spent on the spring fair, from The budget for 2025–26",
		"outcome": "events-committee-head",
		"label": "the Events Committee Head",
		"authority": "position:events-committee-head",
		"approves": "spring-fair",
		"budget": "the-budget",
	}}}},
}}

# The members' own rule on spending, as a service would find it.
members_rule := {"outcome": "members", "label": "the members at a meeting", "missing": []}

# Noon on July 1, 2025, and on March 1, 2025.
in_july := 1751385600000000000

in_march := 1740844800000000000

test_within_a_line_given_to_a_committee if {
	answer := budget_spending.decision with data.handbook as handbook
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": {"budget-line": "spring-fair", "expense-cost": 100, "spent-on-line": 300}}
		with time.now_ns as in_july
	answer.outcome == "within"
	answer.approves.authority == "position:events-committee-head"
}

test_the_budget_before_until_the_new_year if {
	asked := {"budget-line": "spring-fair", "expense-cost": 100, "spent-on-line": 150}
	before := budget_spending.decision with data.handbook as handbook
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": asked}
		with time.now_ns as in_march
	before.outcome == "over"
	last_year := budget_spending.decision with data.handbook as handbook
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": object.union(asked, {"fiscal-year": 2024})}
		with time.now_ns as in_july
	last_year.outcome == "over"
	this_year := budget_spending.decision with data.handbook as handbook
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": object.union(asked, {"fiscal-year": 2025})}
		with time.now_ns as in_july
	this_year.outcome == "within"
}

test_within_a_line_given_to_a_position if {
	answer := budget_spending.decision with data.handbook as handbook
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": {"budget-line": "tools", "expense-cost": 50, "spent-on-line": 0}}
		with time.now_ns as in_july
	answer.approves.authority == "position:treasurer"
}

test_over_what_is_left_to_the_cent if {
	within := budget_spending.decision with data.handbook as handbook
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": {"budget-line": "spring-fair", "expense-cost": 100.01, "spent-on-line": 299.99}}
		with time.now_ns as in_july
	within.outcome == "within"
	over := budget_spending.decision with data.handbook as handbook
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": {"budget-line": "spring-fair", "expense-cost": 100.02, "spent-on-line": 299.99}}
		with time.now_ns as in_july
	over.outcome == "over"
	over.approves.outcome == "members"
}

test_a_task_force_until_it_has_reported if {
	plant_sale := {"budget-line": "plant-sale", "expense-cost": 20, "spent-on-line": 0}
	before := budget_spending.decision with data.handbook as handbook
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": plant_sale}
		with time.now_ns as in_july
	before.approves == {"label": "the Plant Sale Task Force"}
	after := budget_spending.decision with data.handbook as handbook
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": object.union(plant_sale, {"spender-done": true})}
		with time.now_ns as in_july
	after.approves.outcome == "members"
}

test_a_line_given_to_nobody_and_none if {
	nobody := budget_spending.decision with data.handbook as handbook
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": {"budget-line": "seeds", "expense-cost": 20, "spent-on-line": 0}}
		with time.now_ns as in_july
	nobody.approves.outcome == "members"
	none := budget_spending.decision with data.handbook as handbook
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": {"budget-line": "a-new-shed", "expense-cost": 20}}
		with time.now_ns as in_july
	none.outcome == "not-in-budget"
	none.missing == []
}

test_what_is_missing if {
	spent := budget_spending.decision with data.handbook as handbook
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": {"budget-line": "seeds", "expense-cost": 20}}
		with time.now_ns as in_july
	spent.missing == ["spent-on-line"]
	nothing := budget_spending.decision with data.handbook as handbook
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": {}}
		with time.now_ns as in_july
	nothing.missing == ["budget-line", "expense-cost"]
}

test_two_lines_for_the_same_amount_are_two if {
	twice := {"garden": {"organization": {}, "policies": {"the-budget": {"terms": {
		"fiscal-year": {"starts": "2025-01-01", "ends": "2025-12-31"},
		"grants": {"amount": 8000, "flow": "income"},
		"donations": {"amount": 8000, "flow": "income"},
	}}}}}
	budgets.totals["the-budget"].income == 16000 with data.handbook as twice
}

# The fiscal year, as the furthest documents that say when it starts have it.
from_may := {"statement": "", "terms": {"starts-in": "may", "starts-on": 1}}

test_its_parts_and_its_year if {
	told.known["has-every-part"] with data.handbook as handbook
	told.known["covers-the-fiscal-year"] with data.handbook as handbook
		with data.org.fairgarden.finances.policies["fiscal-year"].decision as from_may
	from_july := {"statement": "", "terms": {"starts-in": "july", "starts-on": 1}}
	not told.known["covers-the-fiscal-year"] with data.handbook as handbook
		with data.org.fairgarden.finances.policies["fiscal-year"].decision as from_july
}

test_a_fiscal_year_in_words_alone_says_nothing_of_the_year if {
	every terms in [{}, {"starts-in": "may"}, {"starts-on": 1}] {
		known := told.known with data.handbook as handbook
			with data.org.fairgarden.finances.policies["fiscal-year"].decision as {"statement": "", "terms": terms}
		known["has-every-part"]
		not "covers-the-fiscal-year" in object.keys(known)
	}
}

test_what_it_does_not_say_for_itself if {
	seeds_alone := {"the-budget": {"terms": {
		"fiscal-year": {"starts": "2025-05-01", "ends": "2026-04-30"},
		"seeds": {"amount": 300, "flow": "expense"},
	}}}
	not told.known["has-every-part"] with data.handbook as {"garden": {"organization": {}, "policies": seeds_alone}}
	none := {"garden": {"organization": {}, "policies": {}}}
	not "has-every-part" in object.keys(told.known) with data.handbook as none
	not "covers-the-fiscal-year" in object.keys(told.known) with data.handbook as none
		with data.org.fairgarden.finances.policies["fiscal-year"].decision as from_may
	not "covers-the-fiscal-year" in object.keys(told.known) with data.handbook as handbook
}

test_two_budgets_for_one_year_are_one_answer if {
	overlapping := {"garden": {"organization": {}, "policies": {
		"the-budget": {"terms": {
			"fiscal-year": {"starts": "2025-07-01", "ends": "2026-06-30"},
			"fair": {"amount": 100, "flow": "expense"},
		}},
		"the-previous-budget": {"terms": {
			"fiscal-year": {"starts": "2025-01-01", "ends": "2025-12-31"},
			"fair": {"amount": 50, "flow": "expense"},
		}},
	}}}
	answer := budget_spending.decision with data.handbook as overlapping
		with data.org.fairgarden.finances.policies["spending-approval"].decision as members_rule
		with input as {"facts": {"budget-line": "fair", "expense-cost": 80, "spent-on-line": 0, "fiscal-year": 2025}}
		with time.now_ns as in_july
	answer.outcome == "within"
	budgets.current == "the-budget" with data.handbook as overlapping with time.now_ns as in_july
	budgets.newest == "the-budget" with data.handbook as overlapping
}
