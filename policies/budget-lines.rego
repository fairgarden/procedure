# METADATA
# title: The budgets
# description: >-
#   The budgets an organization's own documents keep, each by its policy: the
#   fiscal year it is for and its lines. The newest is the one adopted last,
#   for the coming year or this one; the current one is in effect today. What
#   comes in, less what goes out, is a budget's surplus, or its deficit where
#   that is less than nothing.
package org.fairgarden.finances.budgets

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.policies.organizations
import data.org.fairgarden.finances.policies["fiscal-year"] as fiscal_year
import rego.v1

# Each budget: its namespace, the first and the last day of its fiscal year,
# and its lines by id. Two lines for the same amount are two lines.
kept[policy] := {"namespace": namespace, "starts": year.starts, "ends": year.ends, "lines": lines} if {
	some namespace in organizations.own
	some policy, terms in documents.terms[namespace]
	some year in terms
	is_string(year.starts)
	is_string(year.ends)
	lines := {id: line |
		some id, line in terms
		line.flow in {"income", "expense"}
		is_number(line.amount)
	}
	count(lines) > 0
}

# The newest, adopted last: the one whose year starts last. Of two that
# start the same day, which the checks refuse, the last by its id, so that
# there is always one answer.
newest := max({[budget.starts, policy] | some policy, budget in kept})[1]

# Today, where the organization is.
default time_zone := "UTC"

time_zone := zone if {
	some namespace in organizations.own
	zone := data.handbook[namespace].organization.time_zone
	is_string(zone)
}

today := sprintf("%04d-%02d-%02d", time.date([time.now_ns(), time_zone]))

# The one in effect today, where there is one: of two whose years overlap,
# which the checks refuse, the one that starts last.
current := max({[budget.starts, policy] |
	some policy, budget in kept
	budget.starts <= today
	today <= budget.ends
})[1]

# What a budget expects to come in, to go out, and what is left over.
totals[policy] := {"income": income, "expenses": expenses, "balance": income - expenses} if {
	some policy, budget in kept
	income := sum([line.amount | some line in budget.lines; line.flow == "income"])
	expenses := sum([line.amount | some line in budget.lines; line.flow == "expense"])
}

# The parts a budget is asked for that it has: income it expects, its
# expenses by category, and the reason for each line.
parts[policy] := {part |
	some part, has in {
		"income": policy in earning,
		"expenses by category": policy in (spending - uncategorized),
		"reasons": policy in (object.keys(kept) - unexplained),
	}
	has
} if {
	some policy, _ in kept
}

earning contains policy if {
	some policy, budget in kept
	some line in budget.lines
	line.flow == "income"
}

spending contains policy if {
	some policy, budget in kept
	some line in budget.lines
	line.flow == "expense"
}

uncategorized contains policy if {
	some policy, budget in kept
	some line in budget.lines
	line.flow == "expense"
	not is_string(line.category)
}

unexplained contains policy if {
	some policy, budget in kept
	some line in budget.lines
	not is_string(line.reason)
}

# When the fiscal year starts, as `MM-DD`, as the furthest documents that say
# so have it: the standard finances.fairgarden.org/policies/fiscal-year.
# Not at all, where theirs say it in words alone.
fiscal_year_starts := sprintf("%02d-%02d", [month + 1, day]) if {
	starts_in := object.get(fiscal_year.decision, ["terms", "starts-in"], null)
	day := object.get(fiscal_year.decision, ["terms", "starts-on"], null)
	is_number(day)
	some month, name in months
	name == starts_in
}

months := [
	"january", "february", "march", "april", "may", "june",
	"july", "august", "september", "october", "november", "december",
]

# The budgets whose year starts when the fiscal year does: each ends the day
# before a year on, so it is a whole fiscal year.
whole_years contains policy if {
	some policy, budget in kept
	substring(budget.starts, 5, 5) == fiscal_year_starts
}
