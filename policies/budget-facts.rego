# METADATA
# title: What the budget says for itself
# description: >-
#   Facts of the standard finances.fairgarden.org/policies/budget that an
#   organization's newest budget answers by itself, where its documents keep
#   one: so a service need not tell them. Whatever it is told says otherwise.
#   Each is in `known`, by the fact's id.
package org.fairgarden.finances.facts.budget

import data.org.fairgarden.finances.budgets
import rego.v1

# It has projected income, expenses by category, the surplus or deficit,
# which follows from those, and the reasons.
known["has-every-part"] if count(budgets.parts[budgets.newest]) == 3

known["has-every-part"] := false if count(budgets.parts[budgets.newest]) < 3

# It starts on the day the fiscal year does, as the furthest documents that
# say when that is have it, and ends the day before, a year on.
known["covers-the-fiscal-year"] if {
	budgets.fiscal_year_starts
	budgets.newest in budgets.whole_years
}

known["covers-the-fiscal-year"] := false if {
	budgets.fiscal_year_starts
	budgets.newest
	not budgets.newest in budgets.whole_years
}
