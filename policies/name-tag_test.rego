package org.fairgarden.accounts.policies["name-tag_test"]

import data.org.fairgarden.accounts.policies["name-tag"] as name_tag
import rego.v1

handbook := {"maple": {
	"organization": {"leads": "both"},
	"committees": {
		"finance-committee": {"name": "Finance Committee"},
		"garden-committee": {"name": "Garden Committee"},
	},
	"positions": {
		"treasurer": {"title": "Treasurer", "on": ["officers", "executive", "committee:finance-committee"]},
		"secretary": {"title": "Recording Secretary", "on": ["officers", "executive"]},
		"head-gardener": {"title": "Head Gardener", "on": ["committee:garden-committee"]},
	},
}}

# As the documents of an organization that uses three colors say it, in the order in which they count.
colors := [
	{"color": "orange", "role": "position:treasurer", "name": "Treasurer"},
	{"color": "purple", "role": "position:secretary", "name": "Recording Secretary"},
	{"color": "orange", "role": "committee:finance-committee", "name": "Finance Committee"},
	{"color": "green", "role": "committee:garden-committee", "name": "Garden Committee"},
]

saying(some_colors, everybody_else) := {"decision": {
	"statement": "Name tags are orange for the treasurer.",
	"terms": {"everybody-else": everybody_else},
	"colors": some_colors,
}}

asking(roles) := {"facts": {"roles": roles}}

test_a_role_has_its_color_and_the_tag_says_which if {
	orange := {"color": "orange", "role": "Treasurer"}
	green := {"color": "green", "role": "Garden Committee"}
	every held, tag in {
		"Treasurer": orange,
		"treasurer": orange,
		"The Treasurer": orange,
		"Garden Committee": green,
		"garden-committee": green,
	} {
		answer := name_tag.decision with data.handbook as handbook
			with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying(colors, "white")
			with input as asking([held])
		answer == {"statement": "Name tags are orange for the treasurer.", "terms": tag, "missing": []}
	}
}

test_a_role_is_known_by_what_it_is_called_now_and_by_its_id if {
	every held in ["Recording Secretary", "recording-secretary", "secretary"] {
		answer := name_tag.decision with data.handbook as handbook
			with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying(colors, "white")
			with input as asking([held])
		answer.terms == {"color": "purple", "role": "Recording Secretary"}
	}
}

test_somebody_on_a_committee_by_their_position_has_its_color if {
	answer := name_tag.decision with data.handbook as handbook
		with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying(colors, "white")
		with input as asking(["Head Gardener"])
	answer.terms == {"color": "green", "role": "Garden Committee"}
}

test_somebody_with_two_roles_has_the_color_that_counts_first if {
	secretary := name_tag.decision with data.handbook as handbook
		with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying(colors, "white")
		with input as asking(["Finance Committee", "Garden Committee", "Recording Secretary"])
	secretary.terms == {"color": "purple", "role": "Recording Secretary"}
	on_two_committees := name_tag.decision with data.handbook as handbook
		with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying(colors, "white")
		with input as asking(["Garden Committee", "Finance Committee"])
	on_two_committees.terms == {"color": "orange", "role": "Finance Committee"}
}

test_whoever_is_in_none_has_everybody_elses if {
	every roles in [[], ["Greeter"], ["Rules Committee"]] {
		every color in ["white", "purple"] {
			answer := name_tag.decision with data.handbook as handbook
				with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying(colors, color)
				with input as asking(roles)
			answer.terms == {"color": color}
		}
	}
}

test_what_is_for_every_member_says_no_role_and_counts_where_it_is if {
	with_everybody := array.concat(colors, [{"color": "purple", "role": "membership"}])
	in_none := name_tag.decision with data.handbook as handbook
		with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying(with_everybody, "white")
		with input as asking([])
	in_none.terms == {"color": "purple"}
	on_a_committee := name_tag.decision with data.handbook as handbook
		with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying(with_everybody, "white")
		with input as asking(["Garden Committee"])
	on_a_committee.terms == {"color": "green", "role": "Garden Committee"}
}

test_an_officer_is_asked_for_by_their_office if {
	for_officers := [{"color": "red", "role": "officers", "name": "Officer"}]
	every held, tag in {
		"Recording Secretary": {"color": "red", "role": "Recording Secretary"},
		"officer": {"color": "red", "role": "Officer"},
		"Head Gardener": {"color": "white"},
	} {
		answer := name_tag.decision with data.handbook as handbook
			with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying(for_officers, "white")
			with input as asking([held])
		answer.terms == tag
	}
	with_two_offices := name_tag.decision with data.handbook as handbook
		with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying(for_officers, "white")
		with input as asking(["Treasurer", "Recording Secretary"])
	with_two_offices.terms.role == "Recording Secretary"
}

test_an_officer_is_whoever_is_on_the_executive_body_where_nobody_is_said_to_be_one if {
	executive := {"maple": {
		"organization": {"executive": "Steering Committee"},
		"positions": {"president": {"title": "President", "on": ["executive"]}},
	}}
	for_officers := [{"color": "red", "role": "officers", "name": "Officer"}]
	answer := name_tag.decision with data.handbook as executive
		with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying(for_officers, "white")
		with input as asking(["President"])
	answer.terms == {"color": "red", "role": "President"}
}

# As organizations write them that call everything by other names than English ones.
test_a_role_is_known_in_any_language if {
	jardin := {"jardin": {
		"organization": {},
		"committees": {"comite-de-finanzas": {"name": "Comité de Finanzas"}},
		"positions": {
			"tesorera": {"title": "Tesorera", "on": ["officers"]},
			"position-2": {"title": "財務", "on": ["officers"]},
		},
	}}
	in_other_words := [
		{"color": "orange", "role": "position:tesorera", "name": "Tesorera"},
		{"color": "blue", "role": "position:position-2", "name": "財務"},
		{"color": "orange", "role": "committee:comite-de-finanzas", "name": "Comité de Finanzas"},
	]
	every held, tag in {
		"tesorera": {"color": "orange", "role": "Tesorera"},
		"財務": {"color": "blue", "role": "財務"},
		"COMITÉ DE FINANZAS": {"color": "orange", "role": "Comité de Finanzas"},
	} {
		answer := name_tag.decision with data.handbook as jardin
			with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying(in_other_words, "white")
			with input as asking([held])
		answer.terms == tag
	}
}

# "Our greeter", who holds no position the documents have, and is no committee: no role is written for them.
test_words_that_are_nobody_color_no_tag if {
	every held in ["our greeter", "Treasurer"] {
		answer := name_tag.decision with data.handbook as handbook
			with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying([], "white")
			with input as asking([held])
		answer.terms == {"color": "white"}
	}
}

test_there_is_no_answer_where_the_documents_do_not_say if {
	not name_tag.decision with data.handbook as handbook with input as asking(["Treasurer"])
}

test_without_roles_it_settles_nothing if {
	every told in [{"facts": {}}, {"facts": {"roles": "Treasurer"}}, {}] {
		answer := name_tag.decision with data.handbook as handbook
			with data.org.fairgarden.accounts.policies["name-tag-colors"] as saying(colors, "white")
			with input as told
		answer.terms == {}
		answer.missing == ["roles"]
	}
}

# A land trust that says so for its gardens as well, and a garden that says so for itself: the trust's comes first.
test_where_two_organizations_say_the_furthest_comes_first if {
	both := {"decision": {
		"statement": "Both.",
		"terms": {"everybody-else": "white"},
		"by": [
			{"layer": 1, "decision": {"colors": [{"color": "blue", "role": "position:treasurer", "name": "Treasurer"}]}},
			{"layer": 2, "decision": {"colors": colors}},
			{"layer": 3, "decision": {}},
		],
	}}
	every held, tag in {
		"Treasurer": {"color": "blue", "role": "Treasurer"},
		"Garden Committee": {"color": "green", "role": "Garden Committee"},
	} {
		answer := name_tag.decision with data.handbook as handbook
			with data.org.fairgarden.accounts.policies["name-tag-colors"] as both
			with input as asking([held])
		answer.terms == tag
	}
}
