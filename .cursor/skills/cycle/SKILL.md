---
name: cycle
description: 子を出すときの dispatch と token_ledger を記録する。次の周はマージ後の承認で開く。
---

# cycle skill（[[0039]] / [[0052]]）

hooks から Task は起動しない。skill の used / skipped と辺は記録しない。

## ノード（`cycle/required-cycle.json`）

`harness-api-budget` が必須ノードである。`adversarial-review` / `verify` / `reflect` は必須ではない。新しい周で verify と reflect を起動すると feature-gate が失敗する。

## ディスパッチと観測（[[0045]]）

親が子を起動する直前:

`node scripts/harness-query.mjs --cycle C-NNNN --node skill:harness-api-budget --context-mode packet --adr docs/decisions/0045-dispatch-context-packet.md`

`node scripts/cycle-record.mjs --type dispatch --cycle C-NNNN --node skill:harness-api-budget --seq 1 --seat parent --escalate stay --sha256 <packetのsha256>`

周の観測（`$` は書かない。`need_rerun` に足さない）:

`node scripts/cycle-record.mjs --type token_ledger --cycle C-NNNN --seat parent --effort medium --packet-bytes N --tasks N --zero-value-reinject false`

Feature 票は作らない。reflector は起動しない。

## 再起

人間が作業の PR をマージしたあと `cycle-after-merge` は承認を記録し、入場が通るとき次の cycle を `after-merge` で開く。記録はマージ先へ直接載る。記録用の PR は開かない。開いた `cycle/` の PR があるあいだは次周を開かない。枝が `cycle/` のマージでは承認も次周も書かない。Feature は起票しない。次の周は、承認と、開いている cycle の PR で決める。Feature 件数では決めない。
`human_approved` は CLI から書かない。
