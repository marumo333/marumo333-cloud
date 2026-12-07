# ハーネスを使っているリポジトリ

調査日: 2026-12-06（日本時間）。この文書は調査記録である。人の判断は `docs/decisions/` と `docs/learnings.md`、機能の判断は `features/<slug>/` に残す。調査時点の記述は下に残し、その後に足したゲートの拒否は「辺が無い」の末尾に書く。

非公開リポジトリの決定本文、画面の文言、設計の引用は写していない。残したのは、ゲートが読むパス、blob、作業ログの形、name とホストの世代である。

## 見え方

この接続から見えた GitHub code search で、`scripts/feature-gate.mjs` と `policy/canon.rego` を引いた。中身がこのハーネスのゲートと `product_path` だったのは、テンプレート `marumo333/marumo333-cloud` と下の5リポジトリである。同名でも中身が別のファイルは対象外にした。`marumo333/cursor-harness` は、この検索ではファイルが 0 だった。`toBeIcuros` の説明は、切り出した元を `cursor-harness` と書いている。

各リポジトリは既定ブランチ `main` の git tree を読み、`package.json`、契約ファイル、機能テストの有無、作業ログの形を見た。消費者のテストは、この環境では実行していない。最終 push は API の `pushed_at` を日本時間に直した。

| リポジトリ | 公開 | 最終 push（日本時間） | `package.json` の name |
| --- | --- | --- | --- |
| SuiteLLM | 公開 | 2026-12-04 22:47 | `marumo-cloud` |
| gijinote | 非公開 | 2026-11-30 09:28 | `gijinote` |
| corporate-website | 非公開 | 2026-10-23 15:57 | `marumo-cloud` |
| Chigaeshinon | 非公開 | 2026-12-06 02:50 | `eshinon` |
| toBeIcuros | 非公開 | 2026-12-06 02:24 | `to_be_icuros` |

## 同じ blob

5リポジトリとも、次はテンプレートと同じ blob である。

| パス | blob 先頭 |
| --- | --- |
| `contracts/clamp.contract.ts` | `49ae226ca6fd` |
| `scripts/contract-check.mjs` | `0e2420f25e28` |
| `cycle/required-cycle.json` | `6f9691c49e0f` |

調査時点の `required-cycle.json` の `edges` は空だった。skill の文章は前後を書いていた。機械のグラフに辺は無かった。この空の辺と、合否に使っていなかった省略率は [[0052]] で外した。

契約ディレクトリにある実行対象は、テンプレートの `clamp` だけである。製品の入出力を表す契約行は、5リポジトリとも無い。

## ゲートの世代

`scripts/feature-gate.mjs` は3世代ある。

| blob 先頭 | リポジトリ | テンプレートとの関係 |
| --- | --- | --- |
| `dbdfb64aedb6` | Chigaeshinon、toBeIcuros | 調査時点のテンプレートと同じ |
| `86a8684e0df3` | gijinote、corporate-website | 古い。`policy/canon.rego` も互いと同じ `55318b19d201` |
| `3d8fc2291a25` | SuiteLLM | 上の2つとも違う。`policy/canon.rego` は `ca0a5b186dfe` |

`contract-check.mjs` は5つともテンプレートと同じなので、契約の検査そのものは同じである。違うのは、差分をプロダクトコードへ分類する側と、hook の世代である。

調査時点のプロダクトコードは `features/` と `src/` と `app/` だった。`apps/` と `crates/` は入っていなかった。差分がプロダクトコードを含まない commit は、ゲートが「プロダクト差分は無い」と出して、振る舞いのテストも型検査も走らなかった。いまの `product_path` は `apps/` と `crates/` を含む。

調査時点の `scripts/check-behavior.mjs` が見るのは、`features/<slug>/requirements.md` があり、その本文が WHEN / SHALL か Given / When / Then で埋まっていて、`features/<slug>/<slug>.test.mjs` が置き換え済みで成功することだった。隣にある別名のテストは実行していなかった。`design.md` の本文は実行しない。いまは同じディレクトリの `*.test.mjs` を実行する。

## 同じ課題

設計の文が実装へ落ちない、という穴は5リポジトリに共通する。記憶の欠落が主因ではない。ゲートが赤くするのは、契約の振る舞い行と、`requirements.md` に結び付いた1本の機能テストである。作業ログの `left` は作業名で、決定本文を次の実行へ渡さない。`done` と自己レビューの直す 0 は、その本文がコードと一致していなくても続きを空にする。

製品側で機能テストが実在する箇所はある。そこは穴の外である。

| リポジトリ | ゲートから見た形 |
| --- | --- |
| SuiteLLM | `features/nanoquant-glm/` に `design.md`、`requirements.md`、`tasks.md` がある。`nanoquant-glm.test.mjs` は同じディレクトリの推定とランクの入出力を断言する。Python のテストは `check-behavior` の対象外。契約は `clamp` のみ。name は `marumo-cloud` のまま |
| gijinote | `features/` に複数 slug があり、各 slug に `requirements.md` と `<slug>.test.mjs` がある。`design.md` は無い。`src/` があるので、その差分は型検査に入る。`pnpm test` はハーネスのランナーで、製品の Vitest は別スクリプト。契約は `clamp` のみ |
| corporate-website | `features/` `src/` `app/` `apps/` が無い。契約は `clamp` のみ。name は `marumo-cloud` のまま |
| Chigaeshinon | `features/` に `design.md` と `requirements.md` と slug 名のテストがある。`design.md` の状態行は、同じ木のテストが import するモジュールより古い。画面側の木は `apps/`、別実装は `crates/` にあり、どちらも `product_path` の外。契約は `clamp` のみ |
| toBeIcuros | `features/` に `design.md` と `requirements.md` と slug 名のテストがある。そのテストは `src/` の入出力を断言する。別名のテストが隣にあり、`check-behavior` は起動しない。画面側の木は `apps/` にあり、`product_path` の外。契約は `clamp` のみ |

作業ログがあるのは、現世代の2リポジトリだけである。

Chigaeshinon の `decided` は3行。`left` は取り込みと実装という作業名で、設計ファイルの項目は入っていない。いずれも `done` のあと、自己レビューの直すは 0。

toBeIcuros の `decided` は40行、`done` は43行、自己レビューは53行。`left` に設計の文が入っている行があり、そのあと `done` と直す 0 で閉じている。直すが一度 1 以上になり、次の行で 0 になっている周もある。閉じたあとに、契約ディレクトリのファイルはテンプレートの `clamp` のままである。

## それ以外

### テンプレートの手順と、実コピーが違う

`TEMPLATE.md` は、席・正本・ゲートをプロダクトへコピーしない、と書く。name が `marumo-cloud` で `policy/canon.rego` があるあいだは、機能ファイルを作らない、とも書く。見えた5リポジトリは、いずれもゲート、policy、契約、cycle をコピーしている。

| リポジトリ | name が `marumo-cloud` のまま | 機能ファイル | ホスト |
| --- | --- | --- | --- |
| SuiteLLM | はい | ある | `.claude` `.codex` `.agents` がある。`.cursor/skills` は空。hook は `block-env-read` `code-mode` `pre-commit`。`pr-open` は無い |
| gijinote | いいえ | ある | 上と同じホストと hook |
| corporate-website | はい | 無い | 上と同じホストと hook。最終 push は 2026-10-23 |
| Chigaeshinon | いいえ | ある | `.claude` `.codex` `.agents` は無い。`.cursor/skills` はハーネスの skill ではなく別系統。hook には `pr-open` がある。`hooks.json` の blob はテンプレートと違う |
| toBeIcuros | いいえ | ある | `.cursor/skills` はハーネスの skill。`hooks.json` はテンプレートと同じ `c2d072a458c4`。`docs/decisions/` はテンプレートの最後の番号の次から、製品の決定が5件足されている |

SuiteLLM は、name を変える前に機能ファイルがある、という手順の外側で進んでいる。corporate-website は、製品になる前のコピーが残っている。

### 作業ログが決定の保管場所になっている

作業ログの役割は、残りと、自己レビューの直す件数である。toBeIcuros では、設計の文そのものが `left` に入り、`done` で消える。次の実行が `node scripts/work-log.mjs resume` で読むのは、閉じていれば「続きは無い」である。

Chigaeshinon では、`left` が実装という作業名のまま閉じる。設計のどの項目が実装されたかは、ログからは読めない。

### 正本の番号が製品と混ざる

toBeIcuros は、コピーしたハーネスの決定の続き番号で、製品の判断を5件足している。テンプレート側の次の決定と番号が衝突する。製品の判断の置き場は、そのリポジトリの `docs/decisions/` でよい。番号をテンプレートの連番の続きにすると、取り込みのときに同じ番号が別の判断になる。

### 手順が2系統ある

Chigaeshinon の `.cursor/skills` は、ハーネスの skill ファイルが無く、別系統の skill が入っている。AGENTS とゲートはハーネスのままなので、同じリポジトリに手順が2つある。別系統は、設計のあとに skill を自動起動する仕組みを持たない。この調査は、ハーネスをその系統へ置き換える根拠にはならない。

### 辺が無い

調査時点の `cycle/required-cycle.json` は5リポジトリとも同じ blob で、`edges` は空だった。commit がゲートを呼ぶ、作業ログの続きが push を止める、レビューマーカーが push と `gh pr create` を止める、という遷移は hook とゲートの中にある。skill から skill への機械の辺は無い。テンプレートの空の辺は [[0052]] で外した。`beforeShellExecution` は、そのコマンドの許可と拒否だけである（`docs/decisions/0048-uber-code-mode.md`）。hook は次の skill を起動しない。

設計の文を実装へ渡す遷移は、hook で skill を起動する形には乗らない。ゲートがこれを見る。作業ログに要件か設計の行を足した commit は、同じ木の `contracts/*.contract.ts` に、親の木に無かった振る舞い行が要る。行には `args` と、`returns` か `throws` が要る。親に既にある行と同じ本文の複製は、新しい入出力に数えない。空の `behaviors` は契約検査が失敗する。`features/<slug>/` の `*.test.mjs` は、slug 名のファイル以外も実行する。`apps/` は型と画面検証の対象、`crates/` は `cargo test` の対象である。

## この調査が変えないもの

新しいフォルダは作っていない。判断の理由はいままでどおり `docs/decisions/` に残し、実行される入出力は `contracts/*.contract.ts` の振る舞い行に置く。作業ログは残作業のラッチのままにする。ゲートには、上に書いた拒否を足した。

各リポジトリで次に見る場所は、次のとおりである。

| 対象 | 見る場所 |
| --- | --- |
| テンプレート | 要件か設計の行を足す commit は、契約の新しい振る舞い行が同じ木に要る。`apps/` と `crates/` の差分はプロダクトコードである |
| SuiteLLM | name が `marumo-cloud` のまま機能ファイルがある。Python のテストは `check-behavior` の対象外。古いホストが残っている |
| gijinote | `pnpm test` はハーネスのランナーで、製品の Vitest は別スクリプト。契約は `clamp` のみ |
| corporate-website | 製品のディレクトリが無く、name は `marumo-cloud` のまま |
| Chigaeshinon | `design.md` の状態行と、機能テストが import するモジュールがずれている。`apps/` と `crates/` は `product_path` の外。skill が2系統 |
| toBeIcuros | 作業ログの `left` に設計の文が入り、`done` と直す 0 で閉じる。`apps/` は `product_path` の外。決定の番号がテンプレートの続きになっている |

成果物は、この文書1本である。
