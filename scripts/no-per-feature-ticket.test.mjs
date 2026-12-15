import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('機能ごとの ADR と proposed と admitted を作る手順が残っていない', () => {
	const template = readFileSync(join(ROOT, 'TEMPLATE.md'), 'utf8');
	assert.match(template, /機能ごとに ADR、レビュー、proposed、admitted は作らない/);
	assert.doesNotMatch(template, /status: proposed/);
	assert.doesNotMatch(template, /status を `admitted`/);
	assert.equal(existsSync(join(ROOT, 'scripts/cycle-after-merge.mjs')), false);
	assert.equal(existsSync(join(ROOT, 'scripts/land-cycle-receipt.mjs')), false);
	assert.equal(existsSync(join(ROOT, 'scripts/cycle-record.mjs')), false);
	assert.equal(existsSync(join(ROOT, '.github/workflows/harness-cycle.yml')), false);
	assert.equal(existsSync(join(ROOT, '.cursor/skills/cycle/SKILL.md')), false);
	assert.equal(existsSync(join(ROOT, 'cycle/events.jsonl')), false);
	const cyclePolicy = readFileSync(join(ROOT, 'policy/cycle.rego'), 'utf8');
	assert.match(cyclePolicy, /package cycle\.admission/);
	assert.match(cyclePolicy, /ledger_removed/);
	assert.doesNotMatch(cyclePolicy, /events\.jsonl|deny|open_next/);
	assert.equal(existsSync(join(ROOT, 'knowledge')), false);
	assert.equal(existsSync(join(ROOT, 'docs/superpowers')), false);
	assert.equal(existsSync(join(ROOT, 'policy/grow.rego')), false);
	assert.equal(existsSync(join(ROOT, 'policy/feature.rego')), false);
	assert.equal(existsSync(join(ROOT, 'scripts/knowledge-catalog.mjs')), false);
	const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
	assert.equal(pkg.scripts['opa:admit'], undefined);
	const verify = readFileSync(join(ROOT, '.cursor/skills/verify/SKILL.md'), 'utf8');
	assert.doesNotMatch(verify, /knowledge-catalog/);
	const dispatch = readFileSync(join(ROOT, '.cursor/skills/parallel-dispatch/SKILL.md'), 'utf8');
	assert.doesNotMatch(dispatch, /claude-opus/);
	const gateWorkflow = readFileSync(join(ROOT, '.github/workflows/feature-gate.yml'), 'utf8');
	assert.doesNotMatch(gateWorkflow, /contract-check\.mjs/);
	assert.doesNotMatch(gateWorkflow, /review-cap-check\.mjs/);
	assert.doesNotMatch(gateWorkflow, /knowledge-catalog/);
});
