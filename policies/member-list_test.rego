package org.fairgarden.membership.policies["member-list_test"]

import data.org.fairgarden.authorities.nearest_test
import data.org.fairgarden.membership.policies["member-list"] as list
import rego.v1

handbook := {"maple": {
	"organization": {},
	"committees": {"membership-committee": {"name": "Membership Committee"}},
	"positions": {"secretary": {"title": "Secretary", "on": ["officers"]}},
}}

asking(roles, on_probation) := {"facts": {"roles": roles, "on-probation": on_probation}}

# Whom it is for, as the documents say.
in_full := {"decision": {"outcome": "members-in-full", "label": "every member whose trial is over", "missing": []}}

named := {"decision": {
	"outcome": "whoever",
	"label": "the Membership Committee",
	"authority": "committee:membership-committee",
	"missing": [],
}}

everybody := [
	{"decision": {"outcome": "every-member", "label": "every member", "missing": []}},
	{"decision": {"outcome": "members", "label": "the members", "authority": "membership", "missing": []}},
]

test_every_member_may_where_the_documents_do_not_say if {
	every facts in [asking([], true), asking(["Greeter"], false), {"facts": {}}] {
		answer := list.decision with data.handbook as handbook with input as facts
		answer == {"allow": true, "reasons": {}, "missing": []}
	}
}

test_every_member_may_where_the_documents_say_so if {
	every readers in everybody {
		list.decision.allow with data.handbook as handbook
			with data.org.fairgarden.membership.policies["list-readers"] as readers
			with input as asking([], true)
	}
}

test_somebody_on_probation_waits_where_it_is_for_members_in_full if {
	list.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies["list-readers"] as in_full
		with input as asking([], false)
	answer := list.decision with data.handbook as handbook
		with data.org.fairgarden.membership.policies["list-readers"] as in_full
		with input as asking([], true)
	not answer.allow
	object.keys(answer.reasons) == {"on-probation"}
}

test_an_officer_always_may if {
	every readers in [in_full, named] {
		list.decision.allow with data.handbook as handbook
			with data.org.fairgarden.membership.policies["list-readers"] as readers
			with input as asking(["Secretary"], true)
	}
}

test_whoever_is_named_may_and_no_other_member if {
	list.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies["list-readers"] as named
		with input as asking(["Membership Committee"], false)
	answer := list.decision with data.handbook as handbook
		with data.org.fairgarden.membership.policies["list-readers"] as named
		with input as asking(["Greeter"], false)
	not answer.allow
	object.keys(answer.reasons) == {"not-theirs"}
}

# "Our clerk", who holds no position the documents have, and is no committee.
test_an_officer_may_where_it_is_for_somebody_who_is_no_role_here if {
	nobody_here := {"decision": {"outcome": "whoever", "label": "our clerk", "missing": []}}
	list.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies["list-readers"] as nobody_here
		with input as asking(["Secretary"], false)
	not list.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies["list-readers"] as nobody_here
		with input as asking(["our clerk"], false)
}

# "The secretary or the Membership Committee".
several := {"decision": {
	"outcome": "every-member",
	"label": "the secretary or the Membership Committee",
	"any_of": ["position:secretary", "committee:membership-committee"],
	"missing": [],
}}

test_whoever_the_words_name_wins_over_what_the_id_stood_for if {
	list.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies["list-readers"] as several
		with input as asking(["Membership Committee"], false)
	answer := list.decision with data.handbook as handbook
		with data.org.fairgarden.membership.policies["list-readers"] as several
		with input as asking([], false)
	answer.reasons == {"not-theirs": concat("", [
		"They are an officer, or somebody else it is for: ",
		"the secretary or the Membership Committee.",
	])}
}

test_an_id_whose_words_were_changed_lets_nobody_in_but_an_officer if {
	every outcome in ["every-member", "members-in-full"] {
		reworded := {"decision": {"outcome": outcome, "label": "a few of us", "any_of": [], "missing": []}}
		list.decision.allow with data.handbook as handbook
			with data.org.fairgarden.membership.policies["list-readers"] as reworded
			with input as asking(["Secretary"], false)
		answer := list.decision with data.handbook as handbook
			with data.org.fairgarden.membership.policies["list-readers"] as reworded
			with input as asking([], false)
		answer.reasons == {"not-theirs": "They are an officer."}
	}
}

test_what_it_has_to_know_is_missing if {
	answer := list.decision with data.handbook as handbook
		with data.org.fairgarden.membership.policies["list-readers"] as in_full
		with input as {"facts": {}}
	answer == {"allow": false, "reasons": {}, "missing": ["on-probation", "roles"]}
}

# An organization that this one is a part of has a rule on it as well.
test_each_of_several_may_where_another_organization_has_a_rule if {
	several := {
		"outcome": "every-member",
		"label": "the secretary or the Membership Committee",
		"any_of": ["position:secretary", "committee:membership-committee"],
		"missing": [],
	}
	rule := {"decision": nearest_test.together(several)}
	list.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies["list-readers"] as rule
		with input as asking(["Membership Committee"], false)
	not list.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies["list-readers"] as rule
		with input as asking(["Greeter"], false)
}
