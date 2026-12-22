package org.fairgarden.procedure.policies.binding_test

import data.org.fairgarden.procedure.policies.binding
import rego.v1

# A land trust that licenses its gardens, each bound to the license agreement by
# being a licensee; one of them, bound to its financial controls on terms of its
# own, with a fiscal sponsorship agreement that is authorized and not signed yet.
# And a garden that follows it, with an affiliate of its own.
handbook := {
	"trust": {
		"organization": {},
		"affiliations": {
			"licensee": {"name": "Licensee", "bound_to": {"licensees": [
				"finances.fairgarden.org/policies/petty-cash-fund",
				"keeping-a-key",
				"petty-cash",
			]}},
			"member-garden": {"name": "Member Garden"},
		},
		"affiliates": {
			"maple": {
				"name": "Maple Street Garden",
				"affiliations": ["licensee", "member-garden"],
				"bound_to": {"maples-controls": ["finances.fairgarden.org/policies/petty-cash-fund", "petty-cash"]},
				"authorized_to": {"maples-sponsorship": ["remaining-funds"]},
			},
			"birch": {
				"name": "Birch Street Garden",
				"affiliations": ["licensee"],
				"bound_to": {"birchs-controls": ["petty-cash"]},
				"authorized_to": {"birchs-controls": ["keeping-a-key"]},
				"signed_terms": {"birchs-controls": {"largest-fund": 75}},
			},
			"elm": {"name": "Elm Street Garden", "affiliations": ["licensee"]},
			"oak": {"name": "Oak Street Garden", "affiliations": []},
		},
		"policies": {
			"licensees": {"terms": {"largest-fund": 50, "notice": 30}},
			"maples-controls": {"terms": {"largest-fund": 100, "petty-cash-approved": true}},
			"birchs-controls": {"terms": {"largest-fund": 500, "petty-cash-approved": false}},
			"maples-sponsorship": {"terms": {"fee": 0}},
		},
	},
	"garden": {
		"organization": {"origins": [{"id": "trust", "name": "The Land Trust", "kind": "parent"}]},
		"affiliates": {"school": {"name": "The School", "affiliations": []}},
	},
}

asking(affiliate, policy) := {"facts": {"affiliate": affiliate, "policy": policy}}

test_bound_by_what_it_is if {
	answer := binding.decision with data.handbook as handbook
		with input as asking("elm", "keeping-a-key")
	answer == {
		"allow": true,
		"reasons": {},
		"missing": [],
		"terms": {"largest-fund": 50, "notice": 30},
		"bindings": ["licensees"],
	}
}

test_on_terms_of_its_own_before_everyones if {
	answer := binding.decision with data.handbook as handbook
		with input as asking("maple", "petty-cash")
	answer.allow
	answer.terms == {"largest-fund": 100, "petty-cash-approved": true, "notice": 30}
	answer.bindings == ["licensees", "maples-controls"]
}

test_by_the_standard_a_policy_fills if {
	answer := binding.decision with data.handbook as handbook
		with input as asking("maple", "finances.fairgarden.org/policies/petty-cash-fund")
	answer.terms["largest-fund"] == 100
}

test_not_until_both_sides_have_signed if {
	answer := binding.decision with data.handbook as handbook
		with input as asking("maple", "remaining-funds")
	not answer.allow
	object.keys(answer.reasons) == {"not-in-effect"}
	answer.terms == {}
}

test_as_it_was_signed_until_what_changed_is_too if {
	answer := binding.decision with data.handbook as handbook
		with input as asking("birch", "petty-cash")
	answer.allow
	answer.terms == {"largest-fund": 75, "notice": 30}
}

test_not_bound if {
	every affiliate, policy in {"oak": "petty-cash", "elm": "remaining-funds", "nobody": "petty-cash"} {
		answer := binding.decision with data.handbook as handbook
			with input as asking(affiliate, policy)
		answer.allow == false
		object.keys(answer.reasons) == {"not-bound"}
	}
}

test_an_affiliate_of_another_organization_here if {
	answer := binding.decision with data.handbook as handbook
		with input as asking("school", "petty-cash")
	object.keys(answer.reasons) == {"not-bound"}
}

test_missing_what_it_was_not_told if {
	answer := binding.decision with data.handbook as handbook
		with input as {"facts": {}}
	not answer.allow
	answer.missing == ["affiliate", "policy"]
	answer.reasons == {}
}
