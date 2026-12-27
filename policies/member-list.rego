# METADATA
# title: Who may see the list of members
# description: >-
#   The standard policy membership.fairgarden.org/policies/member-list, as
#   procedure answers it for any organization: from what its documents say of
#   whom the list is for, and of who holds which position. Asked of a member,
#   with their roles and whether they are on probation, it answers whether they
#   may see it. It is for every member, unless the documents say that it is for
#   those whose probation is over, or for somebody by name. An officer always
#   may.
package org.fairgarden.membership.policies["member-list"]

import data.org.fairgarden.authorities.policies.roles
import data.org.fairgarden.membership.policies["list-readers"] as readers
import rego.v1

# Whoever the documents name: one role, or any of several.
named contains role if {
	role := object.get(readers.decision, "authority", null)
	role != null
}

named contains role if some role in object.get(readers.decision, "any_of", [])

# What the answer stands for by its id, unless its words name somebody, or are
# not those of the id any more: `any_of` is there, and empty, where they are not.
stands_for := object.get(readers.decision, "outcome", null) if {
	count(named) == 0
	object.get(readers.decision, "any_of", null) == null
}

# Whom it is for, as the documents have it: every member, those who are members in full, or whoever is named.
for_everybody if not readers.decision

for_everybody if stands_for == "every-member"

for_everybody if "membership" in named

in_full if stands_for == "members-in-full"

# Whoever may, where it is not for everybody: an officer, and whoever the documents leave it to.
may contains "officers"

may contains role if some role in named

on_probation if input.facts["on-probation"]

told_probation if is_boolean(input.facts["on-probation"])

missing contains fact if some fact in object.get(readers.decision, "missing", [])

missing contains "roles" if {
	not for_everybody
	not roles.told_roles
}

missing contains "on-probation" if {
	in_full
	not told_probation
}

is_theirs if count(may & roles.are) > 0

reasons["on-probation"] := "Their probation is over." if {
	count(missing) == 0
	in_full
	on_probation
	not is_theirs
}

# As what has to be so of somebody it is for, by the words the documents have for whoever else that is.
reasons["not-theirs"] := or_somebody_named if {
	count(missing) == 0
	not for_everybody
	not in_full
	not is_theirs
}

default or_somebody_named := "They are an officer."

or_somebody_named := $"They are an officer, or somebody else it is for: {readers.decision.label}." if {
	count(named - {"officers"}) > 0
}

default allow := false

allow if {
	count(missing) == 0
	count(reasons) == 0
}

# METADATA
# title: Who may see the list of members
# description: >-
#   Whether a member may see the list of members: every member may, unless the
#   documents say that it is for fewer of them. An officer always may.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "membership.fairgarden.org/policies/member-list"
decision := {"allow": allow, "reasons": reasons, "missing": sort(missing)}
