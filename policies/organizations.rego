# METADATA
# title: Whose documents these are
# description: >-
#   The organizations whose documents are in this policy, by their namespaces:
#   the organization's own, which none of the others follows, and each it
#   follows, as its documents say among their origins. For procedure's own
#   policies, which answer from the nearest documents that say.
package org.fairgarden.authorities.policies.organizations

import rego.v1

# What each organization here follows, by its namespace: the namespaces of
# its parents, as its documents name them among their origins.
parents[namespace] := {origin.id |
	some origin in origins
	origin.kind == "parent"
} if {
	some namespace
	origins := object.get(data.handbook[namespace].organization, "origins", [])
}

# Each organization another here follows.
followed contains parent if {
	some ids in parents
	some parent in ids
}

# The organization's own: the one no other here follows.
own contains namespace if {
	some namespace
	data.handbook[namespace].organization
	not namespace in followed
}

# How far each organization's documents are from the organization's own,
# along what each follows: what it follows is 1, what that follows 2.
at_1 := {parent | some namespace in own; some parent in parents[namespace]} - own

at_2 := {parent | some namespace in at_1; some parent in parents[namespace]} - (own | at_1)

at_3 := {parent | some namespace in at_2; some parent in parents[namespace]} - ((own | at_1) | at_2)

reached := ((own | at_1) | at_2) | at_3

# How near each organization's documents are, so the nearest that say
# something are the ones that count: the organization's own, 0; then each by
# how far it is; and any here that nothing nearer leads to, furthest of all.
rank[namespace] := 0 if some namespace in own

rank[namespace] := 1 if some namespace in at_1

rank[namespace] := 2 if some namespace in at_2

rank[namespace] := 3 if some namespace in at_3

rank[namespace] := 4 if {
	some namespace
	data.handbook[namespace].organization
	not namespace in reached
}
