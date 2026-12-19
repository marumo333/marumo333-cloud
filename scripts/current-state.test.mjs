import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { choiceGap, currentFigure, existingDeps, skillWorkflowGaps } from './lib/current-state.mjs';
import { assertWorkEntry } from './lib/work-log.mjs';
import { designBehaviorGaps } from './lib/design-behavior.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('現状の図は入口とゲートと承認を1枚に描く', () => {
	const dir = mkdtempSync(join(tmpdir(), 'figure-'));
	const figure = currentFigure(dir);
	assert.match(figure, /flowchart TB/);
	assert.match(figure, /AGENTS\.md/);
	assert.match(figure, /feature-gate/);
	assert.match(figure, /人間が作業の PR をマージする/);
	assert.doesNotMatch(figure, /作業 PR のマージが承認/);
	assert.doesNotMatch(figure, /要件オラクル/);
	assert.doesNotMatch(figure, /例示、列挙、モデル検査、証明/);
});

test('要件と formal がある木は図にその節を足す', () => {
	const dir = mkdtempSync(join(tmpdir(), 'figure-'));
	mkdirSync(join(dir, 'requirements'));
	writeFileSync(join(dir, 'requirements', 'clamp-mid.json'), '{}\n');
	mkdirSync(join(dir, 'formal'));
	writeFileSync(join(dir, 'formal', 'store.mjs'), 'export {}\n');
	const figure = currentFigure(dir);
	assert.match(figure, /要件オラクル/);
	assert.match(figure, /例示、列挙、モデル検査、証明/);
});

function choiceRow(extra) {
	return {
		kind: 'progress',
		what: '選択',
		choices: [
			{ label: '図と停止', 推奨: true },
			{ label: '図だけ足す' }
		],
		自由記述: '',
		pick: '図と停止',
		paths: ['scripts/lib/current-state.mjs'],
		既存: [],
		...extra
	};
}

test('実装差分は選択の paths に無いと残る', () => {
	assert.deepEqual(choiceGap(['docs/learnings.md'], ''), []);
	assert.deepEqual(choiceGap(['scripts/lib/current-state.mjs'], ''), ['scripts/lib/current-state.mjs']);
	assert.deepEqual(choiceGap(['scripts/lib/current-state.mjs'], `${JSON.stringify(choiceRow())}\n`), []);
	assert.deepEqual(
		choiceGap(['scripts/lib/current-state.mjs'], `${JSON.stringify(choiceRow({ pick: '   ' }))}\n`),
		['scripts/lib/current-state.mjs']
	);
});

test('選択は推奨が1つある複数と自由記述の欄を持つ', () => {
	const path = 'scripts/lib/current-state.mjs';
	const gap = (row) => choiceGap([path], `${JSON.stringify(row)}\n`);
	assert.deepEqual(gap(choiceRow({ choices: [{ label: '図と停止', 推奨: true }] })), [path]);
	assert.deepEqual(
		gap(
			choiceRow({
				choices: [
					{ label: '図と停止', 推奨: true },
					{ label: '図だけ足す', 推奨: true }
				]
			})
		),
		[path]
	);
	const noFree = choiceRow();
	delete noFree.自由記述;
	assert.deepEqual(gap(noFree), [path]);
	assert.deepEqual(gap(choiceRow({ pick: '欄に書いた本文', 自由記述: '欄に書いた本文' })), []);
	assert.deepEqual(gap(choiceRow({ pick: 'どれでもない', 自由記述: '' })), [path]);
	assertWorkEntry(choiceRow({ paths: ['scripts/feature-gate.mjs'] }));
	assert.throws(() => assertWorkEntry(choiceRow({ paths: ['scripts/feature-gate.mjs'], 自由記述: undefined })), /自由記述/);
	const older = `${JSON.stringify(choiceRow())}\n${JSON.stringify(choiceRow({ paths: ['scripts/other.mjs'] }))}\n`;
	assert.deepEqual(choiceGap(['scripts/lib/current-state.mjs'], older), ['scripts/lib/current-state.mjs']);
	assert.deepEqual(
		choiceGap(['scripts/lib/current-state.mjs'], `${JSON.stringify(choiceRow({ paths: ['scripts/lib/current-state.mjs', 'scripts/feature-gate.mjs'] }))}\n`),
		['scripts/lib/current-state.mjs']
	);
	assert.deepEqual(choiceGap(['scripts/lib/current-state.mjs'], `${JSON.stringify(choiceRow())}\n`, ['scripts/lib/work-log.mjs']), [
		'既存の実装が選択と違う'
	]);
});

test('既存の依存は、変更が読むファイルとそれを読むファイル', () => {
	const dir = mkdtempSync(join(tmpdir(), 'deps-'));
	mkdirSync(join(dir, 'scripts', 'lib'), { recursive: true });
	writeFileSync(join(dir, 'scripts', 'lib', 'b.mjs'), 'export const b = 1;\n');
	writeFileSync(join(dir, 'scripts', 'a.mjs'), "import { b } from './lib/b.mjs';\n");
	writeFileSync(join(dir, 'scripts', 'c.mjs'), "import { a } from './a.mjs';\nexport const c = 1;\n");
	assert.deepEqual(existingDeps(dir, ['scripts/a.mjs']), ['scripts/c.mjs', 'scripts/lib/b.mjs']);
});

test('実装差分で learnings が無いときは reflect が残る', () => {
	assert.deepEqual(skillWorkflowGaps(['docs/learnings.md']), []);
	assert.deepEqual(skillWorkflowGaps(['scripts/a.mjs', 'docs/learnings.md']), []);
	assert.deepEqual(skillWorkflowGaps(['scripts/a.mjs']), ['reflect: docs/learnings.md に短く書く']);
});

test('選択は作業ログに書け、契約の新しい入出力を要求しない', () => {
	assertWorkEntry(choiceRow({ paths: ['scripts/feature-gate.mjs'] }));
	const row = JSON.stringify({
		kind: 'decided',
		what: '選択',
		pick: '図と停止',
		paths: ['scripts/feature-gate.mjs'],
		left: ['実装']
	});
	assert.deepEqual(
		designBehaviorGaps({
			beforeLog: '',
			afterLog: `${row}\n`,
			beforeContracts: ['export const behaviors = [];\n'],
			afterContracts: ['export const behaviors = [];\n']
		}),
		[]
	);
});

test('ゲートは選択の欠けを図つきで止める', () => {
	const gate = readFileSync(join(ROOT, 'scripts/feature-gate.mjs'), 'utf8');
	assert.match(gate, /choiceGapAt/);
	assert.match(gate, /currentFigure/);
	assert.match(gate, /人の選択が無い/);
	assert.match(gate, /自由記述/);
});

test('要件の差分は選択が無いと残る', () => {
	assert.deepEqual(choiceGap(['requirements/clamp-mid.json'], ''), ['requirements/clamp-mid.json']);
	assert.deepEqual(choiceGap(['features/demo/requirements.md'], ''), ['features/demo/requirements.md']);
	const row = choiceRow({ paths: ['requirements/clamp-mid.json'] });
	assert.deepEqual(choiceGap(['requirements/clamp-mid.json'], `${JSON.stringify(row)}\n`), []);
});

test('要件を決めた記録と、実装の確認の自己レビューは選択が無いと残る', async () => {
	const { choiceMomentGaps } = await import('./lib/current-state.mjs');
	const decided = `${JSON.stringify({ kind: 'decided', what: '要件', left: ['実装'] })}\n`;
	assert.deepEqual(choiceMomentGaps('', decided), ['要件設定の選択が無い']);
	const withChoice = `${JSON.stringify(choiceRow({ paths: ['features/demo/requirements.md'] }))}\n${decided}`;
	assert.deepEqual(choiceMomentGaps('', withChoice), []);
	const done = `${withChoice}${JSON.stringify({ kind: 'done', left: [] })}\n`;
	const reviewed = `${done}${JSON.stringify({ kind: 'self-review', sha256: 'a'.repeat(64), fix: 0, pass: 1, left: [] })}\n`;
	assert.deepEqual(choiceMomentGaps('', reviewed), ['実装確認の選択が無い']);
	const confirmed = `${done}${JSON.stringify(choiceRow({ paths: ['scripts/feature-gate.mjs'] }))}\n${JSON.stringify({ kind: 'self-review', sha256: 'a'.repeat(64), fix: 0, pass: 1, left: [] })}\n`;
	assert.deepEqual(choiceMomentGaps('', confirmed), []);
	assert.deepEqual(choiceMomentGaps(reviewed, reviewed), []);
});
