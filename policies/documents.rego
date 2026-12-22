# METADATA
# title: What the documents here keep
# description: >-
#   What every organization's documents keep beside their words, by its
#   namespace: what each policy settles, whose each responsibility is, who does
#   each step, and what each procedure carries out. For procedure's own
#   policies, which look through all of it for whatever they are asked about.
#   Each is collected here and nowhere else: opa compiles whatever follows a
#   look through every policy once for each of them, so a rule that looked for
#   itself would be written out as many times as there are policies.
package org.fairgarden.authorities.documents

import rego.v1

# What each policy settles: its terms.
terms[namespace][policy] := settled if {
	some namespace, policy
	settled := data.handbook[namespace].policies[policy].terms
}

# Whose each responsibility is, beside the position, committee, policy or procedure that gives it to somebody.
responsibilities[namespace].positions[record] := given if {
	some namespace, record
	given := data.handbook[namespace].positions[record].responsibilities
}

responsibilities[namespace].committees[record] := given if {
	some namespace, record
	given := data.handbook[namespace].committees[record].responsibilities
}

responsibilities[namespace].policies[record] := given if {
	some namespace, record
	given := data.handbook[namespace].policies[record].responsibilities
}

responsibilities[namespace].procedures[record] := given if {
	some namespace, record
	given := data.handbook[namespace].procedures[record].responsibilities
}

# Who does each step of each procedure.
steps[namespace][procedure] := doing if {
	some namespace, procedure
	doing := data.handbook[namespace].procedures[procedure].step_responsibilities
}

# What each procedure that carries something out does: the policy, and which of its terms.
carries_out[namespace][procedure] := carried if {
	some namespace, procedure
	carried := data.handbook[namespace].procedures[procedure].carries_out
}
