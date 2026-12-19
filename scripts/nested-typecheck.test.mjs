import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nestedTypecheckGaps } from './lib/nested-typecheck.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function put(dir, rel, body) {
	const path = join(dir, rel);
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, body);
}

test('入れ子の tsconfig が無ければ欠けは無い', () => {
	const dir = mkdtempSync(join(tmpdir(), 'nested-none-'));
	put(dir, 'src/tsconfig.json', '{}\n');
	assert.deepEqual(nestedTypecheckGaps(dir), []);
});

test('apps/web の tsconfig があり、その木を型検査する CI が無いと失敗する', () => {
	const dir = mkdtempSync(join(tmpdir(), 'nested-gap-'));
	put(dir, 'src/tsconfig.json', '{}\n');
	put(dir, 'apps/web/tsconfig.json', '{}\n');
	assert.deepEqual(nestedTypecheckGaps(dir), ['apps/web/tsconfig.json を型検査する CI が無い']);
});

test('apps/web を作業ディレクトリにして typecheck する workflow があれば通る', () => {
	const dir = mkdtempSync(join(tmpdir(), 'nested-ok-'));
	put(dir, 'apps/web/tsconfig.json', '{}\n');
	put(
		dir,
		'.github/workflows/web-check.yml',
		'jobs:\n  web:\n    steps:\n      - working-directory: apps/web\n        run: pnpm typecheck\n'
	);
	assert.deepEqual(nestedTypecheckGaps(dir), []);
});

test('workflow が apps/web を書いても tsc も typecheck も無ければ失敗する', () => {
	const dir = mkdtempSync(join(tmpdir(), 'nested-no-tsc-'));
	put(dir, 'apps/web/tsconfig.json', '{}\n');
	put(dir, '.github/workflows/web-check.yml', 'jobs:\n  web:\n    steps:\n      - run: echo apps/web\n');
	assert.deepEqual(nestedTypecheckGaps(dir), ['apps/web/tsconfig.json を型検査する CI が無い']);
});

test('依存パッケージの tsconfig は入れ子に数えない', () => {
	const dir = mkdtempSync(join(tmpdir(), 'nested-deps-'));
	put(dir, 'apps/web/tsconfig.json', '{}\n');
	put(dir, 'apps/web/node_modules/pkg/tsconfig.json', '{}\n');
	put(
		dir,
		'.github/workflows/web-check.yml',
		'jobs:\n  web:\n    steps:\n      - working-directory: apps/web\n        run: pnpm typecheck\n'
	);
	assert.deepEqual(nestedTypecheckGaps(dir), []);
});

test('このリポジトリに入れ子の型検査欠けは無い', () => {
	assert.deepEqual(nestedTypecheckGaps(ROOT), []);
});

test('このリポジトリの feature-gate は入れ子の型検査 CI を見る', async () => {
	const { readFileSync } = await import('node:fs');
	const gate = readFileSync(join(ROOT, 'scripts/feature-gate.mjs'), 'utf8');
	assert.match(gate, /nestedTypecheckGaps/);
	assert.match(gate, /を型検査する CI が無い/);
});
