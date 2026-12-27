package org.fairgarden.membership.policies["dues-keeping_test"]

import data.org.fairgarden.membership.policies["dues-keeping"] as keeping
import rego.v1

handbook := {"maple": {
	"organization": {},
	"committees": {"finance-committee": {"name": "Finance Committee"}},
	"positions": {
		"secretary": {"title": "Secretary", "on": ["officers"]},
		"bookkeeper": {"title": "Bookkeeper", "on": []},
	},
}}

asking(roles) := {"facts": {"roles": roles}}

# Whose the record is, as the documents say.
left_to(says) := {"decision": object.union({"outcome": "whoever", "label": "whoever", "missing": []}, says)}

test_an_officer_may_and_nobody_else_where_the_documents_do_not_say if {
	keeping.decision.allow with data.handbook as handbook with input as asking(["Secretary"])
	every roles in [[], ["Bookkeeper"], ["Finance Committee"]] {
		answer := keeping.decision with data.handbook as handbook with input as asking(roles)
		not answer.allow
		object.keys(answer.reasons) == {"not-theirs"}
	}
}

test_whoever_it_is_left_to_may_each_of_them_and_any_officer if {
	either := {"any_of": ["position:bookkeeper", "committee:finance-committee"]}
	every says in [{"authority": "position:bookkeeper"}, either] {
		every roles in [["Bookkeeper"], ["Secretary"]] {
			keeping.decision.allow with data.handbook as handbook
				with data.org.fairgarden.membership.policies["dues-keepers"] as left_to(says)
				with input as asking(roles)
		}
	}
	keeping.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies["dues-keepers"] as left_to({"any_of": ["committee:finance-committee"]})
		with input as asking(["Finance Committee"])
}

test_an_officer_may_where_it_is_left_to_somebody_who_is_no_role_here if {
	keeping.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies["dues-keepers"] as left_to({})
		with input as asking(["Secretary"])
	not keeping.decision.allow with data.handbook as handbook
		with data.org.fairgarden.membership.policies["dues-keepers"] as left_to({})
		with input as asking(["our clerk"])
}

test_without_roles_nobody_may if {
	answer := keeping.decision with data.handbook as handbook with input as {"facts": {}}
	answer == {"allow": false, "reasons": {}, "missing": ["roles"]}
}
