# METADATA
# title: What comes before a meeting by itself
# description: >-
#   The standard policy meetings.fairgarden.org/policies/recurring-business, as
#   procedure answers it for any organization: from the routines its own
#   documents set, and what each of them says it brings to a meeting. Asked with
#   whose meeting it is, `body`, and the month, it answers what comes up in it: a
#   motion, a report, an election, nominations, or something to talk about; who
#   brings it; and the policy it is set in. Without a month, the whole year.
#   And whether that body meets in that month at all, where the documents say in
#   which months it does.
#
#   Work for a committee, a `task`, is in the answer for the whole year alone:
#   its months are when it is done, so it is wanted at a meeting before them. It
#   is for whoever sends it there, until the documents have given it to that
#   committee themselves: then it is that committee's own, and `standing`.
#
#   What a parent brings before its own members is not in it.
package org.fairgarden.meetings.policies["recurring-business"]

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.meeting
import rego.v1

# What it was told, in a form it can use. Through rules: `not is_string(…)` of a
# fact never sent is undefined, never true.
told_body if is_string(input.facts.body)

asks_a_month if "month" in object.keys(input.facts)

told_month if input.facts.month in meeting.calendar

missing contains "body" if not told_body

missing contains "month" if {
	asks_a_month
	not told_month
}

# Whose documents have such a body.
of_whom := sort({namespace | some [namespace, body] in meeting.bodies; body == input.facts.body})[0]

# Everything that comes before it by itself, by the policy that it is set in and
# its place there.
brought contains [policy, place, described] if {
	some policy, agenda in documents.agendas[of_whom]
	some place, line in agenda.lines
	comes_before_it(line)
	described := object.union(
		object.remove(line, ["body"]),
		{"policy": {"id": policy, "title": agenda.title, "path": $"/policies/{policy}"}},
	)
}

comes_before_it(line) if {
	line.as != "task"
	line.body == input.facts.body
	in_that_month(line)
}

# Work to send to a committee, whichever that is.
comes_before_it(line) if {
	line.as == "task"
	line.body == input.facts.body
	not line.standing
	not asks_a_month
}

# And what is that committee's own already.
comes_before_it(line) if {
	line.as == "task"
	line.to == input.facts.body
	line.standing
	not asks_a_month
}

in_that_month(_) if not asks_a_month

in_that_month(line) if input.facts.month in line.months

# The months it meets in, where the documents say.
months := meeting.months_met[of_whom][input.facts.body]

default known := false

known if months

# Where nobody says, it may meet in any of them.
default meets := true

meets := false if {
	known
	not input.facts.month in months
}

# METADATA
# title: What comes before a meeting by itself
# description: >-
#   What the year puts before a body's meeting in a month, or in all of them,
#   by the routines in the documents; and whether it meets in that month.
# entrypoint: true
# custom:
#   kind: statement
#   terms:
#     - body
#     - known
#     - meets
#     - months
#     - business
#   standard: "meetings.fairgarden.org/policies/recurring-business"
decision := {"statement": statement, "terms": {}, "missing": sort(missing)} if count(missing) > 0

decision := {"statement": statement, "terms": terms, "missing": []} if {
	count(missing) == 0
	terms := object.union_n([
		{"body": input.facts.body, "known": known, "business": [described | some [_, _, described] in sort(brought)]},
		{"meets": meets | asks_a_month},
		{"months": months | known},
	])
	of_whom
}

statement := "What comes before a meeting by itself, by the routines in the documents."
