# METADATA
# title: Whether an organization's policies agree with one another
# description: >-
#   Where two of an organization's own policies say two things that cannot both
#   be: the bylaws elect the officers in May, and what the year brings has the
#   election in January. Each finding has what kind it is, the policies it is
#   about, and what each of them says. It has no sentence: whoever shows it has
#   the words, and what can be done.
#
#   A line of an agenda is held against the policy that fills the very standard
#   it says it is `about` (`yearly.rego`), and one that says nothing of it against
#   nothing. So what was held against something, and what could not be, and why,
#   comes with what was found (`compared.rego`): nothing found is only ever said
#   of the first.
#
#   What an organization noted from a finding is not found again, for as long as
#   the facts are those that it noted, and nothing else goes with it: how many
#   there are of those is said. For procedure itself, which shows each on the
#   pages of a draft, on the home page, and in its checks: see `consistent.ts`.
package org.fairgarden.authorities.consistent

import data.org.fairgarden.authorities.compared
import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.meeting
import data.org.fairgarden.authorities.policies.organizations
import data.org.fairgarden.authorities.yearly
import rego.v1

# METADATA
# title: What does not go together, and what could not be told
# description: >-
#   By the organization whose documents they are: each finding, but for what it
#   has noted, with how many those are; what the year was held against; and what
#   it could not be, with why.
# entrypoint: true
comparison[namespace] := {
	"findings": object.get(left, namespace, set()),
	"noted": count(object.get(found, namespace, set())) - count(object.get(left, namespace, set())),
	"compared": object.get(compared.looked_at, namespace, set()),
	"uncompared": object.get(compared.uncompared, namespace, set()),
} if {
	some namespace in organizations.own
}

# What is found, and nobody has noted.
left[namespace] contains finding if {
	some namespace, findings in found
	some finding in findings
	not noted(namespace, finding)
}

# What the organization has noted from this very finding: an inconsistency that
# says it was, with the months and the numbers that it has still. One that
# somebody wrote is about whatever they say, and hides none.
noted(namespace, finding) if {
	some inconsistency in data.handbook[namespace].inconsistencies.list
	inconsistency.finding == object.union(
		object.filter(finding, ["id", "in", "routine", "line", "says", "months", "years", "every", "asked"]),
		{"of": id | id := finding.of.id},
	)
}

# Of a finding about a line of an agenda, which it is.
of_line(policy, line) := {
	"in": policy, "routine": line.routine, "line": line.id, "title": line.title, "as": line.as, "body": line.body,
}

# The policies it is about: one that is held against itself is one.
both(first, second) := [first, second] if first != second

both(first, second) := [first] if first == second

place_in_year[month] := at if some at, month in yearly.calendar

in_order(months) := [month | some month in yearly.calendar; month in months]

# How many months it is from one to another, going forward: none, from a month to itself.
from_to(first, last) := ((place_in_year[last] - place_in_year[first]) + 12) % 12

# Of the months in which somebody meets, the last before another.
last_met_before(met, month) := nearest_one[0][1] if {
	nearest_one := sort([[distance, each] |
		some each in met
		each != month
		distance := from_to(each, month)
	])
	count(nearest_one) > 0
}

# And the first after one that has none.
next_met_after(met, month) := nearest_one[0][1] if {
	not month in met
	nearest_one := sort([[from_to(month, each), each] | some each in met])
	count(nearest_one) > 0
}

# Of the months of a line, those that the rule on it doesn't have, where that names any.
against_the_rule(line) := [month | some month in line.months; not month in input.said[line.about].months] if {
	yearly.names_a_month(line.about)
}

is_against_a_rule(line) if count(against_the_rule(line)) > 0

# Nominations in a month that is neither the election's nor the one of the
# meeting before it, or a month before, where the rule on the election has them
# in its usual words.
at_no_time_for_it[namespace] contains [policy, line, wrong, meets_before] if {
	some namespace in yearly.nominated_by_the_election
	some month in input.said[yearly.of_the_officers].months
	some [policy, line] in yearly.about[namespace].nominations
	meets_before := last_met_before(meeting.months_met[namespace][line.body], month)
	wrong := [each |
		some each in line.months
		not each in {month, meets_before}
		from_to(each, month) != 1
	]
	count(wrong) > 0
}

# Every election of the year, where each is as the rule on it has it: where one
# is not, that is found, and is what is to be put right first.
elections[namespace] := {
	"months": in_order({month | some [_, line] in lines; some month in line.months}),
	"policies": {policy | some [policy, _] in lines},
} if {
	some namespace, subjects in yearly.about
	lines := subjects.election
	every pair in lines {
		not is_against_a_rule(pair[1])
	}
}

# A month nearer to the elections that have been than to the next ones.
is_after_all_of(month, elections) if {
	every election in elections {
		from_to(election, month) in numbers.range(1, 5)
	}
}

# A month nearer to the start of the fiscal year that has been than to the one to come.
is_after_the_start(month) if {
	from_to(input.year.month, month) < 6
	not is_before_it_starts(month)
}

# Where the year starts on a later day than the first, there is a while in its month before it does.
is_before_it_starts(month) if {
	month == input.year.month
	input.year.day > 1
}

# The months in which the dues are renewed in time: those of the rule on paying
# them, and the one of the meeting before each; and, where nobody meets in one,
# that of the first after it.
in_time_for_dues(line, met) := {each |
	some month in input.said[line.about].months
	some each in (({month} | {last | last := last_met_before(met, month)}) | {next | next := next_met_after(met, month)})
}

# The policy that says when a body meets, where it is one that does, and not a committee's record.
says_when[namespace][body] := [policy | some policy, terms in documents.terms[namespace]; terms == said] if {
	some namespace, bodies in meeting.settled
	some body, places in bodies
	said := places[min(object.keys(places))]
}

# The election in one month by the rule on it, and in another in the year.
found[namespace] contains finding if {
	some namespace, subjects in yearly.about
	some [policy, line] in subjects.election
	wrong := against_the_rule(line)
	count(wrong) > 0
	finding := object.union(of_line(policy, line), {
		"id": "election-month",
		"policies": both(input.said[line.about].policy, policy),
		"says": input.said[line.about].months,
		"months": wrong,
	})
}

# Nominations in another month than the rule on them has.
found[namespace] contains finding if {
	some namespace, subjects in yearly.about
	some [policy, line] in subjects.nominations
	wrong := against_the_rule(line)
	count(wrong) > 0
	finding := object.union(of_line(policy, line), {
		"id": "nominations-rule",
		"policies": both(input.said[line.about].policy, policy),
		"says": input.said[line.about].months,
		"months": wrong,
	})
}

# Or in one that is not in time for the election by the rule on that.
found[namespace] contains finding if {
	some namespace, out_of_time in at_no_time_for_it
	some [policy, line, wrong, meets_before] in out_of_time
	finding := object.union(of_line(policy, line), {
		"id": "nominations-month",
		"policies": both(input.said[yearly.of_the_officers].policy, policy),
		"says": input.said[yearly.of_the_officers].months,
		"months": wrong,
		"by": meets_before,
	})
}

# Or, in the year itself, after every election that they could be for.
found[namespace] contains finding if {
	some namespace, held in elections
	some [policy, line] in yearly.about[namespace].nominations
	not is_against_a_rule(line)
	not [policy, line] in {[at, its] | some [at, its, _, _] in at_no_time_for_it[namespace]}

	# Where they meet twice a year, the meeting before the election is half a year from it.
	in_time := {last |
		some month in held.months
		last := last_met_before(meeting.months_met[namespace][line.body], month)
	}
	wrong := [month | some month in line.months; is_after_all_of(month, held.months); not month in in_time]
	count(wrong) > 0
	finding := object.union(of_line(policy, line), {
		"id": "nominations-late",
		"policies": array.concat([policy], sort(held.policies - {policy})),
		"says": held.months,
		"months": wrong,
	})
}

# How many years it is from one election of the officers to the next, and how many a term is.
found[namespace] contains finding if {
	some namespace, lines in yearly.officers_elections
	some [policy, line] in lines
	line.unit == "year"
	line.every > input.term.years
	finding := object.union(of_line(policy, line), {
		"id": "election-after-term",
		"policies": both(input.term.policy, policy),
		"years": input.term.years,
		"every": line.every,
	})
}

# The budget for the coming year, voted on once that has begun. Where one of the
# votes on it is in time, that is the one, and any other changes what it says.
found[namespace] contains finding if {
	some namespace, subjects in yearly.about
	every month in {month | some [_, line] in subjects.budget; some month in line.months} {
		is_after_the_start(month)
	}
	some [policy, line] in subjects.budget
	finding := object.union_n([
		of_line(policy, line),
		{
			"id": "budget-late",
			"policies": array.concat([input.year.by | input.year.by != policy], [policy]),
			"says": [input.year.month],
			"months": line.months,
		},
		{"of": input.year.of | input.year.of},
	])
}

# The dues renewed in another month than the rule on paying them has.
found[namespace] contains finding if {
	some namespace, subjects in yearly.about
	some [policy, line] in subjects.dues
	yearly.names_a_month(line.about)
	in_time := in_time_for_dues(line, meeting.months_met[namespace][line.body])
	wrong := [month | some month in line.months; not month in in_time]
	count(wrong) > 0
	finding := object.union(of_line(policy, line), {
		"id": "dues-month",
		"policies": both(input.said[line.about].policy, policy),
		"says": input.said[line.about].months,
		"months": wrong,
	})
}

# A report on the money that an organization it is a part of asks for in a month in which the year has none.
found[namespace] contains finding if {
	some namespace, subjects in yearly.about
	some asks in yearly.asking_for_reports[namespace]
	months := {month | some [_, line] in subjects.reports; some month in line.months}
	missing := [month | some month in asks.reports.months; not month in months]
	count(missing) > 0
	policies := sort({policy | some [policy, _] in subjects.reports})
	lines := sort({[line.routine, line.id, line.title, line.body] | some [policies[0], line] in subjects.reports})
	finding := {
		"id": "report-not-asked-month", "in": policies[0], "policies": policies,
		"routine": lines[0][0], "line": lines[0][1], "title": lines[0][2], "as": "report", "body": lines[0][3],
		"of": {"id": asks.id, "name": asks.name}, "says": missing, "months": in_order(months),
	}
}

# Something for a body in a month in which it doesn't meet.
found[namespace] contains finding if {
	some namespace, lines in yearly.in_some_months
	some [policy, line] in lines
	met := meeting.months_met[namespace][line.body]
	count(met) > 0
	missed := [month | some month in yearly.calendar; month in line.months; not month in met]
	count(missed) > 0
	finding := object.union(of_line(policy, line), {
		"id": "nobody-meets",
		"policies": array.concat([policy], object.get(says_when, [namespace, line.body], [])),
		"months": missed,
	})
}

# Something that another body has only because the members don't meet, in a month in which they do.
found[namespace] contains finding if {
	some namespace, lines in yearly.brought
	some [policy, line] in lines
	line.for == "membership"
	line.body != "membership"
	months := [month |
		some month in yearly.calendar
		month in meeting.months_met[namespace].membership
		month in line.months
	]
	count(months) > 0
	finding := object.union(of_line(policy, line), {
		"id": "met-after-all",
		"policies": array.concat([policy], object.get(says_when, [namespace, "membership"], [])),
		"months": months,
	})
}

# What the numbers for changing the bylaws ask, and the policy that says in
# words how they change asks less of.
found[namespace] contains finding if {
	some namespace in organizations.own
	some {"line": line, "asked": asked} in input.bylaws.less
	finding := {
		"id": "bylaws-ask-less", "in": input.bylaws.policy, "policies": [input.bylaws.policy],
		"routine": "changing-the-bylaws", "line": line, "title": "How the bylaws change",
		"as": "motion", "body": "membership", "asked": asked,
	}
}
