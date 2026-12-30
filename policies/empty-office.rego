# METADATA
# title: What is known of an empty office
# description: >-
#   Facts of the standard membership.fairgarden.org/policies/filling-an-office
#   that the documents answer by themselves, for whoever tells which position
#   is empty: whether it is the president's, who is whoever runs the members'
#   meetings, and whether there is a vice president to take it. Each is in
#   `known`, by the fact's id.
package org.fairgarden.membership.facts["filling-an-office"]

import data.org.fairgarden.authorities.documents
import data.org.fairgarden.authorities.meeting
import data.org.fairgarden.authorities.policies.organizations
import rego.v1

is_there if {
	some namespace in organizations.own
	documents.positions[namespace][input.facts.position]
}

runs_the_meetings if {
	some namespace in organizations.own
	input.facts.position in meeting.chairs[namespace].membership
}

known["is-presidency"] if runs_the_meetings

known["is-presidency"] := false if {
	is_there
	not runs_the_meetings
}

is_vice_president(position) if regex.match(`(?i)^vice[- ]?(president|chair)`, position.title)

known["has-vice-president"] if {
	some namespace in organizations.own
	some position in documents.positions[namespace]
	is_vice_president(position)
}

known["has-vice-president"] := false if {
	is_there
	every namespace in organizations.own {
		every position in documents.positions[namespace] {
			not is_vice_president(position)
		}
	}
}
