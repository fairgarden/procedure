package org.fairgarden.membership.facts["filling-an-office_test"]

import data.org.fairgarden.membership.facts["filling-an-office"] as empty_office
import rego.v1

president := {"title": "President", "on": ["officers"]}

secretary := {"title": "Secretary", "on": ["officers"]}

documents(positions) := {"maple": {
	"organization": {"leads": "executive"},
	"positions": positions,
}}

test_the_presidents_with_a_vice_president if {
	vice := {"title": "Vice President", "on": ["officers"]}
	positions := {"president": president, "vice-president": vice, "secretary": secretary}
	known := empty_office.known with input.facts.position as "president" with data.handbook as documents(positions)
	known == {"is-presidency": true, "has-vice-president": true}
	others := empty_office.known with input.facts.position as "secretary" with data.handbook as documents(positions)
	others == {"is-presidency": false, "has-vice-president": true}
}

test_without_one if {
	positions := {"president": president, "secretary": secretary}
	known := empty_office.known with input.facts.position as "president" with data.handbook as documents(positions)
	known == {"is-presidency": true, "has-vice-president": false}
}

test_nothing_is_known_of_a_position_there_is_not if {
	positions := {"president": president, "secretary": secretary}
	known := empty_office.known with input.facts.position as "beekeeper" with data.handbook as documents(positions)
	known == {}
}
