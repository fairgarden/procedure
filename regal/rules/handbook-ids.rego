# METADATA
# description: A handbook's ids are kebab-case, and each says the package it is in
# related_resources:
#   - description: documentation
#     ref: https://github.com/fairgarden/procedure/blob/main/docs/app/(lib)/overview/files/page.mdx#names
# custom:
#   category: naming
package custom.regal.rules.naming["handbook-ids"]

import data.regal.result
import rego.v1

# Every id in an organization's documents is lowercase words and numbers
# joined by hyphens, as `the-annual-budget`, and a policy's or a record's is
# the last part of its package's name. procedure refuses any other when it
# reads the folder; this says so in an editor, as somebody changes what a
# file's METADATA says by hand, rather than at the next `pnpm handbook check`.

id_pattern := `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`

# The package's path after `data`.
segments := [term.value | some term in array.slice(input["package"].path, 1, count(input["package"].path))]

# What the METADATA of a package of each kind says it is under.
kinds := {
	"affiliates": "affiliate",
	"affiliations": "affiliation",
	"committees": "committee",
	"policies": "policy",
	"positions": "position",
	"procedures": "procedure",
}

# The package's kind and its own id: `handbook.<namespace>.<kind>[<id>]`.
kind := segments[2] if {
	segments[0] == "handbook"
	count(segments) == 4
	kinds[segments[2]]
}

own := segments[3] if kind

# What its METADATA says it is.
said := annotation.custom[kinds[kind]] if {
	some annotation in input["package"].annotations
	is_object(annotation.custom[kinds[kind]])
}

# The keys whose values are ids, of what it is or of what it refers to.
naming := {"id", "policy", "head", "secretary", "spendingOf"}

# Every id its METADATA has.
ids contains value if {
	walk(said, [path, value])
	is_string(value)
	naming[path[count(path) - 1]]
}

ids contains value if some value in said.setBy

# Whom a policy binds, `affiliate:maple`, and the policies it binds them to.
ids contains id if {
	[_, id] := split(said.binds.who, ":")
}

ids contains trim_prefix(place, "policies/") if {
	some place in said.binds.to
	startswith(place, "policies/")
}

# The policy of another organization's that this one agrees to.
ids contains said.agrees.to

report contains violation if {
	not regex.match(id_pattern, own)
	violation := object.union(
		result.fail(rego.metadata.chain(), result.location(input["package"])),
		{"description": $"{own} is not an id: lowercase words and numbers joined by hyphens"},
	)
}

report contains violation if {
	said.id != own
	violation := object.union(
		result.fail(rego.metadata.chain(), result.location(input["package"])),
		{"description": $"its METADATA says it is {said.id}, in the package of {own}"},
	)
}

report contains violation if {
	some value in ids
	not regex.match(id_pattern, value)
	violation := object.union(
		result.fail(rego.metadata.chain(), result.location(input["package"])),
		{"description": $"{value}, in its METADATA, is not an id: lowercase words and numbers joined by hyphens"},
	)
}
