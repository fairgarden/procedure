# METADATA
# title: Whether a routine is due
# description: >-
#   The standard policy operations.fairgarden.org/policies/routines, as
#   procedure answers it for any organization: from the schedules its policies
#   settle. Asked with the routine, by its id, the days since it was last done,
#   and the month, it answers whether it is due, not due yet, overdue, or out of
#   season; with who sees that it is done, who asks somebody to do it each time,
#   and the procedures that say how. An organization's own documents say first,
#   then those of each it follows.
package org.fairgarden.operations.policies.routines

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.policies.organizations
import rego.v1

# The routine asked about, wherever the documents set it: how near they are, its namespace and policy, and its schedule.
# A way to pay the dues is a schedule as well, and no routine: nobody does it.
known contains [rank, namespace, policy, schedule] if {
	some namespace, policy
	schedule := documents.terms[namespace][policy][input.facts.routine]
	is_number(schedule.every)
	not [namespace, policy] in documents.ways_to_pay
	schedule.unit in {"day", "week", "month", "year"}
	rank := organizations.rank[namespace]
}

# From the nearest documents that set it.
routine := sort(known)[0]

# A month as thirty days, a year as 365.
days := {"day": 1, "week": 7, "month": 30, "year": 365}

interval := routine[3].every * days[routine[3].unit]

# The months it is done in, where it is done in some only.
months := object.get(routine[3], "months", [])

# What it was told, each in a form it can use. Through rules:
# `not is_number(…)` of a fact never sent is undefined, never true.
told_routine if is_string(input.facts.routine)

told_days if is_number(input.facts["days-since"])

told_month if is_string(input.facts.month)

# What is missing to say.
missing contains "routine" if not told_routine

missing contains "days-since" if not told_days

missing contains "month" if {
	count(months) > 0
	not told_month
}

default status := "not-yet"

status := "out-of-season" if {
	count(months) > 0
	not input.facts.month in months
} else := "overdue" if {
	input.facts["days-since"] > interval
} else := "due" if {
	input.facts["days-since"] >= interval
}

labels := {"out-of-season": "out of season", "overdue": "overdue", "due": "due today", "not-yet": "not due yet"}

# Who sees that it is done, as the policy that sets it says.
default responsible := {}

responsible := {"responsible": answer} if {
	answer := documents.responsibilities[routine[1]].policies[routine[2]][input.facts.routine]
}

# Who asks somebody to do it each time: whoever a procedure that carries it
# out says, or the head of the committee that sees it done.
asking contains object.remove(task, ["assigns"]) if {
	some kind in ["committees", "procedures"]
	some record in documents.responsibilities[routine[1]][kind]
	some task in record
	task.assigns == input.facts.routine
}

default assigned := {}

assigned := {"assigns": sort(asking)[0]} if count(asking) > 0

# The procedures that say how, in the same documents.
procedures contains procedure if {
	some procedure, carried in documents.carries_out[routine[1]]
	carried.policy == routine[2]
	carried.term == input.facts.routine
}

# Its outcome is a status, with more beside it, which no other policy's
# answer is put together with: procedure alone answers this standard, and
# the build refuses anything else that says it does.

# METADATA
# title: Whether a routine is due
# description: >-
#   Whether something done again and again is due, not yet due, overdue, or
#   out of season; with the procedures that say how it is done, who sees that
#   it is done, and who asks somebody to do it.
# entrypoint: true
# custom:
#   kind: choice
#   standard: "operations.fairgarden.org/policies/routines"
default decision := {"outcome": null, "label": null, "missing": ["routine"]}

decision := {"outcome": null, "label": null, "missing": sort(missing)} if {
	count(missing) > 0
	routine
}

decision := object.union_n([answer, responsible, assigned]) if {
	routine
	count(missing) == 0
	answer := {"outcome": status, "label": labels[status], "missing": [], "procedures": sort(procedures)}
}
