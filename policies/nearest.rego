# METADATA
# title: What an organization says itself
# description: >-
#   Of the answer to a standard policy, the part that is the organization's own.
#   Where one that it is a part of has a rule on the same thing, the answer is
#   put together from both, and says who decides, but not each of those that
#   several people or committees could be. What each of them answered by itself
#   goes along with it, the furthest first, so the organization's own is there
#   to read.
package org.fairgarden.authorities.nearest

import rego.v1

own(answer) := answer if not answer.by

# The last that settles anything: a rule for a certain kind of case has no outcome in any other.
own(answer) := answers[count(answers) - 1] if {
	answers := [each.decision | some each in answer.by; object.get(each.decision, "outcome", "") != null]
}

# Whoever an answer leaves something to: one role, or any of several.
named(answer) := {role |
	some role in array.concat([object.get(answer, "authority", null)], object.get(answer, "any_of", []))
	is_string(role)
}
