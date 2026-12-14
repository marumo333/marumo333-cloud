# marumo-cloud

Cursor のクラウドで開発を閉じる**テンプレート**。対象は席・正本・ゲート・cycle（[ADR 0039](docs/decisions/0039-harness-template-cycle-graph.md)）。
ライセンスは [MIT](LICENSE)（Copyright (c) 2026 marumo333）。

## 実行環境

開発は Cursor のクラウドに統一する。ゲート（`feature-gate` / OPA）は Linux amd64 の CI と、commit 前 hook で通す。macOS / Windows / Linux arm64 ではゲートは動かない。
スキルと agent は `.cursor/` にある。手元の clone は閲覧と空リポへの載せに使う。commit とゲートはクラウドまたは Actions で通す。

## ガードの限界

秘密の読み取りガードが止めるのは、ファイルを直接開く読みと、`cat` / `head` / `tail` / `less` / `more` / `source` / `printenv` だけである。`grep`、`awk`、`python` の open、`cp` は止まらない。拒否リストを足しても、シェルの書き方は残る。確実に守ることは、秘密をリポジトリへ置かないことである。

commit ガードは `--no-verify` と `-n` に加え、同じコマンドの単純な代入、`sh -c` と `eval` の中、`printf` や `echo` を `sh` へ渡す書き方、フラグ位置のコマンド置換を拒否する。`-F` と `--file` の値にあるコマンド置換は hook 回避にしない。壊れた hook 入力は許可に倒さず拒否する。完全なシェル解析ではない。

秘密の書き込みは、パスが `src` であるかに依存しない。実 `.env` と、ステージ済みファイルの秘密文字列は、commit の検査が止める。

## 何をするか

- 席: 親は grok-4.7-xhigh。検証は親が契約と feature-gate を実行する。検証用の subagent は出さない
- 機能の正本は `features/<slug>/` の振る舞いとテスト。機能ごとに ADR、レビュー、proposed、admitted は作らない
- ゲート: `node scripts/feature-gate.mjs`。OPA は policy のテスト、差分パスの分類、マージ後の入場、dispatch の deny を評価する。契約の入出力と作業ログは Node が見る。自己改善ループそのものではない。例示、列挙、モデル検査、証明は互いの合格を兼ねず、`pnpm test` が分ける（[ADR 0054](docs/decisions/0054-four-verification-roles.md)）
- 管理: 人間のマージが承認を `cycle/events.jsonl` に載せる。次の周は、承認があることと、開いている `cycle/` の PR が無いことで開く。省略率と Feature 件数は見ない
- 再起: 人間が作業の PR をマージすると承認をマージ先へ直接載せる。入場が通れば次の cycle が開く。記録用の PR は開かない。Feature 票は開かない。エージェントは自動起動しない
- パッケージ: pnpm（[ADR 0041](docs/decisions/0041-pnpm-package-manager.md)）
- commit: hook 必須。主語は `feat:` / `fix:` / `docs:` 等 + 日本語（[ADR 0042](docs/decisions/0042-always-on-precommit-ja-conventional.md)）

手順の本体は [TEMPLATE.md](TEMPLATE.md)。

## 開発ホスト

開発は Cursor のクラウドに統一する。画面を閉じるのは Grok Bot だけである。契約は [`AGENTS.md`](AGENTS.md)。入口は `.cursor/hooks.json` と `AGENTS.md` と `.cursor/environment.json`。スキルと agent は `.cursor/` にある。

`CLAUDE.md` は置かない。`pnpm install` は git hooks を入れる。クラウドも手元もプロバイダとモデルは聞かない。実行モデルは grok-4.7-xhigh。

## 最初にやること

どのホストでも clone 後は `pnpm install`（git hooks も入る）。プロバイダとモデルは聞かない。実行モデルは grok-4.7-xhigh。プロダクトの始め方は [TEMPLATE.md](TEMPLATE.md) の「プロダクトを始める」。機能ごとに ADR は起票しない。

空リポへ載せる手順は [TEMPLATE.md](TEMPLATE.md)。
完了はクラウドまたは Actions 上で `node scripts/feature-gate.mjs` が緑であること。ハーネスにテストがある変更は `pnpm test` が緑であること（[ADR 0016](docs/decisions/0016-definition-of-done.md)）。

## アーキテクチャ

このハーネスは席・ゲート・cycle で回る。入力は人間の依頼と `features/<slug>/` の振る舞い、
実行は席、token効率化は code-mode と packet、品質ゲートは hooks と feature-gate、
成果は振る舞いのテストと `docs/decisions/` と policy、フィードバックは人間がマージした次の cycle である。
監査の主体は親である。モデルは grok-4.7-xhigh。Uber の Gateway や艦隊は置かない。feature-gate は OPA のテスト、契約の実行、要件オラクル、レビュー上限、作業ログ、要件か設計の入出力を実行する。要件を書いた実装は、その入出力で実行する。型定義があるときだけ `tsc --noEmit` を見る。`crates/` は `cargo test` を見る。正本へは書かない。

図は [`docs/architecture/`](docs/architecture/) のアーキテクチャ概要。実線は実行で、止まっている。破線は条件で、流れる。編集する正は同ディレクトリの mermaid（[`review-overview.mmd`](docs/architecture/review-overview.mmd) ほか）。README には画像だけを出す。

### 入口

以前は、契約が特定のモデル名を書き、動く入口は Cursor だけだった。いまは、クラウドの起動が git clone のあと初期化する。

初期化のコマンドは `node scripts/init.mjs --product` である。これは消すファイルの一覧を出すだけで、ファイルは残す。プロダクトの remote で実際に戻すのは `node scripts/init.mjs --product --apply` だけである。そのとき `cycle/events.jsonl` は空の `C-0001` になり、正本の yaml は残る。`docs/` は日付付きの日記と、決定以外の調査や図を落とす。`docs/decisions/` は残す。このテンプレートの remote では消さない。フォークしただけでは消えない。

依存の `pnpm install` は git hooks を書く。クラウドも手元もプロバイダとモデルは聞かない。入口は `AGENTS.md` と `.cursor/` を読む。実行モデルは grok-4.7-xhigh。答えは共有の yaml に書く。

モデルとレビューのあと、人間が作業の PR をマージすると承認をそのマージ先の `cycle/events.jsonl` へ直接載せる。入場が通るとき次の cycle が開く。開いた `cycle/` の PR があるあいだは次周を開かない。記録用の PR は開かない。枝が `cycle/` のマージでは、承認も次周も書かない。

![入口の as-is と to-be](docs/architecture/host-entry-as-is-to-be.gif)

### モデルとレビュー

常時の席は親である。実行モデルは grok-4.7-xhigh。図の順は、人間の依頼、親、実装、git commit の feature-gate、要件オラクル、印、push、人間のマージである。要件が無いときは選択で止まり、ユーザーが要否を決める。git add の前は作業中であり、検査は commit のときに動く。印は push の前に commit する。印が無い push は hook が拒否する。入場が通るとき、次の cycle が開く。

計画確認のあと、ファイルが重ならないスライスは grok-4.7-xhigh で同時に進めるのが既定。重なるファイルは親が書く。枝に分けて後からマージする十数体は入れない。完成は 1 本の PR。指摘は直す、検討、記録、却下に分ける。verifier と reflector は起動せず、feature-gate が 0 回で拒否する。根拠は [モデルの層と並列実行](docs/multi-agent-and-pins.md)。

モデルは grok-4.7-xhigh。役割と effort は `cycle/model-routing.yaml` に残す。ゲートが見るのは席トークンと件数と effort の幅で、yaml の製品スラッグは grok-4.7-xhigh だけを見る。どの agent の `model:` も grok-4.7-xhigh。根拠は [モデルの層と並列実行](docs/multi-agent-and-pins.md)。

実行の一覧は Cursor のクラウド実行面で見る。このリポジトリは席の許可とゲートである。数十体を `packet.rego` の席にはしない。根拠は [モデルの層と並列実行](docs/multi-agent-and-pins.md)。

![モデルとレビュー](docs/architecture/review-overview.gif)

### 監査

上から下へ、人間の依頼、監査する親、token効率化、packet、契約と feature-gate、hooks、PR、人間マージ、`docs/decisions` である。実線だけなので、この図は動かない。完成は 1 本の PR。正本へ入るのは人間マージだけ。

![監査](docs/architecture/audit-overview.gif)

### ランタイム

親から、検証、git hooks、feature-gate、cycle-record、packet の deny へ下りる。feature-gate から Rego への破線は判定のみで、正本へは書かない。人間マージの先は `features/<slug>/` と `docs/decisions/` である。子へ渡すのは packet だけ。会話履歴と `docs/learnings.md` の全文は継がない。

![ランタイム](docs/architecture/runtime-overview.gif)

### 再起的自己改善

人間がマージすると cycle-after-merge が動く。入場が通るときの破線だけが次の cycle へ進む。エージェントは自動起動しない。Feature 票は作らない。正本に残るのは `docs/decisions` と `features/<slug>/` だけ。記録はマージ先へ直接載る。記録用の PR は開かない。

![再起的自己改善](docs/architecture/self-improve-flow.gif)

## 構成

```
AGENTS.md         契約
.cursor/          hook / skill / agent / 検証環境
docs/decisions/   人の判断
docs/GLOSSARY.md  用語。ここに無い名前は作らない
docs/learnings.md 実行のメモ
cycle/            cycle の記録と席のピン
policy/           OPA。テスト、パス分類、マージ後の入場、dispatch の deny
formal/           例示、列挙、モデル検査、証明。プロダクトの DB ではない
scripts/          feature-gate、cycle-after-merge、cycle-record、githooks
```

プロダクトの始め方は [TEMPLATE.md](TEMPLATE.md) の「プロダクトを始める」。人の判断は [`docs/decisions/`](docs/decisions/)。
