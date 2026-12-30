# METADATA
# title: Who may keep the record of dues
# description: >-
#   The standard policy membership.fairgarden.org/policies/dues-keeping, as
#   procedure answers it for any organization: from what its documents say of
#   whose the record of who has paid is, and of who holds which position. Asked
#   with the roles somebody has, as the service that assigns them names them, it
#   answers whether they may see and keep it. Whoever it is left to may, and any
#   officer: so where the documents do not say, the officers do.
package org.fairgarden.membership.policies["dues-keeping"]

import data.org.fairgarden.authorities.nearest
import data.org.fairgarden.authorities.policies.roles
import data.org.fairgarden.membership.policies["dues-keepers"] as keepers
import rego.v1

# What the organization's own rule says, where another that it is a part of has one as well.
default own := {}

own := nearest.own(keepers.decision)

# Whoever may: an officer, and whoever the documents leave it to.
may contains "officers"

may contains role if some role in nearest.named(own)

missing contains "roles" if not roles.told_roles

reasons["not-theirs"] := "An officer does this, or whoever the documents leave it to." if {
	roles.told_roles
	count(may & roles.are) == 0
}

default allow := false

allow if {
	count(missing) == 0
	count(reasons) == 0
}

# METADATA
# title: Who may keep the record of dues
# description: >-
#   Whether somebody may see and keep the record of who has paid their dues:
#   whoever the documents leave it to may, and any officer.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "membership.fairgarden.org/policies/dues-keeping"
decision := {"allow": allow, "reasons": reasons, "missing": sort(missing)}
