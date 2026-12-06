/** 差分パスを、振る舞い検査と型検査と crates に分ける。 */
import { spawnSync } from 'node:child_process';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function checksForProductPaths(paths) {
	const list = Array.isArray(paths) ? paths.map(String) : [];
	return {
		behavior: list.some((p) => p.startsWith('features/')),
		types: list.some((p) => p.startsWith('src/') || p.startsWith('app/') || p.startsWith('apps/')),
		crates: list.some((p) => p.startsWith('crates/'))
	};
}

/**
 * 途中の symlink も、最後の symlink もファイルにしない。
 * @param {string} root
 * @param {string} rel
 */
function realFile(root, rel) {
	let cur = root;
	let st;
	for (const part of rel.split('/')) {
		cur = join(cur, part);
		try {
			st = lstatSync(cur);
		} catch {
			return false;
		}
		if (st.isSymbolicLink()) return false;
	}
	return Boolean(st && st.isFile());
}

/**
 * @param {string} root
 */
export function crateManifests(root) {
	/** @type {string[]} */
	const found = [];
	if (realFile(root, 'Cargo.toml')) found.push('Cargo.toml');
	const cratesRel = 'crates';
	let cratesStat;
	try {
		cratesStat = lstatSync(join(root, cratesRel));
	} catch {
		cratesStat = null;
	}
	if (cratesStat && cratesStat.isDirectory() && !cratesStat.isSymbolicLink()) {
		for (const name of readdirSync(join(root, cratesRel))) {
			const rel = `crates/${name}/Cargo.toml`;
			if (realFile(root, rel)) found.push(rel);
		}
	}
	return found.sort();
}

/**
 * @param {string} root
 * @param {string} manifest
 */
function spawnCargo(root, manifest) {
	const res = spawnSync('cargo', ['test', '--offline', '--quiet', '--manifest-path', manifest], {
		cwd: root,
		encoding: 'utf8',
		timeout: 180000
	});
	if (res.error && res.error.code === 'ENOENT') return { missing: true, status: 1, detail: '' };
	const detail = `${res.stdout || ''}\n${res.stderr || ''}`
		.trim()
		.split('\n')
		.slice(-12)
		.join('\n');
	return { missing: false, status: res.status ?? 1, detail };
}

/**
 * @param {string} root
 * @param {(root: string, manifest: string) => { missing?: boolean, status: number, detail?: string }} [spawn]
 */
export function runCrateTests(root, spawn = spawnCargo) {
	const manifests = crateManifests(root);
	if (!manifests.length) return { ok: false, lines: ['[feature-gate] crates/ の差分があるが Cargo.toml が無い'] };
	for (const manifest of manifests) {
		const res = spawn(root, manifest);
		if (res.missing) return { ok: false, lines: ['[feature-gate] crates/ の差分があるが cargo が無い'] };
		if (res.status !== 0) {
			return { ok: false, lines: [`[feature-gate] ${manifest} のテストが失敗`, res.detail || ''] };
		}
	}
	return { ok: true, lines: ['[feature-gate] crates のテストが成功'] };
}
