# METADATA
# title: Who may change what an app goes by
# description: >-
#   The standard policy procedure.fairgarden.org/policies/administering, as
#   procedure answers it for any organization: from what its documents say of
#   who looks after each app, and of who holds which position. Asked with the
#   app and the roles somebody has, it answers whether they may put a change to
#   the app's own policies together from the app itself. Whoever looks after it
#   may, and any officer: so where the documents do not say, the officers do.
#   What they put together is a draft, which is agreed to like any other.
package org.fairgarden.procedure.policies.administering

import data.org.fairgarden.authorities.policies.roles
import data.org.fairgarden.procedure.policies.apps
import rego.v1

# Whoever may: an officer, and whoever the documents say looks after the app.
may contains "officers"

# Nothing, where that is somebody the documents know no more of: then their answer has no role to read at all.
may contains object.get(apps.decision, "authority", null)

missing contains "roles" if not roles.told_roles

told_app if is_string(input.facts["which-app"])

missing contains "which-app" if not told_app

reasons["not-theirs"] := "An officer does this, or whoever looks after the app." if {
	count(missing) == 0
	count(may & roles.are) == 0
}

default allow := false

allow if {
	count(missing) == 0
	count(reasons) == 0
}

# METADATA
# title: Who may change what an app goes by
# description: >-
#   Whether somebody may put a change to an app's own policies together:
#   whoever the documents say looks after the app may, and any officer.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "procedure.fairgarden.org/policies/administering"
decision := {"allow": allow, "reasons": reasons, "missing": sort(missing)}
