# METADATA
# title: Who may say that a detail was checked
# description: >-
#   The standard policy accounts.fairgarden.org/policies/verifying, as
#   procedure answers it for any organization: from what its documents say of
#   who checks somebody's details, and of who holds which position. Asked with
#   the detail and the roles somebody has, as the service that assigns them
#   names them, it answers whether they may say that it was checked. Whoever it
#   is left to may, and any officer: so where the documents do not say, the
#   officers do.
package org.fairgarden.accounts.policies.verifying

import data.org.fairgarden.accounts.policies.checkers
import data.org.fairgarden.authorities.nearest
import data.org.fairgarden.authorities.policies.roles
import rego.v1

# What the organization's own rule says, where another that it is a part of has one as well.
default own := {}

own := nearest.own(checkers.decision)

# Whoever may: an officer, and whoever the documents leave it to.
may contains "officers"

may contains role if some role in nearest.named(own)

told_detail if is_string(input.facts["which-detail"])

missing contains "roles" if not roles.told_roles

missing contains "which-detail" if not told_detail

reasons["not-theirs"] := "An officer does this, or whoever the documents leave it to." if {
	count(missing) == 0
	count(may & roles.are) == 0
}

default allow := false

allow if {
	count(missing) == 0
	count(reasons) == 0
}

# METADATA
# title: Who may say that a detail was checked
# description: >-
#   Whether somebody may say that a name or an address in somebody else's
#   account was checked: whoever the documents leave it to may, and any officer.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "accounts.fairgarden.org/policies/verifying"
decision := {"allow": allow, "reasons": reasons, "missing": sort(missing)}
