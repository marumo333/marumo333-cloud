package cycle.admission_test

import rego.v1

import data.cycle.admission

test_ledger_admission_is_gone if {
	admission.ledger_removed
}
