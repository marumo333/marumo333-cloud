import { test } from 'node:test';
import assert from 'node:assert/strict';
import { behaviorRows, designBehaviorGaps } from './lib/design-behavior.mjs';
import { parentSatisfies } from './lib/parent-satisfies.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const ROW = '{ args: [11, 0, 10], returns: 10 }';
const CONTRACT = `export const behaviors = [\n\t${ROW},\n];\n`;

test('behaviors のオブジェクトを行として読む', () => {
	assert.deepEqual(behaviorRows(CONTRACT), ['{ args: [11, 0, 10], returns: 10 }']);
	assert.deepEqual(behaviorRows('export const behaviors = [];\n'), []);
	assert.deepEqual(behaviorRows('export const target = {};\n'), []);
});

test('型の括弧とコメントは振る舞い行にならない', () => {
	const typed = `export const behaviors: Array<{ args: [number, number, number]; returns: number }> = [\n\t/* { args: [1], returns: 1 } */\n\t{ args: [11, 0, 10], returns: 10 },\n];\n`;
	assert.deepEqual(behaviorRows(typed), ['{ args: [11, 0, 10], returns: 10 }']);
});

test('要件か設計を足した commit は、契約の新しい振る舞い行が無いと開く', () => {
	const beforeLog = '';
	const afterLog = `${JSON.stringify({ kind: 'decided', what: '設計', left: ['実装'] })}\n`;
	const gaps = designBehaviorGaps({
		beforeLog,
		afterLog,
		beforeContracts: [CONTRACT],
		afterContracts: [CONTRACT]
	});
	assert.deepEqual(gaps, ['設計の入出力が契約に無い']);
});

test('同じ commit で振る舞い行を足すと、要件も設計も閉じる', () => {
	const beforeLog = '';
	const afterLog = `${JSON.stringify({ kind: 'decided', what: '要件', left: ['実装'] })}\n`;
	const added = `export const behaviors = [\n\t${ROW},\n\t{ args: [1], throws: 'no' },\n];\n`;
	assert.deepEqual(
		designBehaviorGaps({
			beforeLog,
			afterLog,
			beforeContracts: [CONTRACT],
			afterContracts: [added]
		}),
		[]
	);
});

test('決めた行が増えていなければ、既存の clamp だけで通る', () => {
	const log = `${JSON.stringify({ kind: 'decided', what: '設計', left: ['実装'] })}\n${JSON.stringify({ kind: 'done', left: [] })}\n`;
	assert.deepEqual(
		designBehaviorGaps({
			beforeLog: log,
			afterLog: `${log}${JSON.stringify({ kind: 'self-review', sha256: 'a'.repeat(64), fix: 0, pass: 1, left: [] })}\n`,
			beforeContracts: [CONTRACT],
			afterContracts: [CONTRACT]
		}),
		[]
	);
});

test('既存の振る舞い行の複製は新しい入出力にならない', () => {
	const doubled = CONTRACT.replace(`${ROW},`, `${ROW},\n\t${ROW},`);
	const afterLog = `${JSON.stringify({ kind: 'decided', what: '設計', left: ['実装'] })}\n`;
	assert.deepEqual(
		designBehaviorGaps({
			beforeLog: '',
			afterLog,
			beforeContracts: [CONTRACT],
			afterContracts: [doubled]
		}),
		['設計の入出力が契約に無い']
	);
});

test('親の実装がすでに満たす行は、新しい入出力にならない', async () => {
	const hit = await parentSatisfies(ROOT, 'HEAD', 'scripts/lib/clamp.ts', 'clamp', {
		args: [5, 0, 10],
		returns: 5
	});
	const miss = await parentSatisfies(ROOT, 'HEAD', 'scripts/lib/clamp.ts', 'clamp', {
		args: [5, 0, 10],
		returns: 99
	});
	const missing = await parentSatisfies(ROOT, 'HEAD', 'scripts/lib/no-such-module.mjs', 'clamp', {
		args: [1],
		returns: 1
	});
	assert.equal(hit, 'satisfies');
	assert.equal(miss, 'misses');
	assert.equal(missing, 'absent');
	const row = '{ args: [5, 0, 10], returns: 5 }';
	const afterLog = `${JSON.stringify({ kind: 'decided', what: '設計', left: ['実装'] })}\n`;
	assert.deepEqual(
		designBehaviorGaps({
			beforeLog: '',
			afterLog,
			beforeContracts: ['export const behaviors = [];\n'],
			afterContracts: [`export const behaviors = [\n\t${row},\n];\n`],
			satisfiedByParent: [row]
		}),
		['親の実装がすでにこの入出力を満たす']
	);
});

test('空のオブジェクトは入出力にならない', () => {
	const afterLog = `${JSON.stringify({ kind: 'decided', what: '設計', left: ['実装'] })}\n`;
	const added = 'export const behaviors = [\n\t{ args: [11, 0, 10], returns: 10 },\n\t{},\n];\n';
	assert.deepEqual(
		designBehaviorGaps({
			beforeLog: '',
			afterLog,
			beforeContracts: [''],
			afterContracts: [added]
		}),
		['契約の振る舞い行に args と returns か throws が無い']
	);
});
