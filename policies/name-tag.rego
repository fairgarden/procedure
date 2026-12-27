# METADATA
# title: What color somebody's name tag is
# description: >-
#   The standard policy accounts.fairgarden.org/policies/name-tag, as procedure
#   answers it for any organization: from what its documents say of whose name
#   tags are which color, and of who holds which position. Asked with the roles
#   somebody has, as the service that assigns them names them, it settles two
#   things: the color of their tag, and the position or committee it is for,
#   which the tag says in words, since a color alone says nothing to whoever
#   does not know it, or cannot see it. Where the documents do not say, it has
#   no answer, and every tag is white.
package org.fairgarden.accounts.policies["name-tag"]

import data.org.fairgarden.accounts.policies["name-tag-colors"] as said
import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.policies.roles
import rego.v1

# Each role that has a color, in the order in which they count. Where more than
# one organization says, the furthest comes first, as with anything else that is
# settled. Either is looked up, rather than named: a build knows which of the two
# there is, and refuses to go by the other.
colors := object.get(said.decision, "colors", [given |
	some answer in object.get(said.decision, "by", [])
	some given in object.get(answer.decision, "colors", [])
])

# Those of somebody with these roles. What is for every member is theirs, whatever else they are.
theirs := [given | some given in colors; is_theirs(given.role)]

is_theirs("membership")

is_theirs(role) if role in roles.are

missing contains "roles" if not roles.told_roles

terms := {} if count(missing) > 0

# In none of them, theirs is everybody else's.
terms := {"color": object.get(said.decision.terms, "everybody-else", "white")} if {
	count(missing) == 0
	count(theirs) == 0
}

terms := object.union({"color": theirs[0].color}, called(theirs[0])) if {
	count(missing) == 0
	count(theirs) > 0
}

# What a role is called on the tag: nothing, for one that is every member's.
called(given) := {} if not given.name

called(given) := {"role": given.name} if {
	given.name
	not by_office(given)
}

# An officer is asked for by the office they hold.
called(given) := {"role": min(offices)} if by_office(given)

by_office(given) if {
	given.role == "officers"
	count(offices) > 0
}

offices contains office.title if {
	some [namespace, id] in roles.held
	office := documents.positions[namespace][id]
	is_office(namespace, office)
}

is_office(_, office) if "officers" in office.on

# Documents that put nobody among the officers have an executive body that is all of them.
is_office(namespace, office) if {
	"executive" in office.on
	not roles.has_officers(namespace)
}

# METADATA
# title: What color somebody's name tag is
# description: >-
#   The color of somebody's name tag, by the roles they have, as the documents
#   say it, and the position or committee that it is for.
# entrypoint: true
# custom:
#   kind: statement
#   terms:
#     - color
#     - role
#   standard: "accounts.fairgarden.org/policies/name-tag"
decision := {"statement": said.decision.statement, "terms": terms, "missing": sort(missing)}
