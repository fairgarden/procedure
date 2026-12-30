# METADATA
# title: What the documents here keep
# description: >-
#   What every organization's documents keep beside their words, by its
#   namespace: what each policy settles and puts before a meeting, whose each
#   responsibility is, who does each step, what each procedure carries out, each
#   position, and what each affiliate is and is bound to. For procedure's own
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

# Which policies settle how the dues are paid: what they do by the month or the year is no routine.
ways_to_pay contains [namespace, policy] if {
	some namespace, policy
	data.handbook[namespace].policies[policy].ways_to_pay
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

# What each policy puts before a meeting by itself, with what the policy is called.
agendas[namespace][policy] := agenda if {
	some namespace, policy
	agenda := data.handbook[namespace].policies[policy].agenda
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

# What each affiliate is to the organization: its affiliations.
affiliations[namespace][affiliate] := is if {
	some namespace, affiliate
	is := data.handbook[namespace].affiliates[affiliate].affiliations
}

# What each binding policy in effect binds an affiliate to, or everyone that is
# one kind of affiliate: each policy, by its name and as the standard it fills.
bound_to[namespace].affiliates[record] := bound if {
	some namespace, record
	bound := data.handbook[namespace].affiliates[record].bound_to
}

bound_to[namespace].affiliations[record] := bound if {
	some namespace, record
	bound := data.handbook[namespace].affiliations[record].bound_to
}

# The same of those that are authorized, and wait for both sides to sign.
authorized_to[namespace][affiliate] := bound if {
	some namespace, affiliate
	bound := data.handbook[namespace].affiliates[affiliate].authorized_to
}

# What a binding policy settles for an affiliate as both sides last signed it,
# where other terms were adopted since and nobody has signed them.
signed_terms[namespace][affiliate] := settled if {
	some namespace, affiliate
	settled := data.handbook[namespace].affiliates[affiliate].signed_terms
}

# Each position, with its title and what it sits on.
positions[namespace][id] := {"title": title, "on": object.get(position, "on", [])} if {
	some namespace, id
	position := data.handbook[namespace].positions[id]
	title := position.title
}

# What each committee is called.
committees[namespace][id] := name if {
	some namespace, id
	name := data.handbook[namespace].committees[id].name
}

# What the body that acts between meetings is called, and the board, of those it has.
bodies[namespace].executive := object.get(organization, "executive", "executive committee") if {
	some namespace
	organization := data.handbook[namespace].organization
	object.get(organization, "leads", "executive") != "board"
}

bodies[namespace].board := object.get(organization, "board", "board of directors") if {
	some namespace
	organization := data.handbook[namespace].organization
	organization.leads in {"board", "both"}
}
