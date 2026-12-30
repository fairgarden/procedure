package org.fairgarden.accounts.policies.locking_test

import data.org.fairgarden.accounts.policies.locking
import data.org.fairgarden.authorities.nearest_test
import rego.v1

handbook := {"maple": {
	"organization": {},
	"committees": {"credentialing-committee": {"name": "Credentialing Committee"}},
	"positions": {"secretary": {"title": "Secretary", "on": ["officers"]}},
}}

asking(roles) := {"facts": {"roles": roles, "which-detail": "preferred-name"}}

checked_by_the_committee := {"decision": {
	"outcome": "whoever",
	"label": "the Credentialing Committee",
	"authority": "committee:credentialing-committee",
	"missing": [],
}}

# What it is once it is checked, as the documents say.
once_checked(outcome) := {"decision": {"outcome": outcome, "label": outcome, "missing": []}}

test_nobody_may_where_the_documents_do_not_say_that_it_is_locked if {
	answer := locking.decision with data.handbook as handbook with input as asking(["Secretary"])
	not answer.allow
	object.keys(answer.reasons) == {"not-locked"}
	left_open := locking.decision with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.locks as once_checked("open")
		with input as asking(["Secretary"])
	left_open == answer
}

test_whoever_checks_it_may_lock_it_and_any_officer if {
	every roles in [["Credentialing Committee"], ["Secretary"]] {
		locking.decision.allow with data.handbook as handbook
			with data.org.fairgarden.accounts.policies.locks as once_checked("locked")
			with data.org.fairgarden.accounts.policies.checkers as checked_by_the_committee
			with input as asking(roles)
	}
}

test_words_that_are_not_those_of_the_id_lock_nothing if {
	reworded := {"decision": {"outcome": "locked", "label": "theirs to change", "any_of": [], "missing": []}}
	answer := locking.decision with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.locks as reworded
		with input as asking(["Secretary"])
	object.keys(answer.reasons) == {"not-locked"}
}

test_nobody_else_may_lock_it if {
	answer := locking.decision with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.locks as once_checked("locked")
		with data.org.fairgarden.accounts.policies.checkers as checked_by_the_committee
		with input as asking(["Greeter"])
	not answer.allow
	object.keys(answer.reasons) == {"not-theirs"}
}

# "Our clerk", who holds no position the documents have, and is no committee.
test_an_officer_may_where_it_is_left_to_somebody_who_is_no_role_here if {
	nobody_here := {"decision": {"outcome": "whoever", "label": "our clerk", "missing": []}}
	locking.decision.allow with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.locks as once_checked("locked")
		with data.org.fairgarden.accounts.policies.checkers as nobody_here
		with input as asking(["Secretary"])
	not locking.decision.allow with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.locks as once_checked("locked")
		with data.org.fairgarden.accounts.policies.checkers as nobody_here
		with input as asking(["our clerk"])
}

test_without_roles_or_a_detail_nobody_may if {
	answer := locking.decision with data.handbook as handbook with input as {"facts": {}}
	answer == {"allow": false, "reasons": {}, "missing": ["roles", "which-detail"]}
}

# An organization that this one is a part of has a rule on it as well.
test_each_of_several_may_where_another_organization_has_a_rule if {
	several := {
		"outcome": "whoever",
		"label": "the clerk or the Credentialing Committee",
		"any_of": ["position:clerk", "committee:credentialing-committee"],
		"missing": [],
	}
	locking.decision.allow with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.locks as once_checked("locked")
		with data.org.fairgarden.accounts.policies.checkers as {"decision": nearest_test.together(several)}
		with input as asking(["Credentialing Committee"])
}

test_it_is_not_locked_where_its_own_words_changed_whatever_another_organization_has if {
	reworded := {"outcome": "locked", "label": "theirs to change", "any_of": [], "missing": []}
	answer := locking.decision with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.locks as {"decision": nearest_test.together(reworded)}
		with data.org.fairgarden.accounts.policies.checkers as checked_by_the_committee
		with input as asking(["Secretary"])
	object.keys(answer.reasons) == {"not-locked"}
}
