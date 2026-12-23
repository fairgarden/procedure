# METADATA
# title: What somebody is here, by their roles
# description: >-
#   Each position somebody holds, whatever it sits on, and each body their
#   roles name, from the roles they are given as the service that assigns them
#   names them and the organization's own documents. As an answer of a policy
#   names whoever something is left to: `position:secretary`,
#   `committee:membership`, `officers`. For procedure's own policies, which ask
#   whether something is theirs.
package org.fairgarden.authorities.policies.roles

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.policies.organizations
import rego.v1

# A role by its name, however it is written: "The Vice Chair" is `vice-chair`.
named(role) := replace(trim_prefix(lower(trim_space(role)), "the "), " ", "-")

told_roles if is_array(input.facts.roles)

roles contains named(role) if {
	told_roles
	some role in input.facts.roles
	is_string(role)
}

# The positions they hold, of those the organization's own documents have: by its id, or its title.
held contains [namespace, id] if {
	some namespace in organizations.own
	some id, position in documents.positions[namespace]
	some name in {id, named(position.title)}
	name in roles
}

# What they are, as an answer names it: each position, whatever it sits on, and each role that is a body itself.
are contains $"position:{id}" if some [_, id] in held

are contains body if {
	some [namespace, id] in held
	some body in documents.positions[namespace][id].on
}

are contains $"committee:{role}" if some role in roles

are contains $"committee:{id}" if {
	some namespace in organizations.own
	some id, name in documents.committees[namespace]
	named(name) in roles
}

are contains role if {
	some role in roles
	role in {"officers", "board", "executive"}
}

are contains "officers" if "officer" in roles

# By what the organization calls it: "Steering Committee".
are contains body if {
	some namespace in organizations.own
	some body, name in documents.bodies[namespace]
	named(name) in roles
}

# Documents that put nobody among the officers have an executive body that is all of them.
are contains "officers" if {
	some [namespace, id] in held
	"executive" in documents.positions[namespace][id].on
	not has_officers(namespace)
}

has_officers(namespace) if {
	some position in documents.positions[namespace]
	"officers" in position.on
}
