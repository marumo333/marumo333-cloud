/** 現状を1枚の図にし、最新の選択が今の差分と既存の依存を覆うかを残す。 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { listDiffPaths } from './packet-policy.mjs';
import { choiceFormOk, gateWorkLog, parseWorkLog } from './work-log.mjs';

const IMPLEMENTATION = ['scripts/', 'formal/', 'policy/', 'features/', 'src/', 'app/', 'apps/', 'crates/', 'contracts/'];

/**
 * @param {string} path
 */
export function isImplementationPath(path) {
	const rel = String(path ?? '').replaceAll('\\', '/');
	return IMPLEMENTATION.some((prefix) => rel.startsWith(prefix));
}

/**
 * 要件の json と、実装・要件のパス。選択の対象。
 * @param {string} path
 */
export function isChoicePath(path) {
	const rel = String(path ?? '').replaceAll('\\', '/');
	return isImplementationPath(rel) || rel.startsWith('requirements/');
}

/**
 * @param {string} root
 */
function hasRequirement(root) {
	const dir = join(root, 'requirements');
	if (!existsSync(dir)) return false;
	return readdirSync(dir).some((name) => name.endsWith('.json'));
}

/**
 * @param {string} root
 */
export function currentFigure(root) {
	const lines = ['flowchart TB', '  entry["AGENTS.md"]', '  gate["feature-gate"]', '  entry --> gate'];
	if (hasRequirement(root)) {
		lines.push('  oracle["要件オラクル"]', '  gate --> oracle');
	}
	if (existsSync(join(root, 'formal'))) {
		lines.push('  roles["例示、列挙、モデル検査、証明"]', '  gate --> roles');
	}
	lines.push('  merge["人間が作業の PR をマージする"]', '  gate --> merge');
	return `${lines.join('\n')}\n`;
}

/** 図のあとに置く、選択の欄。 */
export function choiceSheet() {
	return '選択は2つ以上。推奨は1つ。入力は node scripts/work-log.mjs choose の番号か自由記述。paths は今の差分と一致させる。既存は依存と一致させる。\n';
}

const SOURCE = /\.(?:mjs|js|cjs|ts|tsx|jsx)$/;
const IMPORT_RE = /(?:from\s+|import\s*\(\s*)['"](\.[^'"]+)['"]/g;
const DEP_ROOTS = ['scripts/', 'formal/', 'features/', 'src/', 'app/', 'apps/', 'crates/', 'contracts/'];

/**
 * @param {string[]} left
 * @param {string[]} right
 */
function sameSet(left, right) {
	if (left.length !== right.length) return false;
	const have = new Set(right);
	return left.every((item) => have.has(item));
}

/**
 * @param {string} root
 * @param {string} prefix
 * @param {string[]} out
 */
function walkSources(root, prefix, out) {
	const dir = join(root, prefix);
	if (!existsSync(dir)) return;
	for (const ent of readdirSync(dir, { withFileTypes: true })) {
		if (ent.isSymbolicLink()) continue;
		const rel = `${prefix}${ent.name}`;
		if (ent.isDirectory()) walkSources(root, `${rel}/`, out);
		else if (SOURCE.test(ent.name)) out.push(rel);
	}
}

/**
 * @param {string} fromFile
 * @param {string} spec
 * @param {Set<string>} known
 */
function resolveSpec(fromFile, spec, known) {
	const parts = fromFile.split('/').slice(0, -1);
	for (const part of spec.split('/')) {
		if (part === '..') parts.pop();
		else if (part !== '.' && part !== '') parts.push(part);
	}
	const base = parts.join('/');
	return [base, `${base}.mjs`, `${base}.js`, `${base}.cjs`, `${base}.ts`, `${base}.tsx`, `${base}.jsx`].find((item) =>
		known.has(item)
	);
}

/**
 * 変更が読む既存ファイルと、変更を読む既存ファイル。
 * @param {string} root
 * @param {string[]} changed
 */
export function existingDeps(root, changed) {
	/** @type {string[]} */
	const files = [];
	for (const prefix of DEP_ROOTS) walkSources(root, prefix, files);
	const known = new Set(files);
	/** @type {Map<string, string[]>} */
	const importsOf = new Map();
	for (const file of files) {
		let text = '';
		try {
			text = readFileSync(join(root, file), 'utf8');
		} catch {
			text = '';
		}
		/** @type {string[]} */
		const resolved = [];
		for (const match of text.matchAll(IMPORT_RE)) {
			const hit = resolveSpec(file, match[1], known);
			if (hit) resolved.push(hit);
		}
		importsOf.set(file, resolved);
	}
	const deps = new Set();
	for (const file of changed) {
		for (const dep of importsOf.get(file) || []) deps.add(dep);
		for (const [other, used] of importsOf) {
			if (used.includes(file)) deps.add(other);
		}
	}
	return [...deps].sort();
}

/**
 * @param {string[]} diff
 * @param {string} workLogText
 */
/**
 * @param {string[]} diff
 * @param {string} workLogText
 * @param {string[]} [existing]
 */
export function choiceGap(diff, workLogText, existing = []) {
	const need = diff.filter(isChoicePath);
	if (!need.length) return [];
	let latest = null;
	for (const row of parseWorkLog(workLogText)) {
		if (choiceFormOk(row)) latest = row;
	}
	if (!latest || !Array.isArray(latest.paths)) return need;
	const listed = latest.paths.filter((path) => typeof path === 'string' && isChoicePath(path));
	if (!sameSet(need, listed)) return need;
	const named = Array.isArray(latest['既存']) ? latest['既存'].filter((path) => typeof path === 'string') : [];
	if (!sameSet(named, existing)) return ['既存の実装が選択と違う'];
	return [];
}

/**
 * @param {Record<string, unknown>} left
 * @param {Record<string, unknown>} right
 */
function sameRow(left, right) {
	return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * この変更で足した作業ログ。前の木が接頭辞でなければ、今のログ全体を見る。
 * @param {string} beforeText
 * @param {string} afterText
 */
function addedWorkRows(beforeText, afterText) {
	const before = parseWorkLog(beforeText);
	const after = parseWorkLog(afterText);
	if (after.length >= before.length && before.every((row, index) => sameRow(row, after[index]))) {
		return { after, added: after.slice(before.length) };
	}
	return { after, added: after };
}

/**
 * 要件を決めた記録と、実装を確認する自己レビューは、番号つきの選択が無いと残る。
 * @param {string} beforeText
 * @param {string} afterText
 */
export function choiceMomentGaps(beforeText, afterText) {
	const { added } = addedWorkRows(beforeText, afterText);
	/** @type {string[]} */
	const gaps = [];
	if (added.some((row) => row.kind === 'decided' && row.what === '要件') && !added.some((row) => choiceFormOk(row))) {
		gaps.push('要件設定の選択が無い');
	}
	if (added.some((row) => row.kind === 'self-review')) {
		const lastDone = added.findLastIndex((row) => row.kind === 'done');
		if (!added.slice(lastDone + 1).some((row) => choiceFormOk(row))) gaps.push('実装確認の選択が無い');
	}
	return gaps;
}

/**
 * @param {string} root
 * @param {string} rev
 */
function workLogAtRev(root, rev) {
	try {
		return execFileSync('git', ['show', `${rev}:cycle/work-log.jsonl`], {
			cwd: root,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore']
		});
	} catch {
		return '';
	}
}

/**
 * @param {string} root
 */
function mergeBaseRev(root) {
	for (const name of ['origin/main', 'main']) {
		try {
			const rev = execFileSync('git', ['merge-base', name, 'HEAD'], {
				cwd: root,
				encoding: 'utf8',
				stdio: ['ignore', 'pipe', 'ignore']
			}).trim();
			if (rev) return rev;
		} catch {
			// 次の名前を見る
		}
	}
	return '';
}

/**
 * 実装差分があるとき、reflect は learnings に残す。
 * @param {string[]} diff
 */
export function skillWorkflowGaps(diff) {
	if (diff.some(isImplementationPath) && !diff.includes('docs/learnings.md')) {
		return ['reflect: docs/learnings.md に短く書く'];
	}
	return [];
}

/**
 * @param {string} root
 */
export function choiceGapAt(root) {
	const diff = listDiffPaths(root);
	return choiceGap(diff, gateWorkLog(root), existingDeps(root, diff.filter(isChoicePath)));
}

/**
 * @param {string} root
 */
export function choiceMomentGapsAt(root) {
	const base = mergeBaseRev(root);
	return choiceMomentGaps(base ? workLogAtRev(root, base) : '', gateWorkLog(root));
}
