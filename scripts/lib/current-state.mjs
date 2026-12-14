/** 現状を1枚の図にし、選択の paths に無い実装差分を残す。 */
import { existsSync, readdirSync } from 'node:fs';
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
	lines.push('  merge["作業 PR のマージが承認"]', '  gate --> merge');
	return `${lines.join('\n')}\n`;
}

/** 図のあとに置く、選択の欄。 */
export function choiceSheet() {
	return '選択は2つ以上。推奨は1つ。自由記述の欄を置く。\n';
}

/**
 * @param {string[]} diff
 * @param {string} workLogText
 */
export function choiceGap(diff, workLogText) {
	const need = diff.filter(isImplementationPath);
	if (!need.length) return [];
	const covered = new Set();
	for (const row of parseWorkLog(workLogText)) {
		if (!choiceFormOk(row)) continue;
		if (!Array.isArray(row.paths)) continue;
		for (const path of row.paths) {
			if (typeof path === 'string' && path) covered.add(path);
		}
	}
	return need.filter((path) => !covered.has(path));
}

/**
 * @param {string} root
 */
export function choiceGapAt(root) {
	return choiceGap(listDiffPaths(root), gateWorkLog(root));
}
