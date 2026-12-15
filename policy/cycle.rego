package cycle.admission

import rego.v1

# 台帳の入場は無い。main の feature-gate がこのファイルを要求する間だけ残す。
ledger_removed if { true }
