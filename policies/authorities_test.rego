package org.fairgarden.authorities.policies_test

import data.org.fairgarden.authorities.policies.organizations
import data.org.fairgarden.authorities.policies.responsibilities
import data.org.fairgarden.authorities.policies.steps
import rego.v1

# A garden's documents, and those of the land trust it follows, each under its own namespace.
handbook := {
	"garden": {
		"organization": {
			"origins": [{"id": "trust", "name": "The Land Trust", "kind": "parent"}],
			"responsible_otherwise": {"outcome": "board", "label": "the Board", "authority": "board"},
			"step_otherwise": {"outcome": "nobody-in-particular", "label": "nobody in particular"},
		},
		"positions": {"treasurer": {"responsibilities": {"pays-the-bills": {
			"says": "Pays the bills",
			"outcome": "treasurer",
			"label": "the Treasurer",
			"authority": "position:treasurer",
		}}}},
		"committees": {"tools": {"responsibilities": {"lends-tools": {
			"says": "Lends tools",
			"outcome": "tools",
			"label": "the Tool Committee",
			"authority": "committee:tools",
		}}}},
		"policies": {"joining": {"responsibilities": {"joining": {
			"says": "Welcome a member",
			"outcome": "membership",
			"label": "the members",
			"authority": "membership",
		}}}},
		"procedures": {"buying": {"step_responsibilities": {"buying-ask": {
			"says": "Buying: asks",
			"outcome": "member",
			"label": "a member",
		}}}},
	},
	"trust": {
		"organization": {
			"responsible_otherwise": {"outcome": "trust-board", "label": "the Trust's Board", "authority": "board"},
			"step_otherwise": {"outcome": "trust-staff", "label": "the Trust's staff"},
		},
		"positions": {
			"executive-director": {"responsibilities": {"signs-licenses": {
				"says": "Signs licenses",
				"outcome": "executive-director",
				"label": "the Executive Director",
				"authority": "position:executive-director",
			}}},
			"treasurer": {"responsibilities": {"pays-the-bills": {
				"says": "Pays the bills",
				"outcome": "trust-treasurer",
				"label": "the Trust's Treasurer",
				"authority": "position:treasurer",
			}}},
		},
	},
}

# Asking whose a task is.
task(id) := {"facts": {"task": id}}

# Asking who does a step.
step(id) := {"facts": {"step": id}}

test_a_task_is_whoever_it_is_kept_beside if {
	tools := responsibilities.decision with data.handbook as handbook with input as task("lends-tools")
	tools.authority == "committee:tools"
	joining := responsibilities.decision with data.handbook as handbook with input as task("joining")
	joining.authority == "membership"
}

test_the_organizations_own_documents_say_first if {
	answer := responsibilities.decision with data.handbook as handbook with input as task("pays-the-bills")
	answer == {
		"outcome": "treasurer",
		"label": "the Treasurer",
		"authority": "position:treasurer",
		"missing": [],
	}
}

test_then_those_of_what_it_follows if {
	answer := responsibilities.decision with data.handbook as handbook with input as task("signs-licenses")
	answer.outcome == "executive-director"
}

test_anything_else_is_the_organizations_own_boards if {
	answer := responsibilities.decision with data.handbook as handbook with input as task("something-new")
	answer == {"outcome": "board", "label": "the Board", "authority": "board", "missing": []}
}

test_without_a_task_there_is_no_answer if {
	answer := responsibilities.decision with data.handbook as handbook with input as {"facts": {}}
	answer == {"outcome": null, "label": null, "missing": ["task"]}
}

test_a_step_is_whoever_the_procedure_says if {
	asking := steps.decision with data.handbook as handbook with input as step("buying-ask")
	asking == {"outcome": "member", "label": "a member", "missing": []}
	unheard := steps.decision with data.handbook as handbook with input as step("unheard-of")
	unheard.outcome == "nobody-in-particular"
}

test_a_group_that_wrote_its_own_has_said_it if {
	own := json.patch(handbook, [{
		"op": "add",
		"path": "/garden/policies/who-does-what",
		"value": {"decision": {"outcome": "x", "label": "X", "missing": []}},
	}])
	answer := responsibilities.decision with data.handbook as own with input as task("pays-the-bills")
	answer.outcome == "x"
}

test_an_organization_on_its_own_is_its_own if {
	alone := {"trust": handbook.trust}
	bills := responsibilities.decision with data.handbook as alone with input as task("pays-the-bills")
	bills.outcome == "trust-treasurer"
	other := responsibilities.decision with data.handbook as alone with input as task("something-new")
	other.outcome == "trust-board"
}

test_the_nearer_of_two_it_follows_says_first if {
	# The trust follows a state, whose answers would come first by name.
	chain := json.patch(handbook, [
		{
			"op": "add",
			"path": "/trust/organization/origins",
			"value": [{"id": "a-state", "name": "The State", "kind": "parent"}],
		},
		{"op": "add", "path": "/a-state", "value": {
			"organization": {},
			"positions": {"assessor": {"responsibilities": {
				"signs-licenses": {
					"says": "Signs licenses",
					"outcome": "assessor",
					"label": "the State Assessor",
					"authority": "position:assessor",
				},
				"keeps-the-register": {
					"says": "Keeps the register",
					"outcome": "assessor",
					"label": "the State Assessor",
					"authority": "position:assessor",
				},
			}}},
		}},
	])
	licenses := responsibilities.decision with data.handbook as chain with input as task("signs-licenses")
	licenses.outcome == "executive-director"
	register := responsibilities.decision with data.handbook as chain with input as task("keeps-the-register")
	register.outcome == "assessor"
	organizations.rank == {"garden": 0, "trust": 1, "a-state": 2} with data.handbook as chain
}

test_another_tenants_documents_say_nothing if {
	# Two gardens side by side, each for a tenant of its own, that follow the same trust.
	gardens := {
		"garden": json.patch(handbook.garden, [{"op": "add", "path": "/organization/tenants", "value": ["garden"]}]),
		"meadow": {
			"organization": {
				"tenants": ["meadow"],
				"origins": [{"id": "trust", "name": "The Land Trust", "kind": "parent"}],
				"responsible_otherwise": {"outcome": "a-meeting", "label": "a meeting", "authority": "membership"},
			},
			"positions": {},
		},
		"trust": handbook.trust,
	}
	asked := object.union(task("lends-tools"), {"tenant": "meadow"})
	tools := responsibilities.decision with data.handbook as gardens with input as asked
	tools.outcome == "a-meeting"
	at_the_garden := object.union(asked, {"tenant": "garden"})
	theirs := responsibilities.decision with data.handbook as gardens with input as at_the_garden
	theirs.outcome == "tools"
	organizations.rank == {"meadow": 0, "trust": 1} with data.handbook as gardens with input as asked
}
