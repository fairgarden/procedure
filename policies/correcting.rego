# METADATA
# title: Who may put a detail right for somebody
# description: >-
#   The standard policy accounts.fairgarden.org/policies/correcting, as
#   procedure answers it for any organization: from what its documents say of
#   who puts right what is wrong in somebody's account, and of who holds which
#   position. Asked with the detail, whether the person asked for it, and the
#   roles somebody has, it answers whether they may change it for them. Whoever
#   it is left to may, and any officer, but nobody where the documents leave it
#   to the person themselves. Where they do not say, an officer may once the
#   person has asked.
package org.fairgarden.accounts.policies.correcting

import data.org.fairgarden.accounts.policies.corrections
import data.org.fairgarden.authorities.policies.roles
import rego.v1

# Whoever may, where somebody else may at all: an officer, and whoever the documents leave it to.
may contains "officers"

# One role, or any of several.
may contains role if some role in named

named contains role if {
	role := object.get(corrections.decision, "authority", null)
	role != null
}

named contains role if some role in object.get(corrections.decision, "any_of", [])

outcome := object.get(corrections.decision, "outcome", null)

# There, and empty, where the words are theirs alone in another way, or no longer those the outcome stands for.
any_of := object.get(corrections.decision, "any_of", null)

asked if input.facts["person-asked"]

told_asked if is_boolean(input.facts["person-asked"])

told_detail if is_string(input.facts["which-detail"])

missing contains "roles" if not roles.told_roles

missing contains "which-detail" if not told_detail

missing contains "person-asked" if not told_asked

missing contains fact if some fact in object.get(corrections.decision, "missing", [])

# Theirs alone to change: as the documents have it, or where those do not say and nobody asked.
theirs_alone if {
	outcome == "themselves"
	count(named) == 0
}

# And where its words say so in another way, or no longer say what it stood for.
theirs_alone if any_of == []

theirs_alone if {
	not corrections.decision
	not asked
}

# Whether it would be somebody else's once they had asked. Where it would not, asking is no help.
once_asked if not corrections.decision

once_asked if {
	# regal ignore:with-outside-test-context
	then := corrections.decision with input.facts["person-asked"] as true
	object.get(then, "outcome", null) != "themselves"
	object.get(then, "any_of", null) != []
}

reasons["not-asked"] := "Whoever it is about has asked for it." if {
	count(missing) == 0
	theirs_alone
	not asked
	once_asked
}

reasons["theirs-alone"] := "Everybody changes their own." if {
	count(missing) == 0
	theirs_alone
	not once_asked
}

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
# title: Who may put a detail right for somebody
# description: >-
#   Whether somebody may change a name or an address in somebody else's account
#   for them: whoever the documents leave it to may, and any officer, where it
#   is not left to the person themselves.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "accounts.fairgarden.org/policies/correcting"
decision := {"allow": allow, "reasons": reasons, "missing": sort(missing)}
