package org.fairgarden.accounts.policies.verifying_test

import data.org.fairgarden.accounts.policies.verifying
import data.org.fairgarden.authorities.nearest_test
import rego.v1

handbook := {"maple": {
	"organization": {},
	"committees": {"credentialing-committee": {"name": "Credentialing Committee"}},
	"positions": {
		"secretary": {"title": "Secretary", "on": ["officers"]},
		"clerk": {"title": "Clerk", "on": ["committee:credentialing-committee"]},
		"greeter": {"title": "Greeter", "on": []},
	},
}}

asking(roles) := {"facts": {"roles": roles, "which-detail": "legal-name"}}

# Whoever checks it, as the documents say.
left_to(authority) := {"decision": {"outcome": "whoever", "label": "whoever", "authority": authority, "missing": []}}

test_an_officer_may if {
	some roles in [["Secretary"], ["officers"]]
	verifying.decision.allow with data.handbook as handbook with input as asking(roles)
}

test_nobody_else_may_where_the_documents_do_not_say if {
	every roles in [[], ["Greeter"], ["Credentialing Committee"]] {
		answer := verifying.decision with data.handbook as handbook with input as asking(roles)
		not answer.allow
		object.keys(answer.reasons) == {"not-theirs"}
	}
}

test_whoever_the_documents_leave_it_to_may if {
	every authority, roles in {
		"committee:credentialing-committee": ["The Credentialing Committee"],
		"position:greeter": ["greeter"],
	} {
		verifying.decision.allow with data.handbook as handbook
			with data.org.fairgarden.accounts.policies.checkers as left_to(authority)
			with input as asking(roles)
	}
}

test_any_of_several_may if {
	several := {"decision": {
		"outcome": "whoever",
		"label": "the greeter or the Credentialing Committee",
		"any_of": ["position:greeter", "committee:credentialing-committee"],
		"missing": [],
	}}
	every roles in [["Greeter"], ["Credentialing Committee"], ["Secretary"]] {
		verifying.decision.allow with data.handbook as handbook
			with data.org.fairgarden.accounts.policies.checkers as several
			with input as asking(roles)
	}
	not verifying.decision.allow with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.checkers as several
		with input as asking([])
}

test_somebody_on_the_committee_by_their_position_may if {
	verifying.decision.allow with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.checkers as left_to("committee:credentialing-committee")
		with input as asking(["Clerk"])
}

test_an_officer_may_whoever_it_is_left_to if {
	verifying.decision.allow with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.checkers as left_to("position:greeter")
		with input as asking(["Secretary"])
}

# "Our clerk", who holds no position the documents have, and is no committee.
test_an_officer_may_where_it_is_left_to_somebody_who_is_no_role_here if {
	nobody_here := {"decision": {"outcome": "whoever", "label": "our clerk", "missing": []}}
	verifying.decision.allow with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.checkers as nobody_here
		with input as asking(["Secretary"])
	not verifying.decision.allow with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.checkers as nobody_here
		with input as asking(["our clerk"])
}

test_without_roles_or_a_detail_nobody_may if {
	answer := verifying.decision with data.handbook as handbook with input as {"facts": {}}
	answer == {"allow": false, "reasons": {}, "missing": ["roles", "which-detail"]}
}

# An organization that this one is a part of has a rule on it as well.
test_each_of_several_may_where_another_organization_has_a_rule if {
	several := {
		"outcome": "whoever",
		"label": "the greeter or the Credentialing Committee",
		"any_of": ["position:greeter", "committee:credentialing-committee"],
		"missing": [],
	}
	every roles in [["Greeter"], ["Credentialing Committee"], ["Secretary"]] {
		verifying.decision.allow with data.handbook as handbook
			with data.org.fairgarden.accounts.policies.checkers as {"decision": nearest_test.together(several)}
			with input as asking(roles)
	}
}
