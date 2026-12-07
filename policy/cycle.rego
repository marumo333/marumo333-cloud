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

has_pending if is_number(input.pending_features)

has_pending_followups if is_number(input.pending_followups)

deny contains "action は open_next" if not has_action

deny contains "current_cycle.human_approved は真偽値" if {
	input.action == "open_next"
	not has_human_approved
}

deny contains "open_cycle_pr は真偽値" if {
	input.action == "open_next"
	not has_open_pr
}

deny contains "pending_features は数値" if {
	input.action == "open_next"
	not has_pending
}

deny contains "pending_followups は数値" if {
	input.action == "open_next"
	not has_pending_followups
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

deny contains "未処理の cycle-followup Feature があるので再起しない" if {
	input.action == "open_next"
	input.pending_followups > 0
}

# 次周は承認、開いている cycle PR、未処理 followup で決める。1マージで1周。
