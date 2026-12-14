import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { choiceGap, currentFigure } from './lib/current-state.mjs';
import { assertWorkEntry } from './lib/work-log.mjs';
import { designBehaviorGaps } from './lib/design-behavior.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('現状の図は入口とゲートと承認を1枚に描く', () => {
	const dir = mkdtempSync(join(tmpdir(), 'figure-'));
	const figure = currentFigure(dir);
	assert.match(figure, /flowchart TB/);
	assert.match(figure, /AGENTS\.md/);
	assert.match(figure, /feature-gate/);
	assert.match(figure, /作業 PR のマージが承認/);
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
