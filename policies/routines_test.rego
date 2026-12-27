package org.fairgarden.operations.policies.routines_test

import data.org.fairgarden.operations.policies.routines
import rego.v1

# A garden that waters its beds every day from May to October and sweeps every
# three days, and the land trust it follows, which turns the compost every month.
handbook := {
	"garden": {
		"organization": {"origins": [{"id": "trust", "name": "The Land Trust", "kind": "parent"}]},
		"policies": {
			"care-of-the-garden": {
				"terms": {
					"watering": {"every": 1, "unit": "day", "months": ["may", "june", "july", "august", "september", "october"]},
					"sweeping": {"every": 3, "unit": "day"},
				},
				"responsibilities": {"watering": {
					"says": "Sees that watering the beds is done",
					"outcome": "grounds",
					"label": "the Grounds Committee",
					"authority": "committee:grounds",
				}},
			},
			"how-the-dues-are-paid": {
				"terms": {
					"season": {"every": 1, "unit": "month", "months": ["april", "may", "june", "july"]},
					"sweeping": {"every": 1, "unit": "month"},
				},
				"ways_to_pay": true,
			},
		},
		"committees": {"grounds": {"responsibilities": {"assigning-sweeping": {
			"says": "Asks somebody to do sweeping the paths each time",
			"outcome": "grounds-committee-head",
			"label": "the Grounds Committee Head",
			"authority": "position:grounds-committee-head",
			"assigns": "sweeping",
		}}}},
		"procedures": {"watering-the-beds": {
			"carries_out": {"policy": "care-of-the-garden", "term": "watering", "assignedBy": "The Watering Coordinator"},
			"responsibilities": {"assigning-watering": {
				"says": "Asks somebody to do watering the beds each time",
				"outcome": "watering-coordinator",
				"label": "the Watering Coordinator",
				"authority": "position:watering-coordinator",
				"assigns": "watering",
			}},
		}},
	},
	"trust": {
		"organization": {},
		"policies": {"compost": {"terms": {"turning": {"every": 1, "unit": "month"}}}},
	},
}

# Asking about a routine.
asking(facts) := {"facts": facts}

test_due_on_the_day if {
	answer := routines.decision with data.handbook as handbook
		with input as asking({"routine": "watering", "days-since": 1, "month": "june"})
	answer.outcome == "due"
	answer.responsible.authority == "committee:grounds"
	answer.procedures == ["watering-the-beds"]
}

test_who_asks_somebody_to_do_it if {
	watering := routines.decision with data.handbook as handbook
		with input as asking({"routine": "watering", "days-since": 1, "month": "june"})
	watering.assigns == {
		"says": "Asks somebody to do watering the beds each time",
		"outcome": "watering-coordinator",
		"label": "the Watering Coordinator",
		"authority": "position:watering-coordinator",
	}
	sweeping := routines.decision with data.handbook as handbook
		with input as asking({"routine": "sweeping", "days-since": 1})
	sweeping.assigns.authority == "position:grounds-committee-head"
}

test_not_yet_and_overdue if {
	early := routines.decision with data.handbook as handbook
		with input as asking({"routine": "sweeping", "days-since": 2})
	early.outcome == "not-yet"
	due := routines.decision with data.handbook as handbook
		with input as asking({"routine": "sweeping", "days-since": 3})
	due.outcome == "due"
	late := routines.decision with data.handbook as handbook
		with input as asking({"routine": "sweeping", "days-since": 4})
	late.outcome == "overdue"
}

test_out_of_season if {
	answer := routines.decision with data.handbook as handbook
		with input as asking({"routine": "watering", "days-since": 9, "month": "december"})
	answer.outcome == "out-of-season"
}

test_what_is_missing if {
	month := routines.decision with data.handbook as handbook
		with input as asking({"routine": "watering", "days-since": 1})
	month.missing == ["month"]
	days := routines.decision with data.handbook as handbook with input as asking({"routine": "sweeping"})
	days.missing == ["days-since"]
	routine := routines.decision with data.handbook as handbook with input as asking({})
	routine.missing == ["routine"]
	unset := routines.decision with data.handbook as handbook
		with input as asking({"routine": "nobody-set-this", "days-since": 1})
	unset == {"outcome": null, "label": null, "missing": ["routine"]}
}

# A way to pay the dues is a schedule as well, and nobody's to do: neither one
# of its own name, nor one that is called what a routine is.
test_a_way_to_pay_is_no_routine if {
	season := routines.decision with data.handbook as handbook
		with input as asking({"routine": "season", "days-since": 31, "month": "june"})
	season == {"outcome": null, "label": null, "missing": ["routine"]}
	sweeping := routines.decision with data.handbook as handbook
		with input as asking({"routine": "sweeping", "days-since": 3})
	sweeping.outcome == "due"
}

test_what_it_follows_sets_too if {
	answer := routines.decision with data.handbook as handbook
		with input as asking({"routine": "turning", "days-since": 30})
	answer.outcome == "due"
	answer.procedures == []
	not answer.assigns
	not answer.responsible
}
