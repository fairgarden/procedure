# METADATA
# title: Whether an affiliate is bound by a policy
# description: >-
#   The standard policy procedure.fairgarden.org/policies/binding, as procedure
#   answers it for any organization: from its binding policies, each of which
#   binds an affiliate, or everyone that is one kind of affiliate, to other
#   policies. Asked with the affiliate, by its id, and a policy, by its id or as
#   the standard it fills, it answers whether the affiliate is expected to keep
#   to it, with the policies that bind it and the terms they settle: those of
#   its own go before those of everyone that is what it is. One that is
#   authorized, and that both sides have yet to sign, binds nobody, and one that
#   has changed binds as they last signed it. An organization's own documents
#   say first, then those of each it follows.
package org.fairgarden.procedure.policies.binding

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.policies.organizations
import rego.v1

# The organizations here that have the affiliate asked about, the nearest first.
known contains [organizations.rank[namespace], namespace] if {
	some namespace, affiliates in documents.affiliations
	affiliates[input.facts.affiliate]
}

namespace := sort(known)[0][1]

is contains affiliation if some affiliation in documents.affiliations[namespace][input.facts.affiliate]

# The policies that bind it to the one asked about: by what it is, and by name.
by_kind contains binding if {
	some affiliation in is
	some binding, policies in documents.bound_to[namespace].affiliations[affiliation]
	input.facts.policy in policies
}

by_name contains binding if {
	some binding, policies in documents.bound_to[namespace].affiliates[input.facts.affiliate]
	input.facts.policy in policies
}

# Those that would, once both sides have signed.
authorized contains binding if {
	some binding, policies in documents.authorized_to[namespace][input.facts.affiliate]
	input.facts.policy in policies
}

# What they settle, by each term's name: its own terms before everyone's.
# Where others were adopted since both sides last signed, those they signed.
as_signed[binding] := settles if {
	some binding, settles in documents.signed_terms[namespace][input.facts.affiliate]
}

settled[binding] := as_signed[binding] if some binding in by_name

settled[binding] := documents.terms[namespace][binding] if {
	some binding in (by_kind | by_name)
	not as_signed[binding]
}

# With nothing first: of no objects at all, a union is undefined in WebAssembly.
terms := object.union_n(array.concat(
	array.concat([{}], [settled[binding] | some binding in sort(by_kind)]),
	[settled[binding] | some binding in sort(by_name)],
))

# What is missing to say. Through rules: `not is_string(…)` of a fact never
# sent is undefined, never true.
told_affiliate if is_string(input.facts.affiliate)

told_policy if is_string(input.facts.policy)

missing contains "affiliate" if not told_affiliate

missing contains "policy" if not told_policy

bindings := by_kind | by_name

reasons["not-in-effect"] := "It is authorized, and takes effect once both sides have signed." if {
	count(missing) == 0
	count(bindings) == 0
	count(authorized) > 0
}

reasons["not-bound"] := "It is not bound by it." if {
	count(missing) == 0
	count(bindings) == 0
	count(authorized) == 0
}

default allow := false

allow if {
	count(missing) == 0
	count(reasons) == 0
}

# With the policies that bind it beside the answer, which no other policy's
# answer is put together with: procedure alone answers this standard, and the
# build refuses anything else that says it does.

# METADATA
# title: Whether an affiliate is bound by a policy
# description: >-
#   Whether an affiliated organization is expected to keep to a policy; with the
#   policies that bind it, and what they settle for it.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "procedure.fairgarden.org/policies/binding"
decision := {
	"allow": allow,
	"reasons": reasons,
	"missing": sort(missing),
	"terms": terms,
	"bindings": sort(bindings),
}
