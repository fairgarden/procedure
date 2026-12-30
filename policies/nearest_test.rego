package org.fairgarden.authorities.nearest_test

import data.org.fairgarden.authorities.nearest
import rego.v1

# As an answer is put together where an organization that this one is a part of
# has a rule on the same thing, which leaves it to its own treasurer.
together(ours) := {
	"outcome": object.get(ours, "outcome", null),
	"label": object.get(ours, "label", null),
	"authority": object.get(ours, "authority", null),
	"missing": [],
	"terms": {},
	"conflicts": {},
	"by": [
		{"by": "handbook.trust.policies.rule.decision", "decision": theirs},
		{"by": "handbook.maple.policies.rule.decision", "decision": ours},
	],
}

theirs := {"outcome": "whoever", "label": "the treasurer", "authority": "position:treasurer", "missing": []}

ours := {
	"outcome": "whoever",
	"label": "the secretary or the Records Committee",
	"any_of": ["position:secretary", "committee:records"],
	"missing": [],
}

test_an_answer_of_one_organization_is_its_own if nearest.own(ours) == ours

test_of_two_it_is_the_last if nearest.own(together(ours)) == ours

test_the_other_counts_where_its_own_settles_nothing if {
	nearest.own(together({"outcome": null, "label": null})) == theirs
}

test_a_statement_is_its_own_too if {
	nearest.own({"statement": "Both.", "by": [
		{"by": "trust", "decision": {"terms": {"week": "first"}}},
		{"by": "maple", "decision": {"terms": {"week": "last"}}},
	]}) == {"terms": {"week": "last"}}
}

test_whoever_it_leaves_something_to if {
	nearest.named(ours) == {"position:secretary", "committee:records"}
	nearest.named(theirs) == {"position:treasurer"}
	nearest.named({"authority": null}) == set()
	nearest.named({"any_of": []}) == set()
}
