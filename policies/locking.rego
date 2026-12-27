# METADATA
# title: Who may lock a detail
# description: >-
#   The standard policy accounts.fairgarden.org/policies/locking, as procedure
#   answers it for any organization: from what its documents say of which
#   details are locked once they are checked, of who checks them, and of who
#   holds which position. Asked with the detail and the roles somebody has, it
#   answers whether they may lock it, so that a change to it has to be asked
#   for. Whoever checks details may, and any officer, but only one that the
#   documents say is locked: so where they do not say, nobody does.
package org.fairgarden.accounts.policies.locking

import data.org.fairgarden.accounts.policies.checkers
import data.org.fairgarden.accounts.policies.locks
import data.org.fairgarden.authorities.policies.roles
import rego.v1

# Whoever may, where it is locked at all: an officer, and whoever checks it.
may contains "officers"

# One role, or any of several.
may contains object.get(checkers.decision, "authority", null)

may contains role if some role in object.get(checkers.decision, "any_of", [])

told_detail if is_string(input.facts["which-detail"])

missing contains "roles" if not roles.told_roles

missing contains "which-detail" if not told_detail

missing contains fact if some fact in object.get(locks.decision, "missing", [])

outcome := object.get(locks.decision, "outcome", null)

# There, and empty, where the words are not those the outcome stands for.
any_of := object.get(locks.decision, "any_of", null)

is_locked if {
	outcome == "locked"
	any_of == null
}

reasons["not-locked"] := "The documents do not say that this is locked." if {
	count(missing) == 0
	not is_locked
}

reasons["not-theirs"] := "An officer does this, or whoever checks it." if {
	count(missing) == 0
	count(may & roles.are) == 0
}

default allow := false

allow if {
	count(missing) == 0
	count(reasons) == 0
}

# METADATA
# title: Who may lock a detail
# description: >-
#   Whether somebody may lock a name or an address in somebody else's account
#   once it is checked: whoever checks it may, and any officer, where the
#   documents say that it is locked.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "accounts.fairgarden.org/policies/locking"
decision := {"allow": allow, "reasons": reasons, "missing": sort(missing)}
