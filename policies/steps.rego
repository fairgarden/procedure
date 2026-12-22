# METADATA
# title: Who does each step
# description: >-
#   The standard policy authorities.fairgarden.org/policies/steps, as procedure
#   answers it for any organization: from what its documents keep beside each
#   procedure. Asked with the step, by its id, it answers with who does it. An
#   organization's own documents say first, then those of each it follows.
package org.fairgarden.authorities.policies.steps

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.policies.organizations
import rego.v1

# Every step of every procedure each organization's documents have: its namespace, the step's id, and who does it.
known contains [namespace, id, step] if {
	some namespace, procedures in documents.steps
	some steps in procedures
	some id, step in steps
}

# Who does the step asked about, by how near the documents that say so are: the organization's own, then any it follows.
found contains [rank, step] if {
	some [namespace, id, step] in known
	id == input.facts.step
	rank := organizations.rank[namespace]
}

# The nearest that say who does it.
nearest := min({rank | some [rank, _] in found})

# What the organization wrote itself, as who_does_each_step, where it did.
written contains decision if {
	some namespace in organizations.own
	decision := data.handbook[namespace].policies["who-does-each-step"].decision
}

# Whose a step nobody has is.
anyone_else contains step if {
	some namespace in organizations.own
	step := data.handbook[namespace].organization.step_otherwise
}

# An answer as a choice gives it.
answer(step) := {"outcome": step.outcome, "label": step.label, "authority": step.authority, "missing": []} if {
	step.authority
}

answer(step) := {"outcome": step.outcome, "label": step.label, "missing": []} if not step.authority

# METADATA
# title: Who does each step
# description: >-
#   Who does a step of a procedure, as the procedure says. The organization's
#   own documents say first, then those of each organization it follows.
# entrypoint: true
# custom:
#   kind: choice
#   standard: "authorities.fairgarden.org/policies/steps"
default decision := {"outcome": null, "label": null, "missing": ["step"]}

decision := sort(written)[0] if count(written) > 0

decision := answer(sort([step | some [rank, step] in found; rank == nearest])[0]) if {
	count(written) == 0
	count(found) > 0
}

decision := answer(sort(anyone_else)[0]) if {
	count(written) == 0
	is_string(input.facts.step)
	count(found) == 0
	count(anyone_else) > 0
}
