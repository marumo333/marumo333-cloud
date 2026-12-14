#!/usr/bin/env node
/** Cursor beforeShellExecution: 検査の印を最初に読む。印が無い push と gh pr create は拒否する。Task は起動しない。 */
import { readFileSync } from 'node:fs';
import { guardPrPublish, inspectionStamp } from '../../scripts/lib/pr-open.mjs';
import { workGapAt } from '../../scripts/lib/work-log.mjs';
import { parseHookInput } from '../../scripts/lib/hook-json.mjs';

let raw = '';
try {
	raw = readFileSync(0, 'utf8');
} catch {}

function deny(message) {
	process.stdout.write(JSON.stringify({ permission: 'deny', user_message: message, agent_message: message }));
	process.exit(0);
}

function allow() {
	process.stdout.write(JSON.stringify({ permission: 'allow' }));
	process.exit(0);
}

const parsed = parseHookInput(raw);
if (!parsed.ok) deny(`[pr-open] ${parsed.error}。拒否する。`);
const cmd = String(parsed.data.tool_input?.command ?? parsed.data.command ?? '');
const publish = guardPrPublish(cmd);
if (publish.action === 'allow') allow();
if (publish.action === 'deny') deny(publish.message);

let stamp;
try {
	stamp = inspectionStamp(process.cwd(), 'HEAD');
} catch (e) {
	deny(`[pr-open] 検査の印を読めない: ${e.message || e}`);
}
if (stamp !== 'attached') deny('[pr-open] 検査の印が無い。要件で確かめて印を commit してから push する');
let left;
try {
	left = workGapAt(process.cwd(), 'HEAD');
} catch (e) {
	deny(`[pr-open] 作業ログを読めない: ${e.message || e}`);
}
if (left.length) deny(`[pr-open] 続きがある: ${left.join(', ')}。node scripts/work-log.mjs resume`);
allow();
