---
name: verify
description: 完了判定は親がスクリプトを実行する。verifier subagent は起動しない。
---

# verify skill

完了は親が次を実行して決める。`verifier` は起動しない。出口コードが決まる処理を、別モデルに読み直させない。検証環境の操作は、親が Grok Bot を1回起動して行う。

1. `node scripts/feature-gate.mjs`
2. ハーネスにテストがある変更は `pnpm test`。この実行が例示、列挙、モデル検査、証明を分ける。要件オラクルは実装の実行で、モデル検査と証明の合格は数えない
3. 秘密は hook が拒否する
4. 重ならないスライスを同時に進めたときだけ、計画ファイルの `plan_confirm.status: approved`
5. 画面の差分は、スクリーンショットか録画を `cycle/runtime-verify.jsonl` に残す。行には各画面ファイルの sha256 を書く。検証環境は Cursor の `start` が配り、親が Grok Bot を1回起動して確認するを押す。code-review と security-review と verify のマーカーが無い push は hook が拒否する。verify から席は起動しない。

6. 自己レビューの直すが 0 のあと、マージの前に `node scripts/verify.mjs` を実行する。これが feature-gate と、ハーネスにテストがある変更の `pnpm test` を実行し、`cycle/pr-review.jsonl` に verify のマーカーを書く。マーカーが無い push と `gh pr create` は hook が拒否する。席は起動しない。

1つでも失敗なら、そのコマンドの出力を直す。別のモデルに再判定させない。
