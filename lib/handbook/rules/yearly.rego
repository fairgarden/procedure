# METADATA
# title: What the year brings before a meeting, and what each of it is about
# description: >-
#   Every line of an agenda that an organization's own policies bring to a
#   meeting by themselves; and those that are about something that another
#   policy says something of as well, as the officers' election. What a line is
#   about is the standard that it says it is `about`, and never what anybody
#   calls it. For the checks alone, which hold each against the rest:
#   `consistent.rego`, and `compared.rego`, which says what they could not.
#
#   What each policy says of those things comes as `input`, by the standard that
#   it fills: see `subjects.ts`. A line is held against the one that fills the
#   very standard it is about, and against no other.
package org.fairgarden.authorities.yearly

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.meeting
import data.org.fairgarden.authorities.policies.organizations
import rego.v1

calendar := meeting.calendar

# The standard on the officers' election. An election that is about `elections`
# can be of anybody, as a board's directors, and neither says anything of the other.
of_the_officers := "meetings.fairgarden.org/policies/officer-elections"

# In some months: work for a committee is wanted at a meeting before its month, whenever that is.
brought[namespace] contains [policy, line] if {
	some namespace in organizations.own
	some policy, agenda in documents.agendas[namespace]
	some line in agenda.lines
	line.as != "task"
	line.months
}

# What is about each of those things: the election itself, and not what is talked about before it.
about[namespace][subject] contains [policy, line] if {
	some namespace, lines in brought
	some [policy, line] in lines
	some subject, standards in input.subjects
	line.about in standards
	is_it(subject, line)
}

is_it("election", line) if line.as == "election"

is_it("nominations", line) if line.as == "nominations"

is_it("budget", line) if line.as == "motion"

is_it("reports", line) if line.as == "report"

is_it("dues", line) if line.unit == "year"

# What comes before a body in some months of the year: what is in every month is at each meeting there is.
in_some_months[namespace] contains [policy, line] if {
	some namespace, lines in brought
	some [policy, line] in lines
	line.unit in {"month", "year"}
	count(line.months) < count(calendar)
}

# Whether the policy that fills a standard says in which month it is.
names_a_month(standard) if count(input.said[standard].months) > 0

# The elections in the year that are the officers'.
officers_elections[namespace] contains [policy, line] if {
	some namespace, subjects in about
	some [policy, line] in subjects.election
	line.about == of_the_officers
}

# Where somebody else is elected in the year.
elects_others contains namespace if {
	some namespace, subjects in about
	some [_, line] in subjects.election
	line.about != of_the_officers
}

# Where the rule on the officers' election says when people are nominated, in
# its usual words: no rule on nominations names a month of its own, and nobody
# else is elected in the year, whom they could be for.
nominated_by_the_election contains namespace if {
	input.usual_nominations
	count(input.said[of_the_officers].months) == 1
	every standard in input.subjects.nominations {
		not names_a_month(standard)
	}
	some namespace, _ in brought
	not namespace in elects_others
}

# The organizations it is a part of, and those of them that want a report on the money by a date.
parents[namespace] contains origin if {
	some namespace in organizations.own
	some origin in data.handbook[namespace].organization.origins
	origin.kind == "parent"
}

asking_for_reports[namespace] contains origin if {
	some namespace, origins in parents
	some origin in origins
	origin.reports
}
