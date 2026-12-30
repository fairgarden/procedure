package org.fairgarden.authorities.policies["position-keeping_test"]

import data.org.fairgarden.authorities.nearest_test
import data.org.fairgarden.authorities.policies["position-keeping"] as keeping
import rego.v1

handbook := {"maple": {
	"organization": {},
	"committees": {"records": {"name": "Records Committee"}},
	"positions": {
		"secretary": {"title": "Secretary", "on": ["officers"]},
		"treasurer": {"title": "Treasurer", "on": ["officers"]},
		"clerk": {"title": "Clerk", "on": []},
	},
}}

asking(roles) := {"facts": {"position": {"id": "greeter", "title": "Greeter"}, "elected": false, "roles": roles}}

left_to(says) := {"decision": object.union({"outcome": "whoever", "label": "whoever", "missing": []}, says)}

test_an_officer_may_and_nobody_else_where_the_documents_do_not_say if {
	keeping.decision.allow with data.handbook as handbook with input as asking(["Secretary"])
	every roles in [[], ["Clerk"], ["Records Committee"]] {
		answer := keeping.decision with data.handbook as handbook with input as asking(roles)
		not answer.allow
		object.keys(answer.reasons) == {"not-theirs"}
	}
}

test_whoever_it_is_left_to_may_each_of_them_and_any_officer if {
	either := {"any_of": ["position:clerk", "committee:records"]}
	every says in [{"authority": "position:clerk"}, either] {
		every roles in [["Clerk"], ["Treasurer"]] {
			keeping.decision.allow with data.handbook as handbook
				with data.org.fairgarden.accounts.policies["position-keepers"] as left_to(says)
				with input as asking(roles)
		}
	}
	keeping.decision.allow with data.handbook as handbook
		with data.org.fairgarden.accounts.policies["position-keepers"] as left_to(either)
		with input as asking(["Records Committee"])
}

test_the_same_for_a_position_somebody_is_elected_to if {
	elected := {"facts": {"position": {"id": "treasurer", "title": "Treasurer"}, "elected": true, "roles": ["Secretary"]}}
	keeping.decision.allow with data.handbook as handbook with input as elected
}

test_without_roles_nobody_may if {
	answer := keeping.decision with data.handbook as handbook with input as {"facts": {}}
	answer == {"allow": false, "reasons": {}, "missing": ["roles"]}
}

# An organization that this one is a part of has a rule on it as well.
test_each_of_several_may_where_another_organization_has_a_rule if {
	several := left_to({"any_of": ["position:clerk", "committee:records"]})
	rule := {"decision": nearest_test.together(several.decision)}
	every roles in [["Clerk"], ["Records Committee"], ["Treasurer"]] {
		keeping.decision.allow with data.handbook as handbook
			with data.org.fairgarden.accounts.policies["position-keepers"] as rule
			with input as asking(roles)
	}
}
