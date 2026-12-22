# METADATA
# description: A handbook's package is named for the file it is kept in
# related_resources:
#   - description: documentation
#     ref: https://github.com/fairgarden/procedure/blob/main/docs/app/(lib)/overview/files/page.mdx
# custom:
#   category: naming
package custom.regal.rules.naming["handbook-package-named-for-file"]

import data.regal.result
import rego.v1

# An organization's documents, as procedure keeps them, are packages under
# `handbook.<namespace>`, named for what each is rather than for the folder of
# the heading it sits under: so a heading can be moved, or another
# organization's documents layered beneath, without renaming anything that
# refers to them. Each is kept in a file named for its package, as procedure
# writes it, which this checks: `handbook.mlt.policies["the-annual-budget"]`
# in `the-annual-budget.rego`, its tests in `the-annual-budget_test.rego`, the
# Treasurer in `treasurer.position.rego`.

# The package's path after `data`.
segments := [term.value | some term in array.slice(input["package"].path, 1, count(input["package"].path))]

# The file it is kept in, without its folders.
file := name if {
	parts := split(input.regal.file.abs, input.regal.environment.path_separator)
	name := parts[count(parts) - 1]
}

# What a record of each kind is kept as, beside the words that set it.
records := {
	"affiliates": "affiliate",
	"affiliations": "affiliation",
	"committees": "committee",
	"positions": "position",
	"procedures": "procedure",
}

# The file each shape of package is kept in: what is after `handbook.<namespace>`.
expected(["policies", id]) := $"{id}.rego"

expected(["tests", name]) := $"{name}.rego" if endswith(name, "_test")

expected([kind, id]) := sprintf("%s.%s.rego", [id, records[kind]])

expected(["organization"]) := "organization.rego"

expected(["checklist"]) := "checklist.rego"

expected(["templates"]) := "templates.rego"

expected(["inconsistencies"]) := "inconsistencies.rego"

expected(["bylaws", "changes"]) := "changes.rego"

# A package under `handbook`, and the shape after its namespace.
shape := array.slice(segments, 2, count(segments)) if {
	segments[0] == "handbook"
	count(segments) > 2
}

report contains violation if {
	wanted := expected(shape)
	file != wanted
	violation := object.union(
		result.fail(rego.metadata.chain(), result.location(input["package"])),
		{"description": sprintf("%s is kept in %s, named for it", [concat(".", segments), wanted])},
	)
}

report contains violation if {
	shape
	not expected(shape)
	violation := object.union(
		result.fail(rego.metadata.chain(), result.location(input["package"])),
		{"description": sprintf("%s is not one of the packages procedure keeps documents in", [concat(".", segments)])},
	)
}

report contains violation if {
	segments[0] == "handbook"
	count(segments) < 3
	violation := object.union(
		result.fail(rego.metadata.chain(), result.location(input["package"])),
		{"description": sprintf("%s has no namespace of its own: handbook.<namespace>.…", [concat(".", segments)])},
	)
}
