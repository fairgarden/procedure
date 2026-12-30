# METADATA
# title: What the year was held against, and what it could not be
# description: >-
#   Beside what does not go together (`consistent.rego`), what was held against
#   something at all, whether or not anything was found; and what could not be,
#   with why. A policy can name no month that a program reads, or nothing in the
#   year can say that it is the officers' election: then nobody has looked, and
#   whoever shows this says so. Of what neither side says anything of, there is
#   nothing to say either.
package org.fairgarden.authorities.compared

import data.org.fairgarden.authorities.meeting
import data.org.fairgarden.authorities.policies.organizations
import data.org.fairgarden.authorities.yearly
import rego.v1

# What was, by what it is about.
looked_at[namespace] contains subject if {
	some subject in ["election", "nominations"]
	some namespace, subjects in yearly.about
	some [_, line] in subjects[subject]
	yearly.names_a_month(line.about)
}

# Whether the dues are renewed in time goes by when there is a meeting.
looked_at[namespace] contains "dues" if {
	some namespace, subjects in yearly.about
	some [_, line] in subjects.dues
	yearly.names_a_month(line.about)
	meeting.months_met[namespace][line.body]
}

looked_at[namespace] contains "nominations" if {
	some namespace in yearly.nominated_by_the_election
	some [_, line] in yearly.about[namespace].nominations
	meeting.months_met[namespace][line.body]
}

looked_at[namespace] contains "nominations" if {
	some namespace, subjects in yearly.about
	subjects.nominations
	subjects.election
}

looked_at[namespace] contains "term" if {
	input.term.years
	some namespace, _ in yearly.officers_elections
}

looked_at[namespace] contains "budget" if {
	input.year
	some namespace, subjects in yearly.about
	subjects.budget
}

looked_at[namespace] contains "reports" if {
	some namespace, _ in yearly.asking_for_reports
	yearly.about[namespace].reports
}

looked_at[namespace] contains "meetings" if {
	some namespace, lines in yearly.in_some_months
	some [_, line] in lines
	meeting.months_met[namespace][line.body]
}

looked_at[namespace] contains "bylaws" if {
	input.bylaws
	some namespace in organizations.own
}

# What another body has for the members only while they don't meet goes by when they do.
looked_at[namespace] contains "meetings" if {
	some namespace, lines in yearly.brought
	some [_, line] in lines
	line.for == "membership"
	meeting.months_met[namespace].membership
}

# What could not be, with each reason, the policy that it is about, and the
# standard that a line of the year would have to be about to be held against that.
uncompared[namespace] contains described if {
	some namespace, reasons in lacking
	some [subject, standard, _] in reasons
	described := {
		"about": subject,
		"standard": standard,
		"why": {why | some [its, one, why] in reasons; its == subject; one == standard},
		"policies": [policy | policy := policy_on(subject, standard)],
	}
}

# Reports on the money, by whom they are asked for.
uncompared[namespace] contains described if {
	some namespace, _ in yearly.brought
	some origin in yearly.parents[namespace]
	some why in lacking_reports(origin, object.get(yearly.about, [namespace, "reports"], set()))
	described := object.union(
		{
			"about": "reports", "standard": input.subjects.reports[0], "why": {why},
			"policies": [], "of": {"id": origin.id, "name": origin.name},
		},
		{"says": origin.reports.months | why == "no-line"},
	)
}

# Each body that something comes before, where nobody says when it meets.
uncompared[namespace] contains {"about": "meetings", "why": {"no-months"}, "policies": [], "body": line.body} if {
	some namespace, lines in yearly.in_some_months
	some [_, line] in lines
	not meeting.months_met[namespace][line.body]
}

# With nothing that comes before a meeting by itself, there is no year to hold anything against.
uncompared[namespace] contains {"about": "year", "why": {"no-line"}, "policies": []} if {
	some namespace in organizations.own
	not yearly.brought[namespace]
}

policy_on("term", _) := input.term.policy

policy_on(subject, standard) := input.said[standard].policy if subject != "term"

# The standards that each of these is compared by: those that the lines on it
# are about; and, where there is no line, the first that a policy fills.
goes_by[namespace] contains [subject, line.about] if {
	some namespace, subjects in yearly.about
	some subject in ["election", "nominations", "dues"]
	some [_, line] in subjects[subject]
}

goes_by[namespace] contains [subject, filled[0]] if {
	some namespace, _ in yearly.brought
	some subject in ["election", "nominations", "dues"]
	not yearly.about[namespace][subject]
	filled := [standard | some standard in input.subjects[subject]; input.said[standard]]
}

# A policy is about it, and names no month.
lacking[namespace] contains [subject, standard, "unread"] if {
	some namespace, pairs in goes_by
	some [subject, standard] in pairs
	input.said[standard]
	not yearly.names_a_month(standard)
	not is_said_elsewhere(subject, namespace)
}

# A policy is about it, and nothing in the year says that it is.
lacking[namespace] contains [subject, standard, "no-line"] if {
	some namespace, pairs in goes_by
	some [subject, standard] in pairs
	not yearly.about[namespace][subject]
}

# And the other way around.
lacking[namespace] contains [subject, standard, "no-rule"] if {
	some namespace, pairs in goes_by
	some [subject, standard] in pairs
	not input.said[standard]
	not is_said_elsewhere(subject, namespace)
	not is_held_against_the_election(subject, namespace)
}

# Whether it is in time goes by when they meet, which nobody says.
lacking[namespace] contains ["nominations", line.about, "no-months"] if {
	some namespace in yearly.nominated_by_the_election
	some [_, line] in yearly.about[namespace].nominations
	not meeting.months_met[namespace][line.body]
}

lacking[namespace] contains ["dues", line.about, "no-months"] if {
	some namespace, subjects in yearly.about
	some [_, line] in subjects.dues
	yearly.names_a_month(line.about)
	not meeting.months_met[namespace][line.body]
}

# How long an officer serves, which is about their election alone.
lacking[namespace] contains ["term", yearly.of_the_officers, "unread"] if {
	input.term
	not input.term.years
	some namespace, _ in yearly.brought
}

lacking[namespace] contains ["term", yearly.of_the_officers, "no-line"] if {
	input.term
	some namespace, _ in yearly.brought
	not yearly.about[namespace].election
	not elects_others(namespace)
}

lacking[namespace] contains ["term", yearly.of_the_officers, "others"] if {
	input.term
	some namespace, _ in yearly.brought
	elects_others(namespace)
}

# What the election goes by, in the year or in a policy that a line could be
# about, can be of others alone.
elects_others(namespace) if {
	some ["election", standard] in goes_by[namespace]
	standard != yearly.of_the_officers
	not yearly.officers_elections[namespace]
}

lacking[namespace] contains ["term", yearly.of_the_officers, "no-rule"] if {
	not input.term
	some namespace, _ in yearly.officers_elections
}

lacking[namespace] contains ["budget", input.subjects.budget[0], "no-line"] if {
	input.year
	some namespace, _ in yearly.brought
	not yearly.about[namespace].budget
}

lacking[namespace] contains ["budget", input.subjects.budget[0], "no-rule"] if {
	not input.year
	some namespace, subjects in yearly.about
	subjects.budget
}

is_said_elsewhere("nominations", namespace) if namespace in yearly.nominated_by_the_election

is_held_against_the_election("nominations", namespace) if yearly.about[namespace].election

# Its documents are not at hand, so nobody can tell what it asks for; or they
# ask for reports, and nothing in the year says that it is one; or there are
# some in the year, and they don't say in which months it wants them.
lacking_reports(origin, _) := {"not-here"} if origin.id in input.not_here

lacking_reports(origin, reports) := {"no-line"} if {
	not origin.id in input.not_here
	origin.reports
	count(reports) == 0
}

lacking_reports(origin, reports) := {"no-rule"} if {
	not origin.id in input.not_here
	not origin.reports
	count(reports) > 0
}
