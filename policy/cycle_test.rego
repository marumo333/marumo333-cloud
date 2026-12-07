package cycle.admission_test

import rego.v1

import data.cycle.admission

base := {
	"action": "open_next",
	"current_cycle": {"human_approved": true},
	"open_cycle_pr": false,
	"pending_features": 1,
	"pending_followups": 0,
}

test_allow_open_next_after_approve if {
	admission.allow with input as base
}

test_deny_without_human_approved if {
	not admission.allow with input as object.union(base, {"current_cycle": {"human_approved": false}})
}

test_deny_when_cycle_pr_open if {
	not admission.allow with input as object.union(base, {"open_cycle_pr": true})
}

test_deny_when_followup_pending if {
	not admission.allow with input as object.union(base, {"pending_followups": 1})
}

test_deny_when_human_approved_missing if {
	not admission.allow with input as {
		"action": "open_next",
		"current_cycle": {},
		"open_cycle_pr": false,
		"pending_features": 1,
		"pending_followups": 0,
	}
}

test_deny_when_open_pr_missing if {
	not admission.allow with input as {
		"action": "open_next",
		"current_cycle": {"human_approved": true},
		"pending_features": 1,
		"pending_followups": 0,
	}
}

test_deny_when_pending_missing if {
	not admission.allow with input as {
		"action": "open_next",
		"current_cycle": {"human_approved": true},
		"open_cycle_pr": false,
		"pending_followups": 0,
	}
}

test_deny_when_followups_missing if {
	not admission.allow with input as {
		"action": "open_next",
		"current_cycle": {"human_approved": true},
		"open_cycle_pr": false,
		"pending_features": 1,
	}
}
