# METADATA
# title: Who meets, who presides, and who keeps the minutes
# description: >-
#   Each body of the organization's own that holds meetings, the positions that
#   run them, and those that keep their minutes, from what the documents keep
#   on positions and committees: the head of a committee, and its secretary
#   where it has one; for everybody else, whoever the rule on the members'
#   meeting names, or an office that is called what such an office is. And the
#   day each has a regular meeting on, where the documents name one, and the
#   months it meets in, where they say. For
#   procedure's own policies, which answer who sits where and who may put an
#   agenda in order. Nothing here is asked of anybody: where the documents have
#   nobody for something, neither does this.
package org.fairgarden.authorities.meeting

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.nearest
import data.org.fairgarden.authorities.policies.organizations
import data.org.fairgarden.authorities.policies.roles
import data.org.fairgarden.meetings.policies["board-meetings"] as of_the_board
import data.org.fairgarden.meetings.policies["executive-meetings"] as of_the_executive
import data.org.fairgarden.meetings.policies["regular-meetings"] as of_the_members
import data.org.fairgarden.meetings.policies["when-the-board-meets"] as directors
import data.org.fairgarden.meetings.policies["when-the-members-meet"] as regular
import data.org.fairgarden.membership.policies.board as between_meetings
import rego.v1

# The position that heads each committee, and the one that is its secretary, as its record has them.
heads[namespace][id] := head if {
	some namespace, id
	head := data.handbook[namespace].committees[id].head
}

secretaries[namespace][id] := secretary if {
	some namespace, id
	secretary := data.handbook[namespace].committees[id].secretary
}

# How each position is filled, where its record says: `elected`, `appointed` or `volunteers`.
chosen[namespace][id] := way if {
	some namespace, id
	way := data.handbook[namespace].positions[id].chosen
}

# How somebody comes to be on each committee, where its record says.
joining[namespace][id] := way if {
	some namespace, id
	way := data.handbook[namespace].committees[id].joining
}

# The day each body has a regular meeting on: a committee's as its record has it,
# and everybody else's as the first rule on it that names one settles it.
meets[namespace][$"committee:{id}"] := day if {
	some namespace, id
	day := data.handbook[namespace].committees[id].meets
}

meets[namespace][body] := first(on_a_day[namespace][body]) if some [namespace, body] in bodies

# Of a group whose board alone votes, whichever of the two rules it has.
meets[namespace].membership := first(on_a_day[namespace].board) if {
	some [namespace, "membership"] in bodies
	not on_a_day[namespace].membership
	is_board(namespace, "membership")
}

# What each rule on when a body meets settles, and which of them is gone by first.
settling contains ["membership", 1, nearest.own(regular.decision).terms]

settling contains ["membership", 2, nearest.own(of_the_members.decision).terms]

settling contains ["board", 1, nearest.own(directors.decision).terms]

settling contains ["board", 2, nearest.own(of_the_board.decision).terms]

settling contains ["executive", 1, nearest.own(of_the_executive.decision).terms]

# Those that are in the organization's own documents: a parent's, where it has
# none, is about the parent's own meetings.
settled[namespace][body][place] := terms if {
	some [body, place, terms] in settling
	some namespace in organizations.own
	terms in documents.terms[namespace]
}

# The day that each of them names, where it names one.
on_a_day[namespace][body][place] := day if {
	some namespace, body
	some place, terms in settled[namespace][body]
	day := day_in(body, terms)
}

first(days) := days[min(object.keys(days))]

weeks := {"first", "second", "third", "fourth", "last"}

weekdays := {"monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"}

# A week of the month and a day of the week, and how often; with when it starts
# and ends, and the months it is in, where it says them.
day_in(body, terms) := object.union_n([
	{"often": often_in(body, terms), "week": terms.week, "day": terms.day},
	{at: terms[at] | some at in ["starts", "ends"]},
	{"months": months | months := named_months(body, terms)},
]) if {
	terms.week in weeks
	terms.day in weekdays
}

# How often: every month, where it does not say. By another word there is no day
# to go by.
often_in(_, terms) := terms.often if terms.often in {"monthly", "every-two-months", "quarterly", "yearly"}

often_in(body, terms) := "monthly" if {
	not terms.often
	not is_by_the_month(body, terms)
}

often_in(body, terms) := as_often[routine_in(body, terms).every] if {
	not terms.often
	is_by_the_month(body, terms)
}

# Every so many months, as the same word the others have for it.
as_often := {1: "monthly", 2: "every-two-months", 3: "quarterly", 12: "yearly"}

is_by_the_month(body, terms) if routine_in(body, terms).unit == "month"

# How often an executive committee meets, where its rule says that as a
# routine, and says it of nothing else. In any other rule a routine is
# something besides its meetings.
routine_in("executive", terms) := routines[0] if {
	routines := [value | some value in terms; is_number(value.every)]
	count(routines) == 1
	routines[0].unit in {"week", "month"}
}

# The months it names: all of them, whatever how often means by itself.
named_months(_, terms) := terms.months

named_months(body, terms) := months if {
	not terms.months
	routine := routine_in(body, terms)
	routine.months
	months := due(routine)
}

calendar := [
	"january", "february", "march", "april", "may", "june",
	"july", "august", "september", "october", "november", "december",
]

place_in_year[month] := at if some at, month in calendar

# The months a routine falls in, where it can be told: of every so many months,
# from the first that it names.
due(routine) := object.get(routine, "months", calendar) if by_itself(routine)

due(routine) := [month |
	some month in routine.months
	((place_in_year[month] - place_in_year[routine.months[0]]) + 12) % routine.every == 0
] if {
	not by_itself(routine)
	routine.months
}

by_itself(routine) if routine.unit == "week"

by_itself(routine) if routine.every == 1

# The months each word for how often is by itself.
in_months := {
	"weekly": calendar,
	"twice-a-month": calendar,
	"monthly": calendar,
	"every-two-months": ["january", "march", "may", "july", "september", "november"],
	"quarterly": ["january", "april", "july", "october"],
	"yearly": ["january"],
}

# The months each body meets in, as far as the documents say: by its regular day.
months_met[namespace][body] := object.get(day, "months", in_months[day.often]) if {
	some namespace, body
	day := meets[namespace][body]
}

# Of an executive committee that names no day, by how often its rule says that it
# meets.
months_met[namespace].executive := months if {
	some [namespace, "executive"] in bodies
	not meets[namespace].executive
	some terms in settled[namespace].executive
	months := months_by_rule(terms)
}

# And where it has no rule of its own, by what the bylaws say of whoever acts
# between meetings. In a group with a board, that is about the board.
months_met[namespace].executive := months if {
	some [namespace, "executive"] in bodies
	not documents.bodies[namespace].board
	not settled[namespace].executive
	some terms in documents.terms[namespace]
	terms == nearest.own(between_meetings.decision).terms
	months := months_by_word(terms, "meets")
}

months_by_rule(terms) := named_months("executive", terms)

months_by_rule(terms) := due(routine_in("executive", terms)) if not named_months("executive", terms)

months_by_rule(terms) := months_by_word(terms, "often") if not routine_in("executive", terms)

months_by_word(terms, _) := terms.months

months_by_word(terms, word) := calendar if {
	not terms.months
	terms[word] == "monthly"
}

# The organization's own documents that name anybody or anything to go by: with
# no position and no committee, there is nothing to work any of this out from.
said contains namespace if {
	some namespace in organizations.own
	count(object.get(documents.positions, namespace, {})) + count(object.get(documents.committees, namespace, {})) > 0
}

# Each body there is, of an organization that has anybody to sit on one.
bodies contains [namespace, "membership"] if {
	some namespace in said
}

bodies contains [namespace, body] if {
	some namespace in said
	some body, _ in documents.bodies[namespace]
}

bodies contains [namespace, $"committee:{id}"] if {
	some namespace in said
	some id, _ in documents.committees[namespace]
}

# A position sits on what its record says; and an officer on the executive committee, whatever else sits on it.
sits_on(position, body) if body in position.on

sits_on(position, "executive") if "officers" in position.on

# Whoever runs the meetings of each body: the first of what follows that somebody is.
chairs[namespace][body] := ids if {
	some namespace, body
	claims := claims_to_chair[namespace][body]
	ids := claims[min(object.keys(claims))]
}

# A committee's head, who is on it.
claims_to_chair[namespace][$"committee:{committee}"][1] contains id if {
	some namespace in organizations.own
	some committee, id in heads[namespace]
	sits_on(documents.positions[namespace][id], $"committee:{committee}")
}

# Whoever the rule on the members' meeting says runs it.
claims_to_chair[namespace].membership[1] contains id if {
	some [namespace, id] in named.runs
}

# A position that is called the chair of it, by the name the body has.
claims_to_chair[namespace][body][2] contains id if {
	some [namespace, body, name] in names
	some id, position in documents.positions[namespace]
	is_on_its_own(position, body)
	some title in roles.known_by("positions", namespace, id, position.title)
	title in heading(roles.named(name))
}

# And the organization's president, or whoever has that office by another name.
claims_to_chair[namespace][body][3 + rank] contains id if {
	some [namespace, body] in of_everybody
	some id, position in documents.positions[namespace]
	is_on_its_own(position, body)
	some rank, titles in presiding(namespace, body)
	some title in roles.known_by("positions", namespace, id, position.title)
	title in titles
}

presidents := {"president", "co-president"}

chairpersons := {"chair", "co-chair", "chairperson", "co-chairperson", "chairman", "chairwoman", "presiding-officer"}

# Of a group with both, its president presides over everybody, and its chair over the board.
presiding(namespace, body) := [chairpersons, presidents] if is_board(namespace, body)

presiding(namespace, body) := [presidents, chairpersons] if not is_board(namespace, body)

is_board(_, "board")

# Where the board alone votes, that is who meets as the membership.
is_board(namespace, "membership") if data.handbook[namespace].organization.board_run

# Whoever keeps the minutes of each body, in the same way.
keeps_minutes[namespace][body] := ids if {
	some namespace, body
	claims := claims_to_keep[namespace][body]
	ids := claims[min(object.keys(claims))]
}

# A committee's own secretary; and its head, where it has none.
claims_to_keep[namespace][$"committee:{committee}"][1] contains id if {
	some namespace in organizations.own
	some committee, id in secretaries[namespace]
	sits_on(documents.positions[namespace][id], $"committee:{committee}")
}

claims_to_keep[namespace][body][2] contains id if {
	some namespace, run in chairs
	some body, ids in run
	startswith(body, "committee:")
	some id in ids
}

claims_to_keep[namespace].membership[1] contains id if {
	some [namespace, id] in named.minutes
}

# The secretary keeps the minutes of a board as well, without being a director.
claims_to_keep[namespace][body][2 + rank] contains id if {
	some [namespace, body] in of_everybody
	some id, position in documents.positions[namespace]
	some rank, title in ["secretary", "recording-secretary", "clerk"]
	title in roles.known_by("positions", namespace, id, position.title)
}

# The bodies that are of the whole organization, whose officers are its own.
of_everybody contains [namespace, body] if {
	some [namespace, body] in bodies
	not startswith(body, "committee:")
}

# Who may run the meetings of a body by what they are called: whoever is on it. Everybody is of the membership.
is_on_its_own(_, "membership")

is_on_its_own(position, body) if sits_on(position, body)

# What each body is called, in full and for short.
names contains [namespace, $"committee:{id}", name] if {
	some namespace in organizations.own
	some id, name in documents.committees[namespace]
}

names contains [namespace, body, name] if {
	some namespace in organizations.own
	some body, name in documents.bodies[namespace]
}

names contains [namespace, "board", "board"] if some [namespace, "board"] in bodies

names contains [namespace, "membership", "board"] if {
	some namespace in organizations.own
	is_board(namespace, "membership")
}

# The titles of whoever runs a body of that name: "Chair of the Board", "Tool Committee Head".
heading(name) := {title |
	some office in ["chair", "chairperson", "chairman", "chairwoman", "head", "president"]
	some title in [$"{office}-of-the-{name}", $"{office}-of-{name}", $"{name}-{office}"]
}

# The positions a rule on the members' meeting names, by what they are called: "the president".
named[term] contains [namespace, id] if {
	some term in ["runs", "minutes"]
	name := roles.named(nearest.own(regular.decision).terms[term])
	some namespace in organizations.own
	some id, position in documents.positions[namespace]
	name in roles.known_by("positions", namespace, id, position.title)
}
