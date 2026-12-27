# METADATA
# title: Who may welcome somebody who asks to join
# description: >-
#   The standard policy membership.fairgarden.org/policies/confirming, as
#   procedure answers it for any organization: from what its documents say of
#   who looks over somebody who wants to join, and of who holds which position.
#   Asked with the roles somebody has, as the service that assigns them names
#   them, it answers whether they may say what somebody who asked to join has
#   done. Whoever it is left to may, and any officer: so where the documents do
#   not say, the officers do.
package org.fairgarden.membership.policies.confirming

import data.org.fairgarden.authorities.policies.roles
import data.org.fairgarden.membership.policies.applicants
import rego.v1

# Whoever may: an officer, and whoever the documents leave it to.
may contains "officers"

# Nothing, where that is somebody the documents know no more of: then their answer has no role to read at all.
may contains object.get(applicants.decision, "authority", null)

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
# title: Who may welcome somebody who asks to join
# description: >-
#   Whether somebody may say what a person who asked to join has done, and so
#   welcome them: whoever the documents leave it to may, and any officer.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "membership.fairgarden.org/policies/confirming"
decision := {"allow": allow, "reasons": reasons, "missing": sort(missing)}
