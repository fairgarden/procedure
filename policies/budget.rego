# METADATA
# title: Spending from the budget
# description: >-
#   The standard policy finances.fairgarden.org/policies/budget-spending, as
#   procedure answers it for any organization: from the lines of the budget its
#   members adopted for the fiscal year, the one in effect today where it is
#   not told which. Asked with the line, the cost, and what has been spent
#   from the line already, it answers whether the cost is within what is left,
#   over it, or not in the budget; and who approves it. Within a line given to
#   somebody to spend, they do: for a committee, as a rule of its own says, or
#   else its head; for a task force, until it has reported. Otherwise the
#   members' own rule on spending says who does.
package org.fairgarden.finances.policies["budget-spending"]

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.finances.budgets
import rego.v1

# The budget it is asked about: the fiscal year's it is told, or else the one
# in effect today, or else the only one there is.
told_year if is_number(input.facts["fiscal-year"])

# By the year it starts in; of two that start in one year, which the checks
# refuse, the one that starts last.
chosen := max({[budget.starts, policy] |
	some policy, budget in budgets.kept
	to_number(substring(budget.starts, 0, 4)) == input.facts["fiscal-year"]
})[1] if told_year

chosen := budgets.current if not told_year

chosen := policy if {
	not told_year
	not budgets.current
	count(budgets.kept) == 1
	some policy, _ in budgets.kept
}

budget := budgets.kept[chosen]

line := budget.lines[input.facts["budget-line"]] if budget.lines[input.facts["budget-line"]].flow == "expense"

# What it was told, each in a form it can use. Through rules:
# `not is_number(…)` of a fact never sent is undefined, never true.
told_line if is_string(input.facts["budget-line"])

told_cost if is_number(input.facts["expense-cost"])

told_spent if is_number(input.facts["spent-on-line"])

missing contains "budget-line" if not told_line

missing contains "expense-cost" if not told_cost

missing contains "spent-on-line" if {
	line
	not told_spent
}

# Which year's, where more than one could be and none is in effect today.
missing contains "fiscal-year" if {
	not told_year
	not chosen
	count(budgets.kept) > 1
}

default status := "not-in-budget"

status := "within" if {
	line

	# In hundredths, so that $400 less $299.99 is $100.01 exactly.
	round(input.facts["spent-on-line"] * 100) + round(input.facts["expense-cost"] * 100) <= round(line.amount * 100)
}

status := "over" if {
	line
	round(input.facts["spent-on-line"] * 100) + round(input.facts["expense-cost"] * 100) > round(line.amount * 100)
}

labels := {"within": "within the budget", "over": "more than is left of the line", "not-in-budget": "not in the budget"}

# Whoever the line is given to, as people: a committee's own rule on what it
# spends, or its head; or else whoever it is given to.
delegates contains [0, object.remove(task, ["approves", "budget"])] if {
	some kind in ["committees", "policies"]
	some record in documents.responsibilities[budget.namespace][kind]
	some task in record
	task.approves == input.facts["budget-line"]
	task.budget == chosen
}

delegates contains [1, object.remove(task, ["spends", "budget"])] if {
	some task in documents.responsibilities[budget.namespace].policies[chosen]
	task.spends == input.facts["budget-line"]
}

# Somebody who is no role here, as a task force, by name.
delegates contains [2, {"label": line["spent-by"]}] if is_string(line["spent-by"])

# A task force's line goes back to the members' own rule once it has reported.
given if {
	count(delegates) > 0
	not input.facts["spender-done"] == true
}

# Who approves it otherwise: the members' own rule on spending, told whether it is in the budget.
by_the_rule := object.remove(answer, ["missing"]) if {
	# regal ignore:with-outside-test-context
	answer := data.org.fairgarden.finances.policies["spending-approval"].decision with input as {"facts": {
		"expense-cost": input.facts["expense-cost"],
		"in-budget": status == "within",
	}}
	answer.outcome != null
}

default approval := {}

approval := {"approves": sort(delegates)[0][1]} if {
	status == "within"
	given
}

approval := {"approves": by_the_rule} if {
	not status == "within"
	by_the_rule
}

approval := {"approves": by_the_rule} if {
	status == "within"
	not given
	by_the_rule
}

# Its outcome is a status, with more beside it, which no other policy's
# answer is put together with: procedure alone answers this standard, and
# the build refuses anything else that says it does.

# METADATA
# title: Spending from the budget
# description: >-
#   Whether an expense is within what is left of its line of the budget, over
#   it, or not in the budget at all; and who approves it.
# entrypoint: true
# custom:
#   kind: choice
#   standard: "finances.fairgarden.org/policies/budget-spending"
default decision := {"outcome": null, "label": null, "missing": ["budget-line"]}

decision := {"outcome": null, "label": null, "missing": sort(missing)} if count(missing) > 0

decision := object.union({"outcome": status, "label": labels[status], "missing": []}, approval) if count(missing) == 0
