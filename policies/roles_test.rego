package org.fairgarden.authorities.policies.roles_test

import data.org.fairgarden.authorities.policies.roles
import rego.v1

# A Garden Committee that is the Records Committee since, and a new one of its
# old name; and a Secretary who is the Recording Secretary since, and a new one.
renamed := {"maple": {
	"organization": {},
	"committees": {
		"garden-committee": {"name": "Records Committee"},
		"garden-committee-2": {"name": "Garden Committee"},
		"welcome": {"name": "Welcome Committee"},
	},
	"positions": {
		"secretary": {"title": "Recording Secretary", "on": ["committee:garden-committee"]},
		"secretary-2": {"title": "Secretary", "on": []},
		"treasurer": {"title": "Bookkeeper", "on": []},
	},
}}

test_a_committee_is_the_one_called_that_now if {
	garden_committee := roles.are with data.handbook as renamed
		with input as {"facts": {"roles": ["Garden Committee"]}}
	garden_committee == {"committee:garden-committee-2"}
	records_committee := roles.are with data.handbook as renamed
		with input as {"facts": {"roles": ["Records Committee"]}}
	records_committee == {"committee:records-committee", "committee:garden-committee"}
}

test_a_position_is_the_one_called_that_now if {
	secretary := roles.are with data.handbook as renamed with input as {"facts": {"roles": ["Secretary"]}}
	secretary == {"position:secretary-2", "committee:secretary"}
	recording_secretary := roles.are with data.handbook as renamed
		with input as {"facts": {"roles": ["Recording Secretary"]}}
	recording_secretary == {"position:secretary", "committee:garden-committee", "committee:recording-secretary"}
}

# Nothing else goes by it: the service may know it by what it was called first.
test_an_id_counts_where_nothing_else_goes_by_it if {
	treasurer := roles.are with data.handbook as renamed with input as {"facts": {"roles": ["treasurer"]}}
	treasurer == {"position:treasurer", "committee:treasurer"}
	welcome := roles.are with data.handbook as renamed with input as {"facts": {"roles": ["welcome"]}}
	welcome == {"committee:welcome"}
	garden_committee_2 := roles.are with data.handbook as renamed
		with input as {"facts": {"roles": ["garden-committee-2"]}}
	garden_committee_2 == {"committee:garden-committee-2"}
}
