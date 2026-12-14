/** 要件か設計を足した commit は、契約の新しい振る舞い行を同じ木に持つ。親の実装がすでに満たす行は新しい入出力にしない。 */
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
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
		.filter((row) => row.kind === 'decided' && (row.what === '要件' || row.what === '設計'))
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
	const hits = new Set(input.satisfiedByParent || []);
	if (behaviors.some((row) => hits.has(row))) return ['親の実装がすでにこの入出力を満たす'];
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
function contractFiles(root, rev) {
	const listed = gitText(root, ['ls-tree', '-r', '--name-only', rev]);
	if (listed == null) return [];
	return listed
		.split('\n')
		.map((line) => line.trim())
		.filter((path) => path.startsWith('contracts/') && path.endsWith('.contract.ts'))
		.sort()
		.map((path) => ({ path, text: showPath(root, rev, path) }));
}

/**
 * @param {string} source
 */
function contractTarget(source) {
	const module = source.match(/module:\s*['"]([^'"]+)['"]/);
	const exportName = source.match(/exportName:\s*['"]([^'"]+)['"]/);
	if (!module || !exportName) return null;
	return { module: module[1], exportName: exportName[1] };
}

/**
 * @param {string} contractPath
 * @param {string} spec
 */
function moduleRel(contractPath, spec) {
	const stack = contractPath.split('/').slice(0, -1);
	for (const part of spec.split('/')) {
		if (part === '..') stack.pop();
		else if (part !== '.' && part !== '') stack.push(part);
	}
	return stack.join('/');
}

/**
 * @param {string} row
 */
function rowValue(row) {
	try {
		const value = runInNewContext(`(${row})`, Object.create(null), { timeout: 200 });
		if (!value || typeof value !== 'object' || !Array.isArray(value.args)) return null;
		/** @type {{ args: unknown[], returns?: unknown, throws?: string }} */
		const out = { args: value.args };
		if (Object.hasOwn(value, 'returns')) out.returns = value.returns;
		if (Object.hasOwn(value, 'throws')) out.throws = value.throws;
		return out;
	} catch {
		return null;
	}
}

/**
 * @param {string} root
 * @param {string} rev
 * @param {string} moduleRelPath
 * @param {string} exportName
 * @param {{ args: unknown[], returns?: unknown, throws?: string }} behavior
 */
function parentVerdict(root, rev, moduleRelPath, exportName, behavior) {
	const runner = fileURLToPath(new URL('./parent-satisfies.mjs', import.meta.url));
	const ran = spawnSync(
		process.execPath,
		[
			'--experimental-strip-types',
			runner,
			JSON.stringify({ root, rev, moduleRel: moduleRelPath, exportName, behavior })
		],
		{ encoding: 'utf8' }
	);
	const word = String(ran.stdout || '').trim();
	if (word === 'satisfies' || word === 'misses' || word === 'absent' || word === 'unreadable') return word;
	return 'unreadable';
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
	const beforeFiles = parentRev ? contractFiles(root, parentRev) : [];
	const afterFiles = contractFiles(root, rev);
	const input = {
		beforeLog: parentRev ? showPath(root, parentRev, WORK_LOG) : '',
		afterLog: showPath(root, rev, WORK_LOG),
		beforeContracts: beforeFiles.map((file) => file.text),
		afterContracts: afterFiles.map((file) => file.text)
	};
	const textGaps = designBehaviorGaps(input);
	if (textGaps.length || !parentRev) return textGaps;
	/** @type {string[]} */
	const satisfied = [];
	for (const after of afterFiles) {
		const before = beforeFiles.find((file) => file.path === after.path);
		const added = addedNew(behaviorRows(before?.text || ''), behaviorRows(after.text));
		if (!added.length) continue;
		const target = contractTarget(after.text);
		if (!target) return ['親の実装で入出力を確認できない'];
		const rel = moduleRel(after.path, target.module);
		for (const row of added) {
			const value = rowValue(row);
			if (!value) return ['親の実装で入出力を確認できない'];
			const verdict = parentVerdict(root, parentRev, rel, target.exportName, value);
			if (verdict === 'unreadable') return ['親の実装で入出力を確認できない'];
			if (verdict === 'satisfies') satisfied.push(row);
		}
	}
	if (!satisfied.length) return [];
	return designBehaviorGaps({ ...input, satisfiedByParent: satisfied });
}
