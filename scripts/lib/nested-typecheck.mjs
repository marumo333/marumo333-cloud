/** 既定の型検査が見ない入れ子の tsconfig は、その木を型検査する CI が要る。 */
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DEFAULT_CONFIGS = new Set(['tsconfig.json', 'src/tsconfig.json', 'app/tsconfig.json', 'apps/tsconfig.json']);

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
 * @param {string} rel
 */
function realDir(root, rel) {
	try {
		const st = lstatSync(join(root, rel));
		return st.isDirectory() && !st.isSymbolicLink();
	} catch {
		return false;
	}
}

/**
 * @param {string} root
 * @param {string} rel
 * @param {string[]} out
 */
function walkTsconfigs(root, rel, out) {
	if (!realDir(root, rel)) return;
	for (const ent of readdirSync(join(root, rel), { withFileTypes: true })) {
		if (ent.isSymbolicLink() || ent.name === 'node_modules') continue;
		const child = `${rel}/${ent.name}`;
		if (ent.isDirectory()) walkTsconfigs(root, child, out);
		else if (ent.name === 'tsconfig.json' && realFile(root, child)) out.push(child);
	}
}

/**
 * 既定の4パス以外で、app/ と apps/ の下にある tsconfig。
 * @param {string} root
 */
export function nestedTsconfigs(root) {
	/** @type {string[]} */
	const found = [];
	for (const prefix of ['app', 'apps']) walkTsconfigs(root, prefix, found);
	return found.filter((path) => !DEFAULT_CONFIGS.has(path)).sort();
}

/**
 * @param {string} root
 */
function workflowTexts(root) {
	const dir = '.github/workflows';
	if (!realDir(root, dir)) return [];
	/** @type {string[]} */
	const texts = [];
	for (const name of readdirSync(join(root, dir))) {
		if (!name.endsWith('.yml') && !name.endsWith('.yaml')) continue;
		const rel = `${dir}/${name}`;
		if (!realFile(root, rel)) continue;
		texts.push(readFileSync(join(root, rel), 'utf8'));
	}
	return texts;
}

/**
 * @param {string} text
 * @param {string} dir
 */
function mentionsDir(text, dir) {
	let from = 0;
	while (from <= text.length) {
		const at = text.indexOf(dir, from);
		if (at < 0) return false;
		const before = at === 0 ? '' : text[at - 1];
		const after = text[at + dir.length] ?? '';
		const beforeOk = at === 0 || !/[A-Za-z0-9_-]/.test(before);
		const afterOk = after === '' || !/[A-Za-z0-9_-]/.test(after);
		if (beforeOk && afterOk) return true;
		from = at + 1;
	}
	return false;
}

/**
 * @param {string} text
 */
function typechecks(text) {
	return /\btypecheck\b/.test(text) || /\btsc\b/.test(text);
}

/**
 * @param {string} root
 * @returns {string[]}
 */
export function nestedTypecheckGaps(root) {
	const workflows = workflowTexts(root);
	/** @type {string[]} */
	const gaps = [];
	for (const config of nestedTsconfigs(root)) {
		const dir = config.slice(0, config.lastIndexOf('/'));
		const covered = workflows.some((text) => mentionsDir(text, dir) && typechecks(text));
		if (!covered) gaps.push(`${config} を型検査する CI が無い`);
	}
	return gaps;
}
