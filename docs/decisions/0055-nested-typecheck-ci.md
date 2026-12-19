# ADR 0055: 入れ子の tsconfig は、その木を型検査する CI を必須にする

- 状態: 受理
- 日付: 2026-12-20
- 改正対象: [[0014]] の型検査の範囲。既定の `tsc --noEmit` は残す。
- 背景: feature-gate の型検査は `tsconfig.json`、`src/tsconfig.json`、`app/tsconfig.json`、`apps/tsconfig.json` の先勝ちである。`apps/web/tsconfig.json` のように入れ子の木は、この探索に入らない。ゲート自身が入れ子を型検査すると、プロダクトが自分の workflow で見ている型検査と二重になる。増えたファイルの型検査は、その木を見る CI を足すことが TDD の制約である。
- 決定:
  1. **既定の型検査の探索は変えない。** 先勝ちの1つの tsconfig だけを `tsc --noEmit` する。
  2. **入れ子の tsconfig は CI を必須にする。** `app/` と `apps/` の下で、既定の4パス以外の `tsconfig.json` があるとき、`.github/workflows` のどれかがそのディレクトリを書き、かつ `typecheck` か `tsc` を書かないと feature-gate は失敗する。
  3. **ゲート自身は入れ子の木を型検査しない。** プロダクトの Worker や画面の型検査は、そのプロダクトの CI が行う。
- 結果: 入れ子の tsconfig を足した実装は、型検査の CI を同じ変更で足さないと通らない。テンプレートに `apps/` が無いあいだ、この検査は欠けを出さない。
- 関連: [[0014]] [[0016]] [[0051]]
