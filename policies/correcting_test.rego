package org.fairgarden.accounts.policies.correcting_test

import data.org.fairgarden.accounts.policies.correcting
import rego.v1

handbook := {"maple": {
	"organization": {},
	"committees": {"credentialing-committee": {"name": "Credentialing Committee"}},
	"positions": {"secretary": {"title": "Secretary", "on": ["officers"]}},
}}

asking(roles, asked) := {"facts": {"roles": roles, "which-detail": "address", "person-asked": asked}}

# Who puts it right, as the documents say.
left_to_the_committee := {"decision": {
	"outcome": "whoever",
	"label": "the Credentialing Committee",
	"authority": "committee:credentialing-committee",
	"missing": [],
}}

left_to_them := {"decision": {"outcome": "themselves", "label": "nobody but them", "missing": []}}

test_an_officer_may_once_they_asked_where_the_documents_do_not_say if {
	correcting.decision.allow with data.handbook as handbook with input as asking(["Secretary"], true)
	answer := correcting.decision with data.handbook as handbook with input as asking(["Secretary"], false)
	not answer.allow
	object.keys(answer.reasons) == {"not-asked"}
}

test_nobody_else_may_where_the_documents_do_not_say if {
	answer := correcting.decision with data.handbook as handbook
		with input as asking(["Credentialing Committee"], true)
	not answer.allow
	object.keys(answer.reasons) == {"not-theirs"}
}

test_whoever_the_documents_leave_it_to_may_and_any_officer if {
	every roles in [["Credentialing Committee"], ["Secretary"]] {
		every asked in [true, false] {
			correcting.decision.allow with data.handbook as handbook
				with data.org.fairgarden.accounts.policies.corrections as left_to_the_committee
				with input as asking(roles, asked)
		}
	}
	not correcting.decision.allow with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.corrections as left_to_the_committee
		with input as asking(["Greeter"], true)
}

# "Our clerk", who holds no position the documents have, and is no committee.
test_an_officer_may_where_it_is_left_to_somebody_who_is_no_role_here if {
	nobody_here := {"decision": {"outcome": "whoever", "label": "our clerk", "missing": []}}
	correcting.decision.allow with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.corrections as nobody_here
		with input as asking(["Secretary"], true)
	not correcting.decision.allow with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.corrections as nobody_here
		with input as asking(["our clerk"], true)
}

test_nobody_may_where_it_is_theirs_alone if {
	every asked in [true, false] {
		answer := correcting.decision with data.handbook as handbook
			with data.org.fairgarden.accounts.policies.corrections as left_to_them
			with input as asking(["Secretary"], asked)
		not answer.allow
		object.keys(answer.reasons) == {"theirs-alone"}
	}
}

test_whoever_the_words_name_wins_over_what_the_id_stood_for if {
	several := {"decision": {
		"outcome": "themselves",
		"label": "the secretary or the Credentialing Committee",
		"any_of": ["position:secretary", "committee:credentialing-committee"],
		"missing": [],
	}}
	correcting.decision.allow with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.corrections as several
		with input as asking(["Credentialing Committee"], false)
}

test_words_that_are_nobody_let_nobody_in if {
	unread := {"decision": {"outcome": "whoever", "label": "the secretary, once two agree", "any_of": [], "missing": []}}
	answer := correcting.decision with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.corrections as unread
		with input as asking(["Secretary"], true)
	object.keys(answer.reasons) == {"theirs-alone"}
}

test_without_what_it_has_to_know_nobody_may if {
	answer := correcting.decision with data.handbook as handbook with input as {"facts": {}}
	answer == {"allow": false, "reasons": {}, "missing": ["person-asked", "roles", "which-detail"]}
}

test_what_the_documents_have_to_know_is_missing_too if {
	answer := correcting.decision with data.handbook as handbook
		with data.org.fairgarden.accounts.policies.corrections as {"decision": {"missing": ["hour"]}}
		with input as asking(["Secretary"], true)
	answer == {"allow": false, "reasons": {}, "missing": ["hour"]}
}
