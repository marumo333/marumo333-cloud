#!/usr/bin/env node
/** 例示、列挙、モデル検査、証明を分けて実行する。合格は互いに兼ねない。 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureLean } from './ensure-lean.mjs';
import { ensureTlc } from './ensure-tlc.mjs';

const ROOT = process.env.HARNESS_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
	console.error(`[formal-check] ${message}`);
	process.exit(1);
}

export function assertRoles(root) {
	const formal = join(root, 'formal');
	const examples = readFileSync(join(formal, 'examples.test.mjs'), 'utf8');
	if (!examples.includes("from './store.mjs'")) throw new Error('例示は実装を実行する');
	if (examples.includes('commitStale') || examples.includes('stale.mjs')) {
		throw new Error('例示は古い残高の送金を実行しない');
	}
	const schedules = readFileSync(join(formal, 'schedules.mjs'), 'utf8');
	if (!schedules.includes("from './store.mjs'") || !schedules.includes("from './stale.mjs'")) {
		throw new Error('列挙は実装と、古い残高の送金を実行する');
	}
	for (const name of readdirSync(formal)) {
		if (!name.endsWith('.tla') && !name.endsWith('.lean')) continue;
		const text = readFileSync(join(formal, name), 'utf8');
		if (text.includes('store.mjs') || text.includes('stale.mjs') || text.includes('IO.Process')) {
			throw new Error(`${name} は実装を実行しない`);
		}
	}
}

function outputOf(ran) {
	return `${ran.stdout || ''}\n${ran.stderr || ''}`;
}

function runTlc(jar, formal, name, violation) {
	const meta = mkdtempSync(join(tmpdir(), 'tlc-'));
	const ran = spawnSync(
		'java',
		['-XX:+UseParallelGC', '-jar', jar, '-workers', '1', '-cleanup', '-nowarning', '-metadir', meta, name],
		{ cwd: formal, encoding: 'utf8' }
	);
	rmSync(meta, { recursive: true, force: true });
	const text = outputOf(ran);
	if (violation) {
		if (ran.status === 0 || !text.includes(violation)) {
			throw new Error(`${name} は ${violation} を出さなかった\n${text}`);
		}
		return;
	}
	if (ran.status !== 0 || !text.includes('No error has been found')) {
		throw new Error(`${name} が失敗した\n${text}`);
	}
}

export function runFormalCheck(root = ROOT) {
	assertRoles(root);
	const formal = join(root, 'formal');
	const examples = spawnSync(process.execPath, ['--test', join(formal, 'examples.test.mjs')], {
		cwd: root,
		encoding: 'utf8'
	});
	if (examples.status !== 0) throw new Error(`例示が失敗\n${outputOf(examples)}`);
	const listed = spawnSync(process.execPath, [join(formal, 'schedules.mjs')], { cwd: root, encoding: 'utf8' });
	if (listed.status !== 0) throw new Error(`列挙が失敗\n${outputOf(listed)}`);
	const report = JSON.parse(listed.stdout);
	if (report.freshBroken !== 0 || report.staleBroken !== 4 || report.schedules !== 6) {
		throw new Error(`列挙の件数が違う ${listed.stdout}`);
	}
	const lean = ensureLean();
	const env = { ...process.env };
	delete env.LEAN_BIN;
	delete env.LEAN_PATH;
	const proved = spawnSync(lean, [join(formal, 'Crud.lean')], { encoding: 'utf8', env });
	if (proved.status !== 0) throw new Error(`証明が失敗\n${outputOf(proved)}`);
	const denied = spawnSync(lean, [join(formal, 'CrudFalse.lean')], { encoding: 'utf8', env });
	const deniedText = outputOf(denied);
	if (denied.status === 0 || !deniedText.includes('rfl') || !deniedText.includes('updateBuggy')) {
		throw new Error(`偽の証明を拒否しなかった\n${deniedText}`);
	}
	const jar = ensureTlc();
	runTlc(jar, formal, 'CrudCorrect', '');
	runTlc(jar, formal, 'CrudUpsert', 'Invariant PresentSubsetBorn is violated');
	runTlc(jar, formal, 'TransferAtomic', '');
	runTlc(jar, formal, 'TransferRace', 'Invariant SumOk is violated');
	return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
	try {
		const report = runFormalCheck();
		console.log(`[formal-check] 成功 ${JSON.stringify(report)}`);
	} catch (error) {
		fail(error.message || error);
	}
}
