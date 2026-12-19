import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function read(rel) {
	return readFileSync(join(ROOT, rel), 'utf8');
}

test('親は4分類を1回行い、直すだけコードを変える', () => {
	const skill = read('.cursor/skills/adversarial-review/SKILL.md');
	assert.match(skill, /tsc --noEmit/);
	assert.match(skill, /検証用の subagent は起動しない/);
	assert.match(skill, /直す/);
	assert.match(skill, /検討/);
	assert.match(skill, /記録/);
	assert.match(skill, /却下/);
	assert.match(skill, /二周目は開かない/);
	assert.match(skill, /直すが 0 なら止める/);
	assert.match(skill, /node scripts\/work-log\.mjs resume/);
	assert.doesNotMatch(skill, /3体/);
	assert.doesNotMatch(skill, /モード2/);
});

test('feature-gate の CI は同じ単体テストコマンドを実行する', () => {
	const workflow = read('.github/workflows/feature-gate.yml');
	assert.match(workflow, /node scripts\/run-harness-tests\.mjs/);
	assert.equal(workflow.includes('node --test scripts/'), false);
	assert.equal(workflow.includes('apt-get install -y ripgrep'), false);
});

test('CI は feature-gate より前に pnpm install する', () => {
	const workflow = read('.github/workflows/feature-gate.yml');
	const installAt = workflow.indexOf('pnpm install --frozen-lockfile');
	const gateAt = workflow.indexOf('HARNESS_ROOT=');
	assert.ok(installAt >= 0, 'pnpm install が workflow に無い');
	assert.ok(gateAt >= 0, 'PR ツリーへ向けた feature-gate の起動が workflow に無い');
	assert.ok(installAt < gateAt, 'feature-gate は contract-check を呼ぶ。typescript は先に入れる');
});

test('CI は main の検査ロジックを PR ツリーに向け、policy は PR のまま', () => {
	const workflow = read('.github/workflows/feature-gate.yml');
	assert.match(workflow, /^on:\n {2}push:\n {2}pull_request:\n/m);
	assert.doesNotMatch(workflow, /pull_request_target/);
	assert.match(workflow, /contents: read/);
	assert.match(workflow, /HARNESS_ROOT=/);
	const checkout = workflow.indexOf('node scripts/feature-gate.mjs');
	const archive = workflow.indexOf('git archive origin/main scripts');
	assert.ok(checkout >= 0 && archive >= 0 && checkout < archive, 'チェックアウトのゲートが main のゲートより前');
	assert.match(workflow, /git archive origin\/main scripts/);
	assert.match(workflow, /ln -s .*node_modules/);
	assert.doesNotMatch(workflow, /OPA_POLICY_DIR/);
	assert.doesNotMatch(workflow, /contract-check\.mjs/);
	assert.doesNotMatch(workflow, /review-cap-check\.mjs/);
});

test('席ルーティングは検証 subagent を出さない', () => {
	const budget = read('.cursor/skills/harness-api-budget/SKILL.md');
	assert.match(budget, /verifier \/ reflector \/ 3体は起動しない/);
	assert.match(budget, /追加のモデル席は1回まで/);
	assert.match(budget, /skill:verify` と `skill:reflect` は起動しない/);
});

test('security-reviewer は毎タスクでは起動しない', () => {
	const agent = read('.cursor/agents/security-reviewer.md');
	assert.match(agent, /毎タスクでは起動しない/);
	assert.match(agent, /直す以外はコードを変えない/);
	assert.doesNotMatch(agent, /必ず使う/);
});

test('セキュリティ・振る舞い・設計は1回の読みに含め、観点ごとに席を増やさない', () => {
	const skill = read('.cursor/skills/adversarial-review/SKILL.md');
	assert.match(skill, /セキュリティ/);
	assert.match(skill, /振る舞い/);
	assert.match(skill, /設計/);
	assert.match(skill, /観点ごとに席は増やさない/);
	assert.doesNotMatch(skill, /3体/);
	const agent = read('.cursor/agents/security-reviewer.md');
	assert.match(agent, /振る舞い/);
	assert.match(agent, /設計/);
	assert.match(agent, /観点ごとに起動しない/);
	const budget = read('.cursor/skills/harness-api-budget/SKILL.md');
	assert.match(budget, /観点ごとに席は増やさない/);
	assert.match(budget, /3体のレビューは起動しない/);
});

test('画面の差分は親が実行し、追加のレビュー席は毎タスクでは起動しない', () => {
	const canon = read('AGENTS.md');
	assert.match(canon, /cycle\/runtime-verify\.jsonl/);
	assert.match(canon, /code-review と security-reviewer は毎タスクでは起動しない/);
	assert.match(canon, /レビュー subagent は起動しない/);
	assert.match(canon, /エージェントのフォルダは `\.cursor\/` だけである/);
	assert.doesNotMatch(canon, /同じ契約を使う/);
	assert.match(read('.cursor/skills/verify/SKILL.md'), /cycle\/runtime-verify\.jsonl/);
	assert.match(read('.cursor/skills/verify/SKILL.md'), /印が無い push は hook が拒否する/);
	assert.match(read('docs/GLOSSARY.md'), /\| レビューマーカー \|/);
	assert.match(read('.cursor/skills/adversarial-review/SKILL.md'), /cycle\/runtime-verify\.jsonl/);
	assert.match(read('docs/GLOSSARY.md'), /\| 画面検証 \|/);
	assert.match(read('AGENTS.md'), /Grok Bot を1回起動/);
	assert.match(read('AGENTS.md'), /127\.0\.0\.1:8765/);
	assert.match(read('.cursor/environment.json'), /verify-env-serve\.mjs/);
});

test('feature-gate の checkout はトークンを .git/config に残さない', () => {
	assert.match(read('.github/workflows/feature-gate.yml'), /persist-credentials:\s*false/);
});

test('クラウドの install は Lean の展開に使う zstd CLI を入れる', () => {
	const cloud = JSON.parse(read('.cursor/environment.json'));
	assert.match(cloud.install, /apt-get install -y -qq zstd /);
	assert.match(read('AGENTS.md'), /クラウドの install も zstd、git、OpenSSL、libzstd を apt で入れる/);
});

test('要件を決めるときと実装を確認するときは番号つきの選択肢を出す', () => {
	const canon = read('AGENTS.md');
	assert.match(canon, /要件を決めるとき/);
	assert.match(canon, /実装を確認するとき/);
	assert.match(canon, /番号つきの選択肢/);
	assert.match(canon, /指示を待たず/);
	assert.match(canon, /`--pick` は会話への提示の代わりにしない/);
	assert.doesNotMatch(canon, /調査で更新候補が複数あるとき/);
	assert.match(read('scripts/feature-gate.mjs'), /choiceMomentGapsAt/);
});

test('入れ子の tsconfig は、その木を型検査する CI が無いと失敗する', () => {
	assert.match(read('AGENTS.md'), /入れ子の tsconfig は、その木を型検査する CI が無いと失敗する/);
	assert.match(read('scripts/feature-gate.mjs'), /nestedTypecheckGaps/);
});

test('機械ゲートと親の3観点は人が頼まなくても走り、追加席だけが人を待つ', () => {
	const skill = read('.cursor/skills/adversarial-review/SKILL.md');
	assert.match(skill, /人がレビューを頼まなくても/);
	assert.match(skill, /追加のモデル席だけ/);
	const budget = read('.cursor/skills/harness-api-budget/SKILL.md');
	assert.match(budget, /人が頼まなくても行う/);
	assert.match(budget, /追加のモデル席だけが人の明示を待つ/);
	const template = read('TEMPLATE.md');
	assert.match(template, /人が頼まなくても commit で走る/);
	assert.match(template, /エージェントは自動起動しない/);
	assert.match(read('scripts/lib/run-pre-commit.mjs'), /feature-gate\.mjs/);
});
