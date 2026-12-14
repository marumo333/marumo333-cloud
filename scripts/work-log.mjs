#!/usr/bin/env node
/** 作業ログの続きを出す。選択は choose のセッションで番号か自由記述を入れる。 */
import { stdin, stderr } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { readWorkLog, resumeLines, appendWork, workGapAt, parseChoiceArgs, buildChoiceEntry } from './lib/work-log.mjs';
import { digestFromEntries, parseTree } from './lib/pr-open.mjs';
import { choiceSheet, currentFigure, existingDeps, isImplementationPath } from './lib/current-state.mjs';
import { listDiffPaths } from './lib/packet-policy.mjs';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const cmd = process.argv[2] ?? 'resume';

if (cmd === 'resume') {
	for (const line of resumeLines(readWorkLog(root))) console.log(line);
	const gaps = workGapAt(root, 'HEAD');
	process.exit(gaps.length ? 1 : 0);
}

const leftFlag = process.argv.indexOf('--left');
const left = leftFlag >= 0 ? String(process.argv[leftFlag + 1] ?? '').split(',').filter(Boolean) : [];

if (cmd === 'decided') {
	const whatFlag = process.argv.indexOf('--what');
	const what = whatFlag >= 0 ? process.argv[whatFlag + 1] : '';
	appendWork(root, { kind: 'decided', what, left });
} else if (cmd === 'progress') {
	appendWork(root, { kind: 'progress', left });
} else if (cmd === 'done') {
	appendWork(root, { kind: 'done', left: [] });
} else if (cmd === 'choose') {
	let parsed;
	try {
		parsed = parseChoiceArgs(process.argv.slice(3));
	} catch (e) {
		console.error(`[work-log] ${e.message || e}`);
		process.exit(1);
	}
	const paths = parsed.paths.length ? parsed.paths : listDiffPaths(root).filter(isImplementationPath);
	if (!paths.length) {
		console.error('[work-log] 実装差分が無い');
		process.exit(1);
	}
	process.stderr.write(currentFigure(root));
	process.stderr.write(choiceSheet());
	parsed.choices.forEach((choice, index) => {
		process.stderr.write(`${index + 1}. ${choice.label}${choice['推奨'] ? ' （推奨）' : ''}\n`);
	});
	process.stderr.write('番号か、自由記述を入力する\n');
	const line = await sessionLine(parsed.pick);
	try {
		const entry = buildChoiceEntry({
			choices: parsed.choices,
			line,
			paths,
			existing: parsed.existing ?? existingDeps(root, paths)
		});
		appendWork(root, entry);
		process.stderr.write(`選んだ: ${entry.pick}\n`);
	} catch (e) {
		console.error(`[work-log] ${e.message || e}`);
		process.exit(1);
	}
} else if (cmd === 'self-review') {
	const fixFlag = process.argv.indexOf('--fix');
	const passFlag = process.argv.indexOf('--pass');
	const fix = fixFlag >= 0 ? Number(process.argv[fixFlag + 1]) : NaN;
	const pass = passFlag >= 0 ? Number(process.argv[passFlag + 1]) : NaN;
	const tree = execFileSync('git', ['ls-tree', '-r', 'HEAD'], { cwd: root, encoding: 'utf8' });
	appendWork(root, {
		kind: 'self-review',
		sha256: digestFromEntries(parseTree(tree)),
		fix,
		pass,
		left
	});
} else {
	console.error('[work-log] 使い方: resume | decided --what 要件|設計 --left 実装,自己レビュー | progress | choose --choice 文 --choice 文 [--recommend 番号] | self-review --fix N --pass N | done');
	process.exit(1);
}
console.log('[work-log] 書いた');

/**
 * @param {string | undefined} given
 */
async function sessionLine(given) {
	if (given !== undefined) return given;
	const rl = createInterface({ input: stdin, output: stderr });
	try {
		return await rl.question('');
	} finally {
		rl.close();
	}
}
