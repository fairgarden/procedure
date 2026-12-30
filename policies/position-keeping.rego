# METADATA
# title: Who may write down who holds which position
# description: >-
#   The standard policy authorities.fairgarden.org/policies/position-keeping,
#   as procedure answers it for any organization: from whom its documents leave
#   that to, and from who holds which position. The service that keeps who
#   holds what asks it before somebody changes that by hand, with the position,
#   whether somebody is elected to it, and the roles of whoever asks. Whoever
#   it is left to may, and any officer: so where the documents do not say, the
#   officers do. It is one answer for every position. That a meeting decides an
#   elected one, where meetings are held in an app that tells it, is for that
#   service to know.
package org.fairgarden.authorities.policies["position-keeping"]

import data.org.fairgarden.accounts.policies["position-keepers"] as keepers
import data.org.fairgarden.authorities.nearest
import data.org.fairgarden.authorities.policies.roles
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
# title: Who may write down who holds which position
# description: >-
#   Whether somebody may write down by hand who holds a position: whoever the
#   documents leave it to may, and any officer.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "authorities.fairgarden.org/policies/position-keeping"
decision := {"allow": allow, "reasons": reasons, "missing": sort(missing)}
