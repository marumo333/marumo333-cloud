import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertRoles, runFormalCheck } from './formal-check.mjs';

test('モデル検査と証明のファイルは実装を実行しない', () => {
	const root = mkdtempSync(join(tmpdir(), 'formal-roles-'));
	const formal = join(root, 'formal');
	mkdirSync(formal);
	writeFileSync(join(formal, 'examples.test.mjs'), "import {} from './store.mjs'\n");
	writeFileSync(join(formal, 'schedules.mjs'), "import {} from './store.mjs'\nimport {} from './stale.mjs'\n");
	writeFileSync(join(formal, 'Bad.tla'), 'store.mjs\n');
	assert.throws(() => assertRoles(root), /Bad\.tla は実装を実行しない/);
});

test('例示と列挙とモデル検査と証明を分けて実行する', () => {
	const report = runFormalCheck();
	assert.equal(report.schedules, 6);
	assert.equal(report.freshBroken, 0);
	assert.equal(report.staleBroken, 4);
});
