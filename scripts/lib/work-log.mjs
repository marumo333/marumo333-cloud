/** 要件または設計のあと、残りと自己レビューを作業ログに残す。hooks はログを見るだけで Task は起動しない。 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { EVENTS_LOG, carriedFromEventsAppend, isEventsAppend, treeDigest } from './pr-open.mjs';
import { SELF_REVIEW_CAP } from './review-disposition.mjs';

export const WORK_LOG = 'cycle/work-log.jsonl';
export const DECIDED_WHAT = ['要件', '設計'];

const SHA_RE = /^[a-f0-9]{64}$/;

/**
 * @param {string} text
 */
export function parseWorkLog(text) {
	/** @type {Record<string, unknown>[]} */
	const rows = [];
	const lines = String(text ?? '').split('\n');
	for (let i = 0; i < lines.length; i += 1) {
		const line = lines[i].trim();
		if (!line) continue;
		let row;
		try {
			row = JSON.parse(line);
		} catch {
			throw new Error(`cycle/work-log.jsonl の ${i + 1} 行が JSON ではない`);
		}
		if (!row || typeof row !== 'object' || Array.isArray(row)) {
			throw new Error(`cycle/work-log.jsonl の ${i + 1} 行がオブジェクトではない`);
		}
		rows.push(row);
	}
	return rows;
}

function leftOf(row) {
	return Array.isArray(row.left) ? row.left.filter((item) => typeof item === 'string' && item) : [];
}

/**
 * @param {string} text
 * @param {string} digest
 */
export function workGaps(text, digest) {
	const rows = parseWorkLog(text);
	const decidedAt = rows.findLastIndex((row) => row.kind === 'decided');
	if (decidedAt < 0) return [];
	/** @type {string[]} */
	const gaps = [];
	const done = rows.slice(decidedAt + 1).some((row) => row.kind === 'done' && leftOf(row).length === 0);
	if (!done) {
		const left = leftOf(rows[rows.length - 1]);
		gaps.push(`残り: ${(left.length ? left : ['実装']).join(', ')}`);
	}
	const reviews = rows.filter((row) => row.kind === 'self-review' && row.sha256 === digest);
	const last = reviews[reviews.length - 1];
	if (!last) gaps.push('自己レビューが無い');
	else if (!Number.isInteger(last.pass) || last.pass < 1 || last.pass > SELF_REVIEW_CAP) gaps.push('自己レビューの上限を超えた');
	else if (last.pass > 1 && !reviews.slice(0, -1).some((row) => row.pass === last.pass - 1 && row.fix > 0)) {
		gaps.push('自己レビューの周が連続していない');
	} else if (last.fix !== 0) gaps.push(`直すが ${last.fix}`);
	return gaps;
}

/**
 * @param {string} text
 */
export function resumeLines(text) {
	const rows = parseWorkLog(text);
	if (!rows.length) return ['[work-log] 続きは無い'];
	/** @type {string[]} */
	const lines = [];
	const latest = rows[rows.length - 1];
	const left = leftOf(latest);
	const done = rows.some((row) => row.kind === 'done' && leftOf(row).length === 0);
	const closed = done && left.length === 0 && (latest.kind === 'done' || (latest.kind === 'self-review' && latest.fix === 0));
	if (!closed) lines.push(`[work-log] 続き: ${(left.length ? left : ['実装']).join(', ')}`);
	const review = rows.findLast((row) => row.kind === 'self-review');
	if (review && review.fix !== 0) lines.push(`[work-log] 直す: ${review.fix}`);
	return lines.length ? lines : ['[work-log] 続きは無い'];
}

/**
 * @param {Record<string, unknown>} entry
 */
function choiceLabels(entry) {
	if (!Array.isArray(entry.choices) || entry.choices.length < 2) throw new Error('選択は2つ以上');
	/** @type {string[]} */
	const labels = [];
	let recommended = 0;
	for (const choice of entry.choices) {
		if (!choice || typeof choice !== 'object' || Array.isArray(choice)) throw new Error('選択は2つ以上');
		const label = /** @type {{ label?: unknown, 推奨?: unknown }} */ (choice).label;
		if (typeof label !== 'string' || label.trim() === '') throw new Error('選択は2つ以上');
		if (labels.includes(label)) throw new Error('選択は2つ以上');
		labels.push(label);
		if (/** @type {{ 推奨?: unknown }} */ (choice)['推奨'] === true) recommended += 1;
	}
	if (recommended !== 1) throw new Error('推奨は1つ');
	return labels;
}

/**
 * セッションの1行を、番号か選択肢か自由記述にする。
 * @param {{ label: string, 推奨?: boolean }[]} choices
 * @param {string} line
 */
export function sessionPick(choices, line) {
	const text = String(line ?? '').trim();
	if (!text) throw new Error('選択の入力が空');
	const labels = choices.map((choice) => choice.label);
	if (/^[1-9][0-9]*$/.test(text)) {
		const index = Number(text) - 1;
		if (!labels[index]) throw new Error('選択の番号が範囲外');
		return { pick: labels[index], 自由記述: '' };
	}
	if (labels.includes(text)) return { pick: text, 自由記述: '' };
	return { pick: text, 自由記述: text };
}

/**
 * @param {string[]} argv
 */
export function parseChoiceArgs(argv) {
	/** @type {{ label: string, 推奨?: boolean }[]} */
	const choices = [];
	let recommend = 1;
	/** @type {string[]} */
	const paths = [];
	/** @type {string[] | null} */
	let existing = null;
	/** @type {string | undefined} */
	let pick;
	for (let i = 0; i < argv.length; i += 1) {
		const flag = argv[i];
		const value = argv[i + 1];
		if (flag === '--choice') {
			if (typeof value !== 'string' || value.trim() === '') throw new Error('選択は2つ以上');
			choices.push({ label: value });
			i += 1;
		} else if (flag === '--recommend') {
			const index = Number(value);
			if (!Number.isInteger(index) || index < 1) throw new Error('推奨は1つ');
			recommend = index;
			i += 1;
		} else if (flag === '--paths') {
			paths.push(...String(value ?? '').split(',').filter(Boolean));
			i += 1;
		} else if (flag === '--existing') {
			existing = String(value ?? '').split(',').filter(Boolean);
			i += 1;
		} else if (flag === '--pick') {
			pick = value ?? '';
			i += 1;
		}
	}
	if (choices.length < 2) throw new Error('選択は2つ以上');
	if (!choices[recommend - 1]) throw new Error('推奨は1つ');
	choices[recommend - 1]['推奨'] = true;
	return { choices, paths, existing, pick };
}

/**
 * @param {{ choices: { label: string, 推奨?: boolean }[], line: string, paths: string[], existing: string[] }} input
 */
export function buildChoiceEntry(input) {
	const picked = sessionPick(input.choices, input.line);
	const entry = {
		kind: 'progress',
		what: '選択',
		choices: input.choices,
		自由記述: picked['自由記述'],
		pick: picked.pick,
		paths: input.paths,
		既存: input.existing
	};
	assertWorkEntry(entry);
	return entry;
}

/**
 * 選択肢は2つ以上、推奨は1つ、自由記述の欄がある。pick はその label か、自由記述の本文。
 * @param {Record<string, unknown>} entry
 */
export function choiceFormOk(entry) {
	try {
		if (!entry || entry.kind !== 'progress' || entry.what !== '選択') return false;
		const labels = choiceLabels(entry);
		if (typeof entry['自由記述'] !== 'string') return false;
		if (typeof entry.pick !== 'string' || entry.pick.trim() === '') return false;
		if (!Array.isArray(entry['既存']) || entry['既存'].some((path) => typeof path !== 'string')) return false;
		if (labels.includes(entry.pick)) return true;
		const free = entry['自由記述'];
		return free.trim() !== '' && entry.pick === free && !labels.includes(free);
	} catch {
		return false;
	}
}

/**
 * @param {Record<string, unknown>} entry
 */
function assertChoice(entry) {
	const labels = choiceLabels(entry);
	if (typeof entry['自由記述'] !== 'string') throw new Error('自由記述の欄が無い');
	if (typeof entry.pick !== 'string' || entry.pick.trim() === '') throw new Error('選択の pick が空');
	const free = entry['自由記述'];
	const picked = labels.includes(entry.pick) || (free.trim() !== '' && entry.pick === free && !labels.includes(free));
	if (!picked) throw new Error('pick は選択肢か自由記述');
	if (!Array.isArray(entry.paths) || entry.paths.length === 0) throw new Error('選択の paths が空');
	if (entry.paths.some((p) => typeof p !== 'string' || p === '')) throw new Error('選択の paths が空');
	if (!Array.isArray(entry['既存']) || entry['既存'].some((p) => typeof p !== 'string')) throw new Error('既存の実装が選択に無い');
}

/**
 * @param {Record<string, unknown>} entry
 */
export function assertWorkEntry(entry) {
	if (!entry || typeof entry !== 'object') throw new Error('作業ログの行がオブジェクトではない');
	if (entry.kind === 'decided') {
		if (!DECIDED_WHAT.includes(String(entry.what ?? ''))) throw new Error('what は要件か設計');
		if (leftOf(entry).length === 0) throw new Error('決めたあとの残りが空');
		return;
	}
	if (entry.kind === 'progress') {
		if (entry.what === '選択') assertChoice(entry);
		return;
	}
	if (entry.kind === 'done') {
		if (leftOf(entry).length !== 0) throw new Error('done の残りは空');
		return;
	}
	if (entry.kind === 'self-review') {
		if (!SHA_RE.test(String(entry.sha256 ?? ''))) throw new Error('自己レビューの sha256 が無い');
		if (!Number.isInteger(entry.fix) || entry.fix < 0) throw new Error('直す件数は 0 以上の整数');
		if (!Number.isInteger(entry.pass) || entry.pass < 1 || entry.pass > SELF_REVIEW_CAP) {
			throw new Error('自己レビューの上限を超えた');
		}
		return;
	}
	throw new Error('kind は decided、progress、self-review、done だけ');
}

/**
 * @param {string} root
 * @param {Record<string, unknown>} entry
 */
export function appendWork(root, entry) {
	assertWorkEntry(entry);
	const path = join(root, WORK_LOG);
	mkdirSync(dirname(path), { recursive: true });
	appendFileSync(path, `${JSON.stringify(entry)}\n`);
}

/**
 * @param {string} root
 * @param {string} sha
 */
function gitOut(root, args) {
	return execFileSync('git', args, {
		cwd: root,
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'ignore']
	});
}

function workText(root, rev) {
	try {
		return gitOut(root, ['show', `${rev}:${WORK_LOG}`]);
	} catch {
		return '';
	}
}

function gapsOnRev(root, rev, seen) {
	if (seen.has(rev)) return ['自己レビューが無い'];
	seen.add(rev);
	const gaps = workGaps(workText(root, rev), treeDigest(root, rev));
	if (!gaps.length) return [];
	if (carriedFromEventsAppend(root, rev, (parent, seenNow) => gapsOnRev(root, parent, seenNow), seen)) return [];
	return gaps;
}

export function gateWorkLog(root) {
	const cached = gitOut(root, ['diff', '--cached', '--name-only'])
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);
	if (cached.length) return workText(root, gitOut(root, ['write-tree']).trim());
	return workText(root, 'HEAD');
}

export function workGapAt(root, sha) {
	if (sha === 'HEAD') {
		const cached = gitOut(root, ['diff', '--cached', '--name-only'])
			.split('\n')
			.map((line) => line.trim())
			.filter(Boolean);
		if (cached.length) {
			const rev = gitOut(root, ['write-tree']).trim();
			const gaps = workGaps(workText(root, rev), treeDigest(root, rev));
			if (!gaps.length) return [];
			if (
				cached.length === 1 &&
				cached[0] === EVENTS_LOG &&
				isEventsAppend(root, 'HEAD', rev) &&
				gapsOnRev(root, 'HEAD', new Set()).length === 0
			) {
				return [];
			}
			return gaps;
		}
	}
	return gapsOnRev(root, sha, new Set());
}

/**
 * @param {string} root
 */
export function readWorkLog(root) {
	try {
		return readFileSync(join(root, WORK_LOG), 'utf8');
	} catch {
		return '';
	}
}
