# METADATA
# title: Whose a responsibility is
# description: >-
#   The standard policy authorities.fairgarden.org/policies/responsibilities, as
#   procedure answers it for any organization: from what its documents keep
#   beside each position, committee and policy that makes something somebody's,
#   and, for anything else, from what they keep with the organization. Asked with
#   the task, by its id, it answers with whose it is: the role, by the name
#   another service assigns it by. An organization's own documents say first,
#   then those of each organization it follows.
package org.fairgarden.authorities.policies.responsibilities

import data.org.fairgarden.authorities.policies.organizations
import rego.v1

# Every task each organization's documents make somebody's: its namespace, the task's id, and whose it is.
known contains [namespace, id, task] if {
	some namespace, kind, record
	kind in {"positions", "committees", "policies", "procedures"}
	responsibilities := data.handbook[namespace][kind][record].responsibilities
	some id, task in responsibilities
}

# Whose the task asked about is, by how near the documents that say so are: the organization's own, then any it follows.
found contains [rank, task] if {
	some [namespace, id, task] in known
	id == input.facts.task
	rank := organizations.rank[namespace]
}

# The nearest that say whose it is.
nearest := min({rank | some [rank, _] in found})

# What the organization wrote itself, as who_does_what, where it did.
written contains decision if {
	some namespace in organizations.own
	decision := data.handbook[namespace].policies["who-does-what"].decision
}

# Whose anything else is: the organization's own board, or executive committee.
anyone_else contains task if {
	some namespace in organizations.own
	task := data.handbook[namespace].organization.responsible_otherwise
}

# An answer as a choice gives it.
answer(task) := {"outcome": task.outcome, "label": task.label, "authority": task.authority, "missing": []} if {
	task.authority
}

answer(task) := {"outcome": task.outcome, "label": task.label, "missing": []} if not task.authority

# METADATA
# title: Whose a responsibility is
# description: >-
#   Whose a task is: the position, committee or body the documents give it to.
#   The organization's own documents say first, then those of each
#   organization it follows; and anything nobody has is its board's.
# entrypoint: true
# custom:
#   kind: choice
#   standard: "authorities.fairgarden.org/policies/responsibilities"
default decision := {"outcome": null, "label": null, "missing": ["task"]}

decision := sort(written)[0] if count(written) > 0

decision := answer(sort([task | some [rank, task] in found; rank == nearest])[0]) if {
	count(written) == 0
	count(found) > 0
}

decision := answer(sort(anyone_else)[0]) if {
	count(written) == 0
	is_string(input.facts.task)
	count(found) == 0
	count(anyone_else) > 0
}
