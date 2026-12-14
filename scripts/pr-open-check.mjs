#!/usr/bin/env node
/** 送信前に、検査の印を最初に読む。印が無い送信は拒否しない。 */
import { readFileSync } from 'node:fs';
import { inspectionStamp, pushedShas } from './lib/pr-open.mjs';
import { workGapAt } from './lib/work-log.mjs';

const root = process.cwd();
const push = process.argv.includes('--push');
const shaFlag = process.argv.indexOf('--sha');
const explicit = shaFlag >= 0 ? process.argv[shaFlag + 1] : '';
const shas = push ? pushedShas(readFileSync(0, 'utf8')) : [explicit || 'HEAD'];
if (!shas.length) process.exit(0);

for (const sha of shas) {
	let stamp;
	try {
		stamp = inspectionStamp(root, sha);
	} catch (e) {
		console.error(`[pr-open] 検査の印を読めない: ${e.message || e}`);
		process.exit(1);
	}
	if (stamp === 'failure') {
		console.error(`[pr-open] ${sha} の検査は通っていない`);
		process.exit(1);
	}
	if (stamp === 'attached') console.log(`[pr-open] ${sha} に検査の印は付いている`);
	else console.log(`[pr-open] ${sha} の検査の印は、このPRの検査が通ったあとで付く`);
	let left;
	try {
		left = workGapAt(root, sha);
	} catch (e) {
		console.error(`[pr-open] 作業ログを読めない: ${e.message || e}`);
		process.exit(1);
	}
	if (left.length) {
		console.error(`[pr-open] ${sha} は続きがある: ${left.join(', ')}。node scripts/work-log.mjs resume`);
		process.exit(1);
	}
}
console.log('[pr-open] 送信できる');
