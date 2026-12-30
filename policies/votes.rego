# METADATA
# title: What the documents make of a vote
# description: >-
#   Whether so many votes, of so many who are there, are enough for what a vote
#   is about, by every rule in the documents that says so, wherever they say
#   it. Which rules those are is in held-to.rego. For enough-votes.rego and
#   enough-there.rego, which say what is asked and what is answered.
#
#   A rule can ask more than the count: a notice, a hearing, whether another
#   organization agreed. Whoever asks may not know all of that. So each rule is
#   asked once for each way that what nobody told could be. What is in the way
#   in every one of them is in the way; what is in some of them only is said
#   to be unknown. And each is asked with everybody there and for it, and with
#   more of them than there are: what is not in the way then is of the count.
package org.fairgarden.meetings.votes

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.policies.organizations
import data.org.fairgarden.meetings.held_to
import data.org.fairgarden.meetings.rules
import rego.v1

told := held_to.told

# What each rule is told, by the names it has for that.
cast["votes-cast"] := told["votes-for"] + told["votes-against"]

everybody_of_the_executive["executive-present"] := told["executive-size"]

# So many there, and all of them for it.
as_many_as(number) := {
	"present": number,
	"officers-present": number,
	"votes-for": number,
	"votes-against": 0,
	"votes-cast": number,
}

# More than any body has, and than any rule asks for.
no_end := 1000000000

counted["as-it-was"] := object.union(cast, told)

counted.everybody := object.union_n([told, as_many_as(told["entire-body"]), everybody_of_the_executive])

counted["more-than-there-are"] := object.union_n([told, as_many_as(no_end), {"executive-present": no_end}])

# How many there are is said of the members by other names than of a board: so
# no rule on the one can answer for the other.
of_the_members := {
	"members-present": "present",
	"members-taking-part": "present",
	"voting-members": "entire-body",
	"all-members": "entire-body",
	"executive-present": "executive-present",
	"committee-present": "executive-present",
	"committee-size": "executive-size",
	"members-told": "members-told",
}

of_a_board := {
	"present": "present",
	"entire-body": "entire-body",
	"in-office": "entire-body",
	"officers-present": "officers-present",
}

# Where that is another number, it is said by a name of its own as well: a board
# can have empty seats, and not every member has a vote.
by_their_own_names[fact] := told[fact] if {
	some fact in (object.keys(names) & {"in-office", "all-members"})
}

names := of_the_members if told.body == "membership"

names := of_a_board if told.body != "membership"

not_theirs := {name | some of_a_body in [of_the_members, of_a_board]; some name, _ in of_a_body} - object.keys(names)

of_the_count := object.union(names, {
	"votes-for": "votes-for",
	"votes-against": "votes-against",
	"votes-cast": "votes-against",
})

facts[how] := object.union_n([
	object.remove(count_of, {"body", "matters", "position"} | not_theirs),
	{name: count_of[what] | some name, what in names},
	by_their_own_names,
]) if {
	some how, count_of in counted
}

asking(rules_asked, how, guess) := object.union(input, {
	"asked": rules_asked,
	"facts": object.union(facts[how], guess),
})

# What each is without knowing any more, and what it says it was not told. One
# that asks how many there are of another body is not about this one.
first := said if {
	# regal ignore:with-outside-test-context
	said := rules.decisions with input as asking(held_to.asked, "as-it-was", {})
}

answered contains rule if {
	some rule, said in first
	count({fact | some fact in said.missing; fact in not_theirs}) == 0
}

missing contains of_the_count[fact] if {
	some rule in answered
	some fact in first[rule].missing
}

# There can be more members than those who can vote, so a share of them all is
# no less than of those: too few then are too few, and enough may not be.
missing contains "all-members" if {
	not told["all-members"]
	some rule in answered
	"all-members" in asks[rule]
}

# What a rule turns on that nobody can guess at: see `too_much`.
missing contains fact if {
	some rule in too_much
	some fact in unknown[rule]
}

# Of those, what no rule on who has to be there asks: it is of the vote alone.
only_of_the_vote := {fact | some rule in too_much; some fact in unknown[rule]} - {fact |
	some rule in too_much
	rule in of_who_is_there
	some fact in unknown[rule]
}

of_who_is_there contains rule if some rule in {"quorum", "board-quorum", "executive-quorum"}

of_who_is_there contains rule if {
	some rule, facts_asked in asks
	count(facts_asked & object.keys(names)) > 0
}

unknown[rule] := {fact | some fact in first[rule].missing; not of_the_count[fact]} if some rule in answered

# Each way that what nobody told could be: yes or no; or a number, as small
# and as large as it can be.
any_unknown contains fact if {
	some rule in answered
	some fact in unknown[rule]
}

with_yes := said if {
	# regal ignore:with-outside-test-context
	said := rules.decisions with input as asking(held_to.asked, "as-it-was", {fact: true | some fact in any_unknown})
}

ways(fact, numbers_among) := [0, no_end] if fact in numbers_among

ways(fact, numbers_among) := [false, true] if not fact in numbers_among

# Of more than eight there would be too many ways.
doubled := [1, 2, 4, 8, 16, 32, 64, 128, 256]

guesses[rule] := [guess |
	some number in numbers.range(0, doubled[count(facts_unknown)] - 1)
	guess := {fact: ways(fact, with_yes[rule].missing)[floor(number / doubled[place]) % 2] |
		some place, fact in sort(facts_unknown)
	}
] if {
	some rule, facts_unknown in unknown
}

# What the rule says is in the way, each time.
outcomes[rule] := [said[rule].reasons |
	some guess in guesses[rule]

	# regal ignore:with-outside-test-context
	said := rules.decisions with input as asking({rule}, "as-it-was", guess)
	count(said[rule].missing) == 0
] if {
	some rule in answered
}

# The same with everybody there and for it, and with more than there are: ten,
# where a rule asks for ten and there are six, is a matter of the count too.
of_other_counts[rule] := [said[rule].reasons |
	some how in ["everybody", "more-than-there-are"]
	some guess in guesses[rule]

	# regal ignore:with-outside-test-context
	said := rules.decisions with input as asking({rule}, how, guess)
	count(said[rule].missing) == 0
] if {
	some rule, _ in in_the_way
}

# What is in the way, by the rule and what it calls that: whatever else is so;
# and only where something else is, or is not.
in_the_way[rule] contains id if {
	some rule in answered
	some id in object.keys(outcomes[rule][0])
	every reasons in outcomes[rule] {
		reasons[id]
	}
}

in_doubt[rule] contains id if {
	some rule in answered
	some reasons in outcomes[rule]
	some id, _ in reasons
	not in_the_way[rule][id]
}

# What would not be, with other numbers.
by_the_count[rule] contains id if {
	some rule, ids in in_the_way
	some id in ids
	some reasons in of_other_counts[rule]
	not reasons[id]
}

by_something_else[rule] := ids - object.get(by_the_count, rule, set()) if some rule, ids in in_the_way

says[rule][id] := words if {
	some rule in answered
	some reasons in outcomes[rule]
	some id, words in reasons
}

# A rule that turns on something that is neither a number nor a yes or no, or
# on too much: whether so many are enough for it is not known until that is told.
too_much contains rule if {
	some rule in answered
	count(outcomes[rule]) == 0
	every fact in first[rule].missing {
		not of_the_count[fact]
	}
}

# How many of a committee, or of whoever leads, where only their own policy says.
quorum_of["what-committees-decide"] := share if {
	startswith(told.body, "committee:")
	some namespace in organizations.own
	share := documents.terms[namespace]["what-committees-decide"].quorum
}

quorum_of["acting-between-meetings"] := share if {
	held_to.leads
	not "board-quorum" in answered
	some namespace in organizations.own
	share := documents.terms[namespace]["acting-between-meetings"].quorum
}

quorum_said[policy] := share if {
	"decision" in held_to.matters
	some policy, share in quorum_of
}

too_few[policy] := $"To decide anything, it takes {least} {called(share)} of the people on it being there." if {
	some policy, share in quorum_said
	not reaches(share)
	least := {true: "at least", false: "more than"}[share["at-least"]]
}

reaches(share) if {
	share["at-least"]
	told.present * share.denominator >= told["entire-body"] * share.numerator
}

reaches(share) if told.present * share.denominator > told["entire-body"] * share.numerator

# A share as anybody would say it: 50%, or a third of them.
called(share) := sprintf("%v%%", [(share.numerator * 100) / share.denominator]) if is_exact(share)

called(share) := thirds[share.numerator] if share.denominator == 3

called(share) := $"{share.numerator}/{share.denominator}" if {
	not is_exact(share)
	share.denominator != 3
}

thirds := {1: "one-third", 2: "two-thirds"}

is_exact(share) if (share.numerator * 1000) % share.denominator == 0

# In the order that somebody would ask in, each sentence once. A function is given
# what the rules say, since opa cannot build one that reads it by itself.
order := [
	"quorum",
	"board-quorum",
	"executive-quorum",
	"deciding",
	"board-decisions",
	"changing-a-decision",
	"amending-the-bylaws",
	"officer-removal",
	"removal-by-members",
	"removal-from-office",
	"expulsion",
]

sentences(found, words) := [[$"{rule}/{id}", words[rule][id]] |
	some rule in order
	some id in sort(object.get(found, rule, set()))
]

once(list) := {key: words |
	some place, [key, words] in list
	every before in array.slice(list, 0, place) {
		before[1] != words
	}
}

of_rules := once(array.concat(
	[[$"{policy}/quorum", words] | some policy, words in too_few],
	sentences(by_the_count, says),
))

# Nothing passes that more were against than for, whatever the documents ask.
# Theirs say so themselves, for the most part.
lost["not-more-for"] := "There are not more votes for it than against it." if {
	told["votes-for"] <= told["votes-against"]
	count(of_rules) == 0
}

reasons := object.union(of_rules, lost)

unmet := once(sentences(by_something_else, says))

unsaid[key] := $"Nobody has said whether this is in the way: “{words}”" if {
	some key, words in once(sentences(in_doubt, says))
}

# The matters that the documents say something of: how many votes each takes.
says_of contains "decision" if some rule in ({"deciding", "board-decisions"} & answered)

says_of contains matter if {
	some matter in (held_to.matters - {"decision"})
	count(held_to.goes_by[matter] & answered) > 0
}

# It was asked, and answered: the same as any decision. There is no rule to
# read then.
says_of contains "again" if {
	told.body == "membership"
	some namespace in organizations.own
	data.handbook[namespace].templates.answers.deciding["going-back"] == "same"
}

silent := held_to.matters - says_of

says_anything if count(answered) > 0

says_anything if count(quorum_said) > 0

says_anything if count(says_of & held_to.matters) > 0

# Whether they say how many have to be there, or that it takes nobody in
# particular: and not only how many of the votes.
says_who_is_there if count({"quorum", "board-quorum", "executive-quorum"} & answered) > 0

says_who_is_there if count(quorum_said) > 0

says_who_is_there if {
	some rule in ({"deciding", "board-decisions"} & answered)
	some fact in asks[rule]
	fact in {"members-present", "members-taking-part", "executive-present", "committee-present", "present"}
}

says_who_is_there if {
	told.body == "membership"
	some namespace in organizations.own
	said := data.handbook[namespace].templates.answers.deciding
	[said.rule, said["own-quorum"]] == ["own", "none"]
}

# What each rule asks at all: whatever it says is missing where nobody told it
# anything.
told_nothing := said if {
	# regal ignore:with-outside-test-context
	said := rules.decisions with input as {"asked": held_to.asked, "facts": {}}
}

asks[rule] := said.missing if some rule, said in told_nothing

answer := {
	"allow": false,
	"reasons": {},
	"missing": sort(held_to.needed),
	"also": {"unmet": {}, "unsaid": {}},
	"silent": [],
} if {
	count(organizations.own) > 0
	count(held_to.needed) > 0
}

answer := {
	"allow": (count(reasons) + count(missing)) == 0,
	"reasons": reasons,
	"missing": sort(missing),
	"also": {"unmet": unmet, "unsaid": unsaid},
	"silent": sort(silent),
} if {
	count(held_to.needed) == 0
	held_to.is_a_body
	says_anything
}
