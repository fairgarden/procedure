package org.fairgarden.meetings.policies["booking-the-place_test"]

import data.org.fairgarden.meetings.policies["booking-the-place"] as booking
import data.org.fairgarden.meetings.policies["place-keepers"] as keepers
import data.org.fairgarden.meetings.policies["place-keepers_test"] as places
import rego.v1

asking(body, roles) := {"facts": {"body": body, "roles": roles}}

garden := object.union(places.garden, {"maple": {"positions": {"greeter": {"title": "Greeter", "on": []}}}})

# A greeter sees to it for the garden, and is no officer; and each committee's head for that committee.
the_greeter := places.apart({"authority": "position:greeter"})

test_whoever_it_is_left_to_may_and_any_officer if {
	every asked in [
		asking("membership", ["Greeter"]),
		asking("board", ["Greeter"]),
		asking("committee:tools", ["Greeter"]),
		asking("membership", ["Vice President"]),
		asking("committee:tools", ["Treasurer"]),
	] {
		booking.decision.allow with data.handbook as garden with keepers.said as the_greeter with input as asked
	}
}

test_the_head_of_a_committee_may_for_that_one_alone if {
	booking.decision.allow with data.handbook as garden
		with keepers.said as the_greeter
		with input as asking("committee:tools", ["Tool Committee Head"])
	every asked in [
		asking("committee:events", ["Tool Committee Head"]),
		asking("membership", ["Tool Committee Head"]),
		asking("committee:tools", ["Tool Committee"]),
		asking("committee:tools", ["Tool Committee Secretary"]),
	] {
		answer := booking.decision with data.handbook as garden with keepers.said as the_greeter with input as asked
		not answer.allow
		object.keys(answer.reasons) == {"not-theirs"}
	}
}

test_the_head_of_a_committee_may_not_where_it_is_the_same_person_for_all if {
	same := {"any": the_greeter.any, "its-own": the_greeter.any}
	booking.decision.allow with data.handbook as garden
		with keepers.said as same
		with input as asking("committee:tools", ["Greeter"])
	not booking.decision.allow with data.handbook as garden
		with keepers.said as same
		with input as asking("committee:tools", ["Tool Committee Head"])
}

test_each_of_several_may if {
	several := places.apart({"any_of": ["position:greeter", "committee:events"]})
	every role in ["Greeter", "Events Committee"] {
		booking.decision.allow with data.handbook as garden
			with keepers.said as several
			with input as asking("membership", [role])
	}
	not booking.decision.allow with data.handbook as garden
		with keepers.said as several
		with input as asking("membership", ["Tool Committee"])
}

# A rule of a group's own that names somebody for the committees' meetings, who is nobody's head.
test_whoever_is_named_for_the_committees_may_for_those_alone if {
	theirs := {"any": places.the_vice_president, "its-own": the_greeter.any}
	booking.decision.allow with data.handbook as garden
		with keepers.said as theirs
		with input as asking("committee:tools", ["Greeter"])
	not booking.decision.allow with data.handbook as garden
		with keepers.said as theirs
		with input as asking("membership", ["Greeter"])
}

test_it_says_what_it_was_not_told if {
	answer := booking.decision with data.handbook as garden with keepers.said as the_greeter with input as {"facts": {}}
	not answer.allow
	answer.missing == ["body", "roles"]
}

test_it_has_no_answer_for_what_the_documents_do_not_have_or_do_not_say if {
	not booking.decision with data.handbook as garden
		with keepers.said as the_greeter
		with input as asking("committee:choir", ["President"])
	not booking.decision with data.handbook as garden with input as asking("membership", ["President"])
}
