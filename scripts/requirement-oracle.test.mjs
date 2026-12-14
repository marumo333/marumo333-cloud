import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copiedReturn, isPublicAddress, moduleInside, oracleGaps, oracleReport } from './lib/requirement-oracle.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('期待値が実装の字句なら落ちる', () => {
	const source = "export function note() { return 'auto-generated style note'; }\n";
	assert.equal(copiedReturn(source, 'auto-generated style note'), true);
	assert.equal(copiedReturn(source, '別の観測'), false);
	assert.equal(copiedReturn('return 5;\n', 5), true);
	assert.equal(copiedReturn('return Math.min(hi, value);\n', 5), false);
	const gaps = oracleGaps([
		{
			id: 'note',
			path: 'requirements/note.json',
			module: 'src/note.ts',
			source,
			returns: 'auto-generated style note',
			observed: { returns: 'auto-generated style note' },
			commits: []
		}
	]);
	assert.ok(gaps.includes('note: 期待値が実装の字句'));
});

test('モデルの合格だけでは通さない', () => {
	assert.deepEqual(oracleGaps([{ id: 'memory', by: 'lean' }]), ['memory: モデルの合格は要件の実行にしない']);
	assert.deepEqual(oracleGaps([{ id: 'race', by: 'tlc' }]), ['race: モデルの合格は要件の実行にしない']);
	assert.deepEqual(oracleGaps([{ id: 'named', by: 'Lean' }]), ['named: モデルの合格は要件の実行にしない']);
	assert.deepEqual(oracleGaps([{ id: 'bare' }]), ['bare: 実行が無い']);
});

test('例外は完全一致で、関数が無い欠測は満たさない', () => {
	const source = 'export function clamp() { throw new Error(code); }\n';
	assert.deepEqual(
		oracleGaps([
			{
				id: 'order',
				module: 'scripts/lib/clamp.ts',
				source,
				throws: 'computed',
				observed: { missing: true },
				commits: []
			}
		]),
		['order: 実行が無い']
	);
	assert.ok(
		oracleGaps([
			{
				id: 'order',
				module: 'scripts/lib/clamp.ts',
				source: "export function clamp() { throw new Error('lo > hi'); }\n",
				throws: 'lo > hi',
				observed: { threw: 'lo > hi' },
				commits: []
			}
		]).includes('order: 期待値が実装の字句')
	);
	assert.ok(
		oracleGaps([
			{
				id: 'order',
				module: 'scripts/lib/clamp.ts',
				source,
				throws: '',
				observed: { threw: '' },
				commits: []
			}
		]).includes('order: 例外の期待値が空')
	);
	assert.deepEqual(
		oracleGaps([
			{
				id: 'order',
				module: 'scripts/lib/clamp.ts',
				source,
				throws: 'computed',
				observed: { threw: 'computed' },
				commits: []
			}
		]),
		[]
	);
});

test('要件と実装が同じ commit でも、実行が合えば通る', () => {
	const gaps = oracleGaps([
		{
			id: 'vote',
			path: 'requirements/vote.json',
			module: 'apps/web/vote.ts',
			source: 'export function vote(n) { return n > 0; }\n',
			returns: false,
			observed: { returns: false },
			args: [0],
			commits: [['requirements/vote.json', 'apps/web/vote.ts']]
		}
	]);
	assert.deepEqual(gaps, []);
});

test('実行が要件と違えば落ちる', () => {
	const gaps = oracleGaps([
		{
			id: 'names',
			module: 'src/state.ts',
			source: 'export function keep() { return []; }\n',
			returns: ['Vesper'],
			observed: { returns: [] },
			commits: []
		}
	]);
	assert.deepEqual(gaps, ['names: 実行が要件と不一致']);
});

test('公開URLは取得結果で判定する', () => {
	assert.deepEqual(
		oracleGaps([{ id: 'home', url: 'https://example.test', status: 200, bodyIncludes: '読める' }]),
		['home: 公開URLは未取得']
	);
	assert.deepEqual(
		oracleGaps([
			{
				id: 'home',
				url: 'https://example.test',
				status: 200,
				bodyIncludes: '読める',
				observed: { status: 404, body: 'DEPLOYMENT_NOT_FOUND' }
			}
		]),
		['home: 公開URLが要件と不一致']
	);
	assert.deepEqual(
		oracleGaps([
			{
				id: 'home',
				url: 'https://example.test',
				status: 200,
				bodyIncludes: '読める',
				observed: { status: 200, body: '週次の話が読める' }
			}
		]),
		[]
	);
});

test('私設アドレスは公開URLの取得先にしない', () => {
	assert.equal(isPublicAddress('127.0.0.1'), false);
	assert.equal(isPublicAddress('10.1.2.3'), false);
	assert.equal(isPublicAddress('192.168.0.1'), false);
	assert.equal(isPublicAddress('169.254.169.254'), false);
	assert.equal(isPublicAddress('224.0.0.1'), false);
	assert.equal(isPublicAddress('ff02::1'), false);
	assert.equal(isPublicAddress('::1'), false);
	assert.equal(isPublicAddress('::ffff:127.0.0.1'), false);
	assert.equal(isPublicAddress('1.1.1.1'), true);
	assert.equal(moduleInside('/repo', '../etc/passwd'), false);
	assert.equal(moduleInside('/repo', './scripts/lib/clamp.ts'), false);
	assert.equal(moduleInside('/repo', 'scripts/lib/clamp.ts'), true);
});

test('この木の要件は実装を実行して一致する', async () => {
	assert.deepEqual(await oracleReport(ROOT), []);
});
