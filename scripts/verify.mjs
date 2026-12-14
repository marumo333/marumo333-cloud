#!/usr/bin/env node
/** 自己レビューのあと、マージの前に verify を実行し、マーカーを書く。 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { listDiffPaths } from './lib/packet-policy.mjs';
import { MARKER_PATH, treeDigest, withVerifyMarker } from './lib/pr-open.mjs';
import { workGapAt } from './lib/work-log.mjs';

const root = process.cwd();

function git(args) {
	return execFileSync('git', args, { cwd: root, encoding: 'utf8' });
}

const unstaged = git(['diff', '--name-only']).trim();
if (unstaged) {
	console.error('[verify] ステージしてから実行する');
	process.exit(1);
}

const gaps = workGapAt(root, 'HEAD');
if (gaps.length) {
	console.error(`[verify] 自己レビューの前: ${gaps.join(', ')}。node scripts/work-log.mjs resume`);
	process.exit(1);
}

execFileSync(process.execPath, ['scripts/feature-gate.mjs'], { cwd: root, stdio: 'inherit' });

const diff = listDiffPaths(root);
if (diff.some((path) => path.startsWith('scripts/') || path.endsWith('.test.mjs'))) {
	execFileSync('pnpm', ['test'], { cwd: root, stdio: 'inherit' });
}

const rev = git(['write-tree']).trim();
const digest = treeDigest(root, rev);
const markerPath = join(root, MARKER_PATH);
let current = '';
try {
	current = readFileSync(markerPath, 'utf8');
} catch {
	current = '';
}
mkdirSync(dirname(markerPath), { recursive: true });
writeFileSync(markerPath, withVerifyMarker(current, digest));
console.log('[verify] マーカーを書いた');
