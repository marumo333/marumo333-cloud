/** 要件か設計を足した commit は、契約の新しい振る舞い行を同じ木に持つ。 */
import { execFileSync } from 'node:child_process';
import { parseWorkLog, WORK_LOG } from './work-log.mjs';

/**
 * コメントと文字列の中は、振る舞い行に数えない。
 * @param {string} source
 */
function stripCommentsAndStrings(source) {
	let out = '';
	for (let i = 0; i < source.length; i += 1) {
		const c = source[i];
		const n = source[i + 1];
		if (c === '/' && n === '/') {
			while (i < source.length && source[i] !== '\n') i += 1;
			continue;
		}
		if (c === '/' && n === '*') {
			i += 2;
			while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
			i += 1;
			continue;
		}
		if (c === "'" || c === '"' || c === '`') {
			const quote = c;
			out += quote;
			i += 1;
			while (i < source.length) {
				if (source[i] === '\\') {
					i += 2;
					continue;
				}
				if (source[i] === quote) {
					out += quote;
					break;
				}
				i += 1;
			}
			continue;
		}
		out += c;
	}
	return out;
}

/**
 * 値の配列だけを読む。型の `[number, number, number]` は `=` より前にある。
 * @param {string} source
 */
export function behaviorRows(source) {
	const text = stripCommentsAndStrings(String(source ?? ''));
	const key = text.indexOf('export const behaviors');
	if (key < 0) return [];
	const eq = text.indexOf('=', key);
	if (eq < 0) return [];
	const open = text.indexOf('[', eq);
	if (open < 0) return [];
	let depth = 0;
	let close = -1;
	for (let i = open; i < text.length; i += 1) {
		if (text[i] === '[') depth += 1;
		else if (text[i] === ']') {
			depth -= 1;
			if (depth === 0) {
				close = i;
				break;
			}
		}
	}
	if (close < 0) return [];
	const body = text.slice(open + 1, close);
	/** @type {string[]} */
	const rows = [];
	let objectDepth = 0;
	let start = -1;
	for (let i = 0; i < body.length; i += 1) {
		if (body[i] === '{') {
			if (objectDepth === 0) start = i;
			objectDepth += 1;
		} else if (body[i] === '}') {
			objectDepth -= 1;
			if (objectDepth === 0 && start >= 0) {
				rows.push(body.slice(start, i + 1).replace(/\s+/g, ' ').trim());
				start = -1;
			}
		}
	}
	return rows;
}

/**
 * @param {string} row
 */
export function behaviorRowOk(row) {
	return /\bargs\s*:/.test(row) && (/\breturns\s*:/.test(row) || /\bthrows\s*:/.test(row));
}

/**
 * 親に同じ本文がある行は、複製しても新しい入出力にしない。
 * @param {string[]} before
 * @param {string[]} after
 */
function addedNew(before, after) {
	const have = new Set(before);
	const seen = new Set();
	/** @type {string[]} */
	const added = [];
	for (const row of after) {
		if (have.has(row) || seen.has(row)) continue;
		seen.add(row);
		added.push(row);
	}
	return added;
}

function addedRows(before, after) {
	const have = new Map();
	for (const row of before) have.set(row, (have.get(row) || 0) + 1);
	/** @type {string[]} */
	const added = [];
	for (const row of after) {
		const left = have.get(row) || 0;
		if (left > 0) have.set(row, left - 1);
		else added.push(row);
	}
	return added;
}

/**
 * @param {string} text
 */
function decidedKeys(text) {
	return parseWorkLog(text)
		.filter((row) => row.kind === 'decided')
		.map((row) => JSON.stringify({ what: row.what, left: row.left }));
}

/**
 * @param {{ beforeLog: string, afterLog: string, beforeContracts: string[], afterContracts: string[] }} input
 */
export function designBehaviorGaps(input) {
	const decided = addedRows(decidedKeys(input.beforeLog), decidedKeys(input.afterLog));
	if (decided.length === 0) return [];
	const behaviors = addedNew(
		input.beforeContracts.flatMap(behaviorRows),
		input.afterContracts.flatMap(behaviorRows)
	);
	if (behaviors.length === 0) return ['設計の入出力が契約に無い'];
	if (behaviors.some((row) => !behaviorRowOk(row))) return ['契約の振る舞い行に args と returns か throws が無い'];
	return [];
}

/**
 * @param {string} root
 * @param {string[]} args
 */
function gitText(root, args) {
	try {
		return execFileSync('git', args, {
			cwd: root,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore']
		});
	} catch (error) {
		const stdout = error && typeof error.stdout === 'string' ? error.stdout : '';
		return stdout || null;
	}
}

/**
 * @param {string} root
 * @param {string} rev
 */
function hasRev(root, rev) {
	try {
		execFileSync('git', ['rev-parse', '--verify', '--quiet', rev], {
			cwd: root,
			stdio: 'ignore'
		});
		return true;
	} catch {
		return false;
	}
}

/**
 * @param {string} root
 * @param {string} rev
 * @param {string} path
 */
function showPath(root, rev, path) {
	const out = gitText(root, ['show', `${rev}:${path}`]);
	return out == null ? '' : out;
}

/**
 * @param {string} root
 * @param {string} rev
 */
function contractTexts(root, rev) {
	const listed = gitText(root, ['ls-tree', '-r', '--name-only', rev]);
	if (listed == null) return [];
	return listed
		.split('\n')
		.map((line) => line.trim())
		.filter((path) => path.startsWith('contracts/') && path.endsWith('.contract.ts'))
		.sort()
		.map((path) => showPath(root, rev, path));
}

/**
 * ステージがあればその木、無ければ HEAD を、親と比べる。
 * @param {string} root
 */
export function designBehaviorGapAt(root) {
	const cached = (gitText(root, ['diff', '--cached', '--name-only']) || '')
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);
	const rev = cached.length ? (gitText(root, ['write-tree']) || '').trim() : 'HEAD';
	if (!rev) return [];
	const parent = cached.length ? 'HEAD' : 'HEAD^';
	const parentRev = hasRev(root, parent) ? parent : '';
	return designBehaviorGaps({
		beforeLog: parentRev ? showPath(root, parentRev, WORK_LOG) : '',
		afterLog: showPath(root, rev, WORK_LOG),
		beforeContracts: parentRev ? contractTexts(root, parentRev) : [],
		afterContracts: contractTexts(root, rev)
	});
}
