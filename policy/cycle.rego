package cycle.admission

import rego.v1

# ヘルパーは完全ルール。欠落キーは deny（`not (x == …)` 内の未定義は hoisting される）

default allow := false

allow if {
	input.action == "open_next"
	count(deny) == 0
}

has_action if input.action == "open_next"

has_human_approved if input.current_cycle.human_approved == true

has_human_approved if input.current_cycle.human_approved == false

has_open_pr if input.open_cycle_pr == true

has_open_pr if input.open_cycle_pr == false

deny contains "action は open_next" if not has_action

deny contains "current_cycle.human_approved は真偽値" if {
	input.action == "open_next"
	not has_human_approved
}

deny contains "open_cycle_pr は真偽値" if {
	input.action == "open_next"
	not has_open_pr
}

deny contains "現サイクルの human_approved なしでは次周を開けない" if {
	input.action == "open_next"
	has_human_approved
	not input.current_cycle.human_approved == true
}

deny contains "未マージの cycle PR がある間は次周を開けない" if {
	input.action == "open_next"
	input.open_cycle_pr == true
}

# 次周はこのリポジトリの承認と、開いている cycle PR で決める。開発ごとの Feature 件数では決めない。
