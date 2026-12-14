/** 要件の観測結果で実装を実行する。モデル検査と証明の合格は一致に数えない。 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXPORT_NAME = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * @param {string} address
 */
export function isPublicAddress(address) {
	const ip = String(address || '').toLowerCase();
	if (!isIP(ip)) return false;
	if (ip.includes(':')) {
		if (ip === '::1' || ip === '::') return false;
		if (ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('ff')) return false;
		if (ip.startsWith('::ffff:')) return isPublicAddress(ip.slice('::ffff:'.length));
		return true;
	}
	const parts = ip.split('.').map((part) => Number(part));
	const a = parts[0];
	const b = parts[1];
	if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
	if (a === 169 && b === 254) return false;
	if (a === 172 && b >= 16 && b <= 31) return false;
	if (a === 192 && b === 168) return false;
	if (a === 100 && b >= 64 && b <= 127) return false;
	return true;
}

/**
 * @param {string} source
 * @param {unknown} value
 */
export function copiedReturn(source, value) {
	const text = String(source ?? '');
	if (typeof value === 'string') {
		return text.includes(`'${value}'`) || text.includes(`"${value}"`) || text.includes('`' + value + '`');
	}
	if (typeof value === 'number' && Number.isFinite(value)) {
		return new RegExp(`\\breturn\\s+${String(value).replace('.', '\\.')}\\b`).test(text);
	}
	return false;
}

/**
 * @param {string} rel
 */
export function canonicalModule(rel) {
	const path = String(rel || '');
	if (!path || path.startsWith('/') || path.endsWith('/')) return '';
	const parts = path.split('/');
	if (parts.some((part) => part === '' || part === '.' || part === '..')) return '';
	return parts.join('/');
}

/**
 * @param {string} root
 * @param {string} rel
 */
export function moduleInside(root, rel) {
	const path = canonicalModule(rel);
	if (!path) return false;
	const abs = resolve(root, path);
	const base = resolve(root);
	const prefix = base.endsWith(sep) ? base : base + sep;
	return abs.startsWith(prefix);
}

/**
 * @param {Array<Record<string, unknown>>} items
 */
export function oracleGaps(items) {
	/** @type {string[]} */
	const gaps = [];
	for (const item of items) {
		const id = typeof item.id === 'string' && item.id ? item.id : '';
		if (!id) {
			gaps.push('要件の id が無い');
			continue;
		}
		if (!item.module && !item.url) {
			gaps.push(
				item.by ? `${id}: モデルの合格は要件の実行にしない` : `${id}: 実行が無い`
			);
			continue;
		}
		if (item.module && item.url) {
			gaps.push(`${id}: 要件は実装か公開URLのどちらか`);
			continue;
		}
		const source = String(item.source ?? '');
		if (item.module && copiedReturn(source, item.returns)) {
			gaps.push(`${id}: 期待値が実装の字句`);
		}
		if (item.module && Object.hasOwn(item, 'throws') && copiedReturn(source, item.throws)) {
			gaps.push(`${id}: 期待値が実装の字句`);
		}
		const commits = Array.isArray(item.commits) ? item.commits : [];
		if (
			item.module &&
			item.path &&
			commits.some(
				(paths) =>
					Array.isArray(paths) && paths.includes(String(item.path)) && paths.includes(String(item.module))
			)
		) {
			gaps.push(`${id}: 要件と実装が同じ commit`);
		}
		if (item.url) {
			const observed = item.observed && typeof item.observed === 'object' ? item.observed : null;
			if (!observed) gaps.push(`${id}: 公開URLは未取得`);
			else if (observed.status !== item.status) gaps.push(`${id}: 公開URLが要件と不一致`);
			else if (
				typeof item.bodyIncludes === 'string' &&
				item.bodyIncludes &&
				!String(observed.body ?? '').includes(item.bodyIncludes)
			) {
				gaps.push(`${id}: 公開URLが要件と不一致`);
			}
		}
		if (!item.module) continue;
		const observed = item.observed && typeof item.observed === 'object' ? item.observed : null;
		if (!observed) {
			gaps.push(`${id}: 実行が無い`);
			continue;
		}
		if (Object.hasOwn(item, 'throws')) {
			if (typeof item.throws !== 'string' || item.throws === '') gaps.push(`${id}: 例外の期待値が空`);
			else if (observed.missing) gaps.push(`${id}: 実行が無い`);
			else if (observed.threw !== item.throws) gaps.push(`${id}: 実行が要件と不一致`);
		} else if (JSON.stringify(observed.returns) !== JSON.stringify(item.returns)) {
			gaps.push(`${id}: 実行が要件と不一致`);
		}
	}
	return gaps;
}

/**
 * @param {string} root
 * @param {string[]} args
 */
function gitText(root, args) {
	return execFileSync('git', ['-c', 'core.quotePath=false', '-C', root, ...args], {
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe']
	});
}

/**
 * @param {string} root
 */
export function commitPathLists(root) {
	/** @type {string[][]} */
	const lists = [];
	const pending = new Set();
	for (const args of [
		['diff', '--cached', '--name-only'],
		['diff', '--name-only']
	]) {
		for (const line of gitText(root, args).split('\n')) {
			const name = line.trim();
			if (name) pending.add(name);
		}
	}
	if (pending.size) lists.push([...pending]);
	let base = '';
	for (const name of ['origin/main', 'main']) {
		try {
			base = gitText(root, ['merge-base', name, 'HEAD']).trim();
			if (base) break;
		} catch {
			base = '';
		}
	}
	if (!base) throw new Error('要件の commit を読めない');
	const log = gitText(root, ['log', '--name-only', '--pretty=format:%x1e', `${base}..HEAD`]);
	for (const chunk of log.split('\x1e')) {
		const paths = chunk
			.split('\n')
			.map((line) => line.trim())
			.filter(Boolean);
		if (paths.length) lists.push(paths);
	}
	return lists;
}

/**
 * @param {string} root
 * @param {Record<string, unknown>} item
 */
function executeModule(root, item) {
	const runner = fileURLToPath(new URL('../run-one-requirement.mjs', import.meta.url));
	const ran = execFileSync(
		process.execPath,
		['--experimental-strip-types', runner, JSON.stringify({ root, module: item.module, exportName: item.exportName, args: item.args })],
		{ encoding: 'utf8', cwd: root, stdio: ['ignore', 'pipe', 'pipe'] }
	);
	const parsed = JSON.parse(ran);
	if (!parsed || typeof parsed !== 'object') throw new Error(`${item.id}: 実行結果が読めない`);
	return parsed;
}

/**
 * @param {string} root
 * @param {{ fetchImpl?: typeof fetch, lookupImpl?: (host: string) => Promise<string> }} [deps]
 */
export async function oracleReport(root, deps = {}) {
	const dir = join(root, 'requirements');
	let names = [];
	try {
		names = readdirSync(dir)
			.filter((name) => name.endsWith('.json'))
			.sort();
	} catch (error) {
		if (error && error.code === 'ENOENT') return [];
		throw error;
	}
	if (names.length === 0) return [];
	const commits = commitPathLists(root);
	/** @type {Array<Record<string, unknown>>} */
	const items = [];
	for (const name of names) {
		const path = `requirements/${name}`;
		let item;
		try {
			item = JSON.parse(readFileSync(join(dir, name), 'utf8'));
		} catch {
			return [`${path}: 要件が JSON ではない`];
		}
		if (!item || typeof item !== 'object' || Array.isArray(item)) return [`${path}: 要件がオブジェクトではない`];
		item.path = path;
		item.commits = commits;
		if (item.module) {
			const canonical = canonicalModule(String(item.module));
			if (!canonical || !moduleInside(root, canonical) || !EXPORT_NAME.test(String(item.exportName ?? ''))) {
				return [`${item.id || path}: 実装の場所が範囲外`];
			}
			item.module = canonical;
			item.source = readFileSync(join(root, canonical), 'utf8');
			item.observed = executeModule(root, item);
		} else if (item.url) {
			item.observed = await observeUrl(String(item.url), deps);
		}
		items.push(item);
	}
	return oracleGaps(items);
}

/**
 * @param {string} url
 * @param {{ fetchImpl?: typeof fetch, lookupImpl?: (host: string) => Promise<string> }} deps
 */
async function observeUrl(url, deps) {
	let parsed;
	try {
		parsed = new URL(url);
	} catch {
		return null;
	}
	if (parsed.protocol !== 'https:') return { status: 0, body: '' };
	const lookup = deps.lookupImpl;
	if (!lookup) return null;
	const address = await lookup(parsed.hostname);
	if (!isPublicAddress(address)) return { status: 0, body: '' };
	const fetchImpl = deps.fetchImpl;
	if (!fetchImpl) return null;
	const response = await fetchImpl(url, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
	const body = await response.text();
	return { status: response.status, body };
}
