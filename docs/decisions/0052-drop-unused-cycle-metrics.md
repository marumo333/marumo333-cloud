# ADR 0052: cycle の省略率と辺は入場に使わない

- 状態: 受理
- 日付: 2026-12-08
- 改正対象: [[0016]] の used/skipped 完了条件。[[0039]] 決定3の3指標と辺。
- 背景: `node_skip_rate` / `edge_skip_rate` / `state_integrity` はマージのたびに計算し、`policy/cycle.rego` の入力にしていた。規則は数であることだけを要求し、省略率では次の周を拒否しない。`cycle/required-cycle.json` の `edges` は空で、辺の省略率は常に 0 だった。`used` / `skipped` は `events.jsonl` への自己申告で、skill を実行した事実は入らない。commit とマージの合否は feature-gate、作業ログ、レビューマーカー、人間の承認、開いている cycle の PR が決める。
- 決定:
  1. **次の周の入場に省略率を渡さない。** `cycle-after-merge` が OPA に渡すのは、承認、開いている cycle の PR、未処理の followup 件数である。
  2. **辺は置かない。** `required-cycle.json` から `edges` を外す。`cycle-record` は `edge_state` と `node_state` を受け付けない。
  3. **used / skipped は完了条件にしない。** 記録の有無で feature-gate も次の周も決めない。
- 結果: 自己申告の指標を、既存の合否の前に足さない。承認と開いている cycle の PR と未処理 followup は残す。
- 関連: [[0016-definition-of-done]] [[0039-harness-template-cycle-graph]]
