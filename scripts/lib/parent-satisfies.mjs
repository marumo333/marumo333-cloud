/** 親の実装が、新しい契約行の入出力をすでに返すかを見る。 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

/**
 * @param {string} root
 * @param {string} rev
 * @param {string} moduleRel
 * @param {string} exportName
 * @param {{ args: unknown[], returns?: unknown, throws?: string }} behavior
 * @returns {Promise<'satisfies' | 'misses' | 'absent' | 'unreadable'>}
 */
export async function parentSatisfies(root, rev, moduleRel, exportName, behavior) {
	let source = '';
	try {
		source = execFileSync('git', ['show', `${rev}:${moduleRel}`], {
			cwd: root,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore']
		});
	} catch {
		return 'absent';
	}
	if (!source) return 'absent';
	const dir = mkdtempSync(join(tmpdir(), 'parent-behavior-'));
	try {
		const dest = join(dir, moduleRel);
		mkdirSync(dirname(dest), { recursive: true });
		writeFileSync(dest, source);
		let mod;
		try {
			mod = await import(pathToFileURL(dest).href);
		} catch {
			return 'unreadable';
		}
		const fn = mod[exportName];
		if (typeof fn !== 'function') return 'unreadable';
		try {
			const got = fn(...behavior.args);
			if (Object.hasOwn(behavior, 'throws')) return 'misses';
			try {
				assert.deepEqual(got, behavior.returns);
				return 'satisfies';
			} catch {
				return 'misses';
			}
		} catch (error) {
			if (Object.hasOwn(behavior, 'throws') && String(error?.message || error).includes(String(behavior.throws))) {
				return 'satisfies';
			}
			return 'misses';
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const payload = JSON.parse(process.argv[2] || '{}');
	const word = await parentSatisfies(payload.root, payload.rev, payload.moduleRel, payload.exportName, payload.behavior);
	process.stdout.write(word);
}
