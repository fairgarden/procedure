package org.fairgarden.procedure.policies.administering_test

import data.org.fairgarden.procedure.policies.administering
import rego.v1

handbook := {"maple": {
	"organization": {},
	"positions": {
		"president": {"title": "President", "on": ["officers"]},
		"greeter": {"title": "The Garden Greeter", "on": ["committee:membership"]},
		"treasurer": {"title": "Treasurer", "on": ["executive"]},
	},
}}

# Asking for somebody, by their roles, about Members.
asking(roles) := {"facts": {"which-app": "members", "roles": roles}}

# Whoever looks after it, as the documents say.
left_to(authority) := {"decision": {"outcome": "whoever", "label": "whoever", "authority": authority, "missing": []}}

test_an_officer_may if {
	administering.decision.allow with data.handbook as handbook with input as asking(["President"])
}

test_whoever_leads_may_where_the_documents_name_no_officers if {
	leads := {"maple": {"organization": {}, "positions": {
		"chair": {"title": "Chair", "on": ["executive"]},
		"greeter": {"title": "Greeter", "on": ["committee:membership"]},
	}}}
	administering.decision.allow with data.handbook as leads with input as asking(["chair"])
	not administering.decision.allow with data.handbook as leads with input as asking(["greeter"])
}

test_nobody_else_may_where_the_documents_do_not_say if {
	some roles in [[], ["greeter"], ["treasurer"]]
	answer := administering.decision with data.handbook as handbook with input as asking(roles)
	not answer.allow
	object.keys(answer.reasons) == {"not-theirs"}
}

test_whoever_looks_after_it_may if {
	some authority, roles in {
		"position:greeter": ["the garden greeter"],
		"committee:membership": ["Membership"],
		"executive": ["treasurer"],
	}
	administering.decision.allow with data.handbook as handbook
		with data.org.fairgarden.procedure.policies.apps as left_to(authority)
		with input as asking(roles)
}

# "Our webmaster", who holds no position the documents have, and is no committee.
test_an_officer_may_where_it_is_left_to_somebody_who_is_no_role_here if {
	nobody_here := {"decision": {"outcome": "whoever", "label": "our webmaster", "missing": []}}
	administering.decision.allow with data.handbook as handbook
		with data.org.fairgarden.procedure.policies.apps as nobody_here
		with input as asking(["President"])
	answer := administering.decision with data.handbook as handbook
		with data.org.fairgarden.procedure.policies.apps as nobody_here
		with input as asking(["our webmaster"])
	not answer.allow
	object.keys(answer.reasons) == {"not-theirs"}
}

test_somebody_on_the_committee_by_their_position_may if {
	administering.decision.allow with data.handbook as handbook
		with data.org.fairgarden.procedure.policies.apps as left_to("committee:membership")
		with input as asking(["greeter"])
}

test_it_says_what_it_was_not_told if {
	answer := administering.decision with data.handbook as handbook with input as {"facts": {"roles": ["President"]}}
	not answer.allow
	answer.missing == ["which-app"]
}
