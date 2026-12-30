# METADATA
# title: Whether an organization's policies agree with one another
# description: >-
#   Where two of an organization's own policies say two things that cannot both
#   be: the bylaws elect the officers in May, and what the year brings has the
#   election in January. Each finding has what kind it is, the policies it is
#   about, and what each of them says. It has no sentence: whoever shows it has
#   the words, and what can be done.
#
#   It goes by the standards that the policies answer, what they settle, and
#   what the documents keep of committees and positions, and never by what
#   anybody calls a policy. What a line of an agenda is about is said by its
#   title and by nothing else, so the officers' election, the budget, the dues,
#   and the report on the money are told by that, and one that is called
#   something else is not asked about. It asks only where both sides say
#   something. What is left out, or is said in words that no program can read,
#   is no finding. Nor is what the organization has noted already, as an
#   inconsistency of those policies. For procedure itself, which shows each on
#   the pages of a draft, on the home page, and in its checks: see
#   `consistent.ts`.
package org.fairgarden.authorities.consistent

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.meeting
import data.org.fairgarden.authorities.nearest
import data.org.fairgarden.authorities.policies.organizations
import data.org.fairgarden.finances.policies["fiscal-year"] as fiscal
import data.org.fairgarden.meetings.policies["officer-elections"] as electing
import data.org.fairgarden.membership.policies["dues-payment"] as paying
import data.org.fairgarden.membership.policies.officers as serving
import rego.v1

# What follows from a decision is a rule here, or is given to a function, and is
# never read in one: OPA refuses such a function in a bundle that answers the
# decision too.

# What the organization settles on each of these: by the standard that says it.
settling contains ["elections", nearest.own(electing.decision).terms]

settling contains ["fiscal-year", nearest.own(fiscal.decision).terms]

settling contains ["dues", nearest.own(paying.decision).terms]

settling contains ["officers", nearest.own(serving.decision).terms]

# The policy of its own that settles each, with what it settles. A parent's is about the parent.
rule[namespace][about] := sort(found)[0] if {
	some [about, settled] in settling
	count(settled) > 0
	some namespace in organizations.own
	found := {[policy, terms] | some policy, terms in documents.terms[namespace]; terms == settled}
	count(found) > 0
}

# Everything its own policies bring to a meeting by themselves, in some months:
# work for a committee is wanted at a meeting before its month, whenever that is.
brought contains [namespace, policy, line] if {
	some namespace in organizations.own
	some policy, agenda in documents.agendas[namespace]
	some line in agenda.lines
	line.as != "task"
	line.months
}

# Of a finding about one of those, which it is.
of_line(policy, line) := {
	"in": policy, "routine": line.routine, "line": line.id, "title": line.title, "as": line.as, "body": line.body,
}

calendar := meeting.calendar

place_in_year[month] := at if some at, month in calendar

in_order(months) := [month | some month in calendar; month in months]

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

# Those that one policy can have several of at once, each about a thing of its own.
of_one_thing := {"nobody-meets", "met-after-all"}

# What the organization has noted already: an inconsistency that names each of
# the policies a finding is about. Of a finding about one thing among many, it
# is one that is about the policy it is in, and says which thing.
noted(namespace, finding) if {
	not finding.id in of_one_thing
	some inconsistency in data.handbook[namespace].inconsistencies.list
	every policy in finding.policies {
		policy in inconsistency.policies
	}
}

noted(namespace, finding) if {
	finding.id in of_one_thing
	some inconsistency in data.handbook[namespace].inconsistencies.list
	finding["in"] in inconsistency.policies
	some words in ["title", "question", "says"]
	contains(lower(inconsistency[words]), lower(finding.title))
}

# METADATA
# title: What does not go together
# description: Each finding, by the organization whose documents they are, but for what it has noted.
# entrypoint: true
findings[namespace] contains finding if {
	some [namespace, finding] in found
	not noted(namespace, finding)
}

# The officers' election, and who is up for it, by what the line is called: a
# committee can elect its head whenever it likes.
of_the_officers contains [namespace, policy, line] if {
	some [namespace, policy, line] in brought
	line.body == "membership"
	regex.match(`\bofficers?\b`, lower(line.title))
}

# The month the rule on elections has.
elected_in[namespace] := month if {
	some namespace in organizations.own
	month := rule[namespace].elections[1].month
	month in calendar
}

# Where the year starts on a later day than the first, there is a while in its month before it does.
begins_within[namespace] := starts if {
	some namespace in organizations.own
	rule[namespace]["fiscal-year"][1]["starts-on"] > 1
	starts := rule[namespace]["fiscal-year"][1]["starts-in"]
}

# The month in which the rule on paying the dues has them paid once a year, by whatever it calls that.
dues_in[namespace] := yearly[0] if {
	some namespace in organizations.own
	yearly := [month |
		some way in rule[namespace].dues[1]
		way.unit == "year"
		count(way.months) == 1
		some month in way.months
	]
	count(yearly) == 1
}

# And the first after one that has none.
next_met_after(met, month) := nearest_one[0][1] if {
	not month in met
	nearest_one := sort([[from_to(month, each), each] | some each in met])
	count(nearest_one) > 0
} else := ""

# The months in which the year has the treasurer's report, before whichever
# body, in all of its own policies: of one that comes more often than once a year.
reports_on_the_money[namespace] := months if {
	some namespace in organizations.own
	months := {month |
		some [namespace, _, line] in brought
		is_the_treasurers(namespace, line)
		some month in line.months
	}
	count(months) > 1
}

is_the_treasurers(_, line) if {
	line.as == "report"
	regex.match(`\btreasurer`, lower(line.title))
}

is_the_treasurers(namespace, line) if {
	line.as == "report"
	regex.match(`\b(money|financial|finances|accounts)\b`, lower(line.title))
	regex.match(`\btreasurer\b`, lower(documents.positions[namespace][trim_prefix(line.from, "position:")].title))
}

# What a body has in place of the members.
away contains [namespace, policy, line] if {
	some [namespace, policy, line] in brought
	line.for == "membership"
	line.body != "membership"
}

# The policy that says when a body meets, where it is one that does, and not a committee's record.
says_when[namespace][body] := [policy | some policy, terms in documents.terms[namespace]; terms == said] if {
	some namespace, bodies in meeting.settled
	some body, places in bodies
	said := places[min(object.keys(places))]
}

# The election in one month by the rule on it, and in another in the year.
found contains [namespace, finding] if {
	some [namespace, policy, line] in of_the_officers
	line.as == "election"
	month := elected_in[namespace]
	{each | some each in line.months; each != month} != set()
	finding := object.union(of_line(policy, line), {
		"id": "election-month",
		"policies": [rule[namespace].elections[0], policy],
		"says": [month],
		"months": line.months,
	})
}

# Nominations in a month that is neither the election's nor the one of the
# meeting before it, or a month before, where the rule has them then in its
# usual words.
found contains [namespace, finding] if {
	some [namespace, policy, line] in of_the_officers
	line.as == "nominations"
	month := elected_in[namespace]
	rule[namespace].elections[1].nominated in {"anyone", "seconded", "committee"}
	meets_before := last_met_before(meeting.months_met[namespace].membership, month)
	some each in line.months
	not each in {month, meets_before}
	from_to(each, month) != 1
	finding := object.union(of_line(policy, line), {
		"id": "nominations-month",
		"policies": [rule[namespace].elections[0], policy],
		"says": [month],
		"months": line.months,
		"by": meets_before,
	})
}

# How many years it is from one election of the officers to the next, and how many a term is.
found contains [namespace, finding] if {
	some [namespace, policy, line] in of_the_officers
	line.as == "election"
	line.unit == "year"
	term := rule[namespace].officers[1].term
	is_number(term)
	line.every > term
	finding := object.union(of_line(policy, line), {
		"id": "election-after-term",
		"policies": [rule[namespace].officers[0], policy],
		"years": term,
		"every": line.every,
	})
}

# The budget for the coming year, voted on in a month that is nearer to the
# start that has been than to the one to come.
found contains [namespace, finding] if {
	some [namespace, policy, line] in brought
	line.as == "motion"
	regex.match(`\bbudget\b.*\b(coming|next)\b.*\byear\b`, lower(line.title))
	starts := rule[namespace]["fiscal-year"][1]["starts-in"]
	starts in calendar
	some each in line.months
	from_to(starts, each) < 6
	each != object.get(begins_within, namespace, "")
	finding := object.union(of_line(policy, line), {
		"id": "budget-late",
		"policies": [rule[namespace]["fiscal-year"][0], policy],
		"says": [starts],
		"months": line.months,
	})
}

# The dues renewed in another month than the rule on paying them has. Where
# nobody meets in that one, it can be at the meeting before or after; and it is
# in time at the one before, whether or not.
found contains [namespace, finding] if {
	some [namespace, policy, line] in brought
	line.unit == "year"
	line.as == "report"
	regex.match(`\b(renew|collect|paying)\w*\b.*\bdues\b`, lower(line.title))
	month := dues_in[namespace]
	some each in line.months
	each != month
	met := meeting.months_met[namespace][line.body]
	each != last_met_before(met, month)
	each != next_met_after(met, month)
	finding := object.union(of_line(policy, line), {
		"id": "dues-month",
		"policies": [rule[namespace].dues[0], policy],
		"says": [month],
		"months": line.months,
	})
}

# A report on the money that an organization it is a part of asks for in a month in which the year has none.
found contains [namespace, finding] if {
	some namespace, months in reports_on_the_money
	some origin in data.handbook[namespace].organization.origins
	origin.kind == "parent"
	missing := [month | some month in origin.reports.months; not month in months]
	count(missing) > 0
	policies := sort({policy |
		some [namespace, policy, line] in brought
		is_the_treasurers(namespace, line)
	})
	lines := sort({[line.routine, line.id, line.title, line.body] |
		some [namespace, policies[0], line] in brought
		is_the_treasurers(namespace, line)
	})
	finding := {
		"id": "report-not-asked-month", "in": policies[0], "policies": policies,
		"routine": lines[0][0], "line": lines[0][1], "title": lines[0][2], "as": "report", "body": lines[0][3],
		"of": origin.id, "says": missing, "months": in_order(months),
	}
}

# Something for a body in a month in which it doesn't meet. What is in every
# month is at each meeting there is.
found contains [namespace, finding] if {
	some [namespace, policy, line] in brought
	line.unit in {"month", "year"}
	count(line.months) < count(calendar)
	met := meeting.months_met[namespace][line.body]
	count(met) > 0
	missed := [month | some month in calendar; month in line.months; not month in met]
	count(missed) > 0
	finding := object.union(of_line(policy, line), {
		"id": "nobody-meets",
		"policies": array.concat([policy], object.get(says_when, [namespace, line.body], [])),
		"months": missed,
	})
}

# Something that another body has only because the members don't meet, in a month in which they do.
found contains [namespace, finding] if {
	some [namespace, policy, line] in away
	months := [month |
		some month in calendar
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
