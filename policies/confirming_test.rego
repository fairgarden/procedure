package org.fairgarden.membership.policies.confirming_test

import data.org.fairgarden.membership.policies.confirming
import rego.v1

# Two gardens side by side, each for a tenant of its own, and the land trust both follow.
handbook := {
	"maple": {
		"organization": {
			"tenants": ["maple"],
			"origins": [{"id": "trust", "name": "The Land Trust", "kind": "parent"}],
			"executive": "Steering Committee",
		},
		"committees": {"welcome": {"name": "Welcome Committee"}},
		"positions": {
			"president": {"title": "President", "on": ["officers"]},
			"greeter": {"title": "The Garden Greeter", "on": ["committee:welcome"]},
			"treasurer": {"title": "Treasurer", "on": ["executive"]},
		},
	},
	"oak": {
		"organization": {
			"tenants": ["oak"],
			"origins": [{"id": "trust", "name": "The Land Trust", "kind": "parent"}],
		},
		"positions": {"caretaker": {"title": "Caretaker", "on": ["officers"]}},
	},
	"trust": {
		"organization": {},
		"positions": {"executive-director": {"title": "Executive Director", "on": ["officers"]}},
	},
}

# Asking for somebody at Maple, by their roles.
maple(roles) := {"tenant": "maple", "facts": {"roles": roles}}

# Whoever looks over an applicant, as the documents say.
left_to(authority) := {"decision": {"outcome": "whoever", "label": "whoever", "authority": authority, "missing": []}}

test_an_officer_may if {
	confirming.decision.allow with data.handbook as handbook with input as maple(["President"])
	confirming.decision.allow with data.handbook as handbook with input as maple(["officers"])
}

test_nobody_else_may_where_the_documents_do_not_say if {
	some roles in [[], ["greeter"], ["treasurer"], ["committee"]]
	answer := confirming.decision with data.handbook as handbook with input as maple(roles)
	not answer.allow
	object.keys(answer.reasons) == {"not-theirs"}
}

test_whoever_the_documents_leave_it_to_may if {
	some authority, roles in {
		"position:greeter": ["the garden greeter"],
		"committee:welcome": ["Welcome"],
		"executive": ["treasurer"],
	}
	confirming.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies.applicants as left_to(authority)
		with input as maple(roles)
}

test_a_committee_or_the_executive_body_goes_by_its_name if {
	some authority, roles in {
		"committee:welcome": ["the welcome committee"],
		"executive": ["Steering Committee"],
	}
	confirming.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies.applicants as left_to(authority)
		with input as maple(roles)
}

# Only of a board there is, and the executive committee by what most call it where nothing else is said.
test_a_board_goes_by_its_name_where_there_is_one if {
	left := left_to("board")
	led := {"trust": {"organization": {"leads": "both", "board": "Board of Trustees"}}}
	confirming.decision.allow with data.handbook as led
		with data.org.fairgarden.membership.policies.applicants as left
		with input as {"facts": {"roles": ["The Board of Trustees"]}}
	not confirming.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies.applicants as left
		with input as maple(["Board of Directors"])
	confirming.decision.allow with data.handbook as led
		with data.org.fairgarden.membership.policies.applicants as left_to("executive")
		with input as {"facts": {"roles": ["Executive Committee"]}}
}

test_somebody_on_the_committee_by_their_position_may if {
	confirming.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies.applicants as left_to("committee:welcome")
		with input as maple(["greeter"])
}

# "Our greeter", who holds no position the documents have, and is no committee.
test_an_officer_may_where_it_is_left_to_somebody_who_is_no_role_here if {
	nobody_here := {"decision": {"outcome": "whoever", "label": "our greeter", "missing": []}}
	confirming.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies.applicants as nobody_here
		with input as maple(["President"])
	answer := confirming.decision with data.handbook as handbook
		with data.org.fairgarden.membership.policies.applicants as nobody_here
		with input as maple(["our greeter"])
	not answer.allow
	object.keys(answer.reasons) == {"not-theirs"}
}

test_another_tenants_officer_and_a_parents_are_none_here if {
	not confirming.decision.allow with data.handbook as handbook with input as maple(["caretaker"])
	not confirming.decision.allow with data.handbook as handbook with input as maple(["executive-director"])
	not confirming.decision.allow with data.handbook as handbook with input as {"facts": {"roles": ["caretaker"]}}
}

test_without_roles_nobody_may if {
	answer := confirming.decision with data.handbook as handbook with input as {"tenant": "maple", "facts": {}}
	answer == {"allow": false, "reasons": {}, "missing": ["roles"]}
}
