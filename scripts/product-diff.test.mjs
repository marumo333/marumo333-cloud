import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checksForProductPaths, runCrateTests } from './lib/product-diff.mjs';
import { productTypecheckPlan } from './lib/run-pre-commit.mjs';

test('プロダクト差分は振る舞いと型に分かれる', () => {
	assert.deepEqual(checksForProductPaths(['scripts/feature-gate.mjs', 'docs/learnings.md']), {
		behavior: false,
		types: false,
		crates: false
	});
	assert.deepEqual(checksForProductPaths(['features/demo/requirements.md', 'src/main.ts']), {
		behavior: true,
		types: true,
		crates: false
	});
	assert.deepEqual(checksForProductPaths(['app/page.tsx']), { behavior: false, types: true, crates: false });
	assert.deepEqual(checksForProductPaths(['apps/web/page.tsx', 'crates/core/src/lib.rs']), {
		behavior: false,
		types: true,
		crates: true
	});
});

test('crates は Cargo.toml と cargo が無いと失敗する', () => {
	const dir = mkdtempSync(join(tmpdir(), 'crates-'));
	const absent = runCrateTests(dir, () => ({ missing: false, status: 0, detail: '' }));
	assert.equal(absent.ok, false);
	assert.match(absent.lines.join('\n'), /Cargo.toml が無い/);
	mkdirSync(join(dir, 'crates', 'core'), { recursive: true });
	writeFileSync(join(dir, 'crates', 'core', 'Cargo.toml'), '[package]\nname = "core"\n');
	const missing = runCrateTests(dir, () => ({ missing: true, status: 1, detail: '' }));
	assert.match(missing.lines.join('\n'), /cargo が無い/);
	const ok = runCrateTests(dir, () => ({ missing: false, status: 0, detail: '' }));
	assert.equal(ok.ok, true);
	mkdirSync(join(dir, 'crates', 'link'), { recursive: true });
	symlinkSync(join(dir, 'crates', 'core', 'Cargo.toml'), join(dir, 'crates', 'link', 'Cargo.toml'));
	const linked = runCrateTests(dir, (root, manifest) => {
		assert.equal(manifest.includes('link'), false);
		return { missing: false, status: 0, detail: '' };
	});
	assert.equal(linked.ok, true);
});

test('型検査は tsc --noEmit で、pnpm run check は返さない', () => {
	const present = new Set(['src', 'tsconfig.json', 'package.json']);
	const plan = productTypecheckPlan('/repo', (path) => present.has(path.replace('/repo/', '')));
	assert.equal(plan.ok, true);
	assert.equal(plan.config, 'tsconfig.json');
	const missing = productTypecheckPlan('/repo', (path) => path.endsWith('/src'));
	assert.equal(missing.ok, false);
	assert.match(missing.message, /tsc --noEmit/);
	assert.doesNotMatch(missing.message, /pnpm run check/);
	assert.equal(productTypecheckPlan('/repo', () => false), null);
});
