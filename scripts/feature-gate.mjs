#!/usr/bin/env node
/**
 * OPA の検査と契約、プロダクト差分。Feature 票は使わない。
 * canon はハーネスの正本。features/ src/ app/ apps/ crates/ は product_path。
 * 子スクリプトは import.meta.url の隣。policy と契約の根は HARNESS_ROOT。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ensureOpa } from './ensure-opa.mjs';
import { runCheckBehavior } from './check-behavior.mjs';
import { designBehaviorGapAt } from './lib/design-behavior.mjs';
import { checksForProductPaths, runCrateTests } from './lib/product-diff.mjs';
import { nestedTypecheckGaps } from './lib/nested-typecheck.mjs';
import { assessProcedure, evalProductPaths, listDiffPaths } from './lib/packet-policy.mjs';
import { screenGap } from './lib/runtime-verify.mjs';
import { choiceGapAt, choiceMomentGapsAt, choiceSheet, currentFigure, skillWorkflowGaps } from './lib/current-state.mjs';
import { workGapAt } from './lib/work-log.mjs';

/**
 * 検査ロジックの位置と、読むツリーの根を分ける。
 * policy はデータ根の policy/。OPA_POLICY_DIR が無いとき、スクリプトの隣には固定しない。
 * @param {string} scriptUrl
 * @param {NodeJS.ProcessEnv} [env]
 */
export function resolveGateLayout(scriptUrl, env = process.env) {
	const scriptDir = dirname(fileURLToPath(scriptUrl));
	const dataRoot = env.HARNESS_ROOT || join(scriptDir, '..');
	const policy = env.OPA_POLICY_DIR || join(dataRoot, 'policy');
	return {
		scriptDir,
		dataRoot,
		policy,
		contractCheck: join(scriptDir, 'contract-check.mjs'),
		oracleCheck: join(scriptDir, 'requirement-oracle.mjs')
	};
}

const layout = resolveGateLayout(import.meta.url);
const ROOT = layout.dataRoot;
const POLICY = layout.policy;
const FORBIDDEN_LEARNED_BUILTIN = /\b(http\.send|opa\.runtime|net\.lookup_ip_addr|io\.jwt)\b/;
const PACKAGE_HOME = {
	'harness.canon': 'canon.rego',
	'harness.canon_test': 'canon_test.rego',
	'packet.canon': 'packet.rego',
	'packet.canon_test': 'packet_test.rego',
	'cycle.admission': 'cycle.rego',
	'cycle.admission_test': 'cycle_test.rego'
};

const args = process.argv.slice(2);
const testOnly = args.includes('--test');

let opa;

function fail(msg) {
	console.error(`[feature-gate] 失敗 ${msg}`);
	process.exit(1);
}

function opaJson(opaArgs) {
	const out = execFileSync(opa, opaArgs, { encoding: 'utf8', cwd: ROOT });
	return JSON.parse(out);
}

const PACKAGE_HOME_FILES = new Set(Object.values(PACKAGE_HOME));
const RESOLVED_NS = {
	'data.harness.canon': 'canon.rego',
	'data.harness.canon_test': 'canon_test.rego',
	'data.packet.canon': 'packet.rego',
	'data.packet.canon_test': 'packet_test.rego',
	'data.cycle.admission': 'cycle.rego',
	'data.cycle.admission_test': 'cycle_test.rego'
};

/** 台帳の規則は無い。main の feature-gate がファイルを要求する間だけ、欠落を許す。 */
const OPTIONAL_NS = new Set(['data.cycle.admission', 'data.cycle.admission_test']);

function walkRego(dir, fn) {
	if (!existsSync(dir)) return;
	for (const ent of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, ent.name);
		if (ent.isSymbolicLink()) {
			fail(`policy 配下の symlink は拒否: ${relative(POLICY, p)}`);
		}
		if (ent.isDirectory()) walkRego(p, fn);
		else if (ent.name.endsWith('.rego')) fn(p);
	}
}

function relToPolicy(p) {
	const raw = String(p).replaceAll('\\', '/');
	const candidates = [raw.startsWith('/') ? raw : resolve(ROOT, raw), join(POLICY, raw), resolve(POLICY, raw)];
	for (const abs of candidates) {
		const rel = relative(POLICY, abs).replaceAll('\\', '/');
		if (rel && !rel.startsWith('..') && !rel.startsWith('/')) return rel;
	}
	fail(`opa inspect のパスが policy 配下に無い: ${p}`);
}

function assertResolvedNamespaces() {
	let parsed;
	try {
		parsed = opaJson(['inspect', '-f', 'json', POLICY]);
	} catch (e) {
		fail(`opa inspect が失敗: ${e.message || e}`);
	}
	const ns = parsed.namespaces || {};
	for (const [name, home] of Object.entries(RESOLVED_NS)) {
		const files = (ns[name] || []).map(relToPolicy);
		if (files.length === 0 && OPTIONAL_NS.has(name)) continue;
		if (files.length !== 1 || files[0] !== home) {
			fail(`名前空間 ${name} の正本は ${home} のみ（実際 ${JSON.stringify(files)}）`);
		}
	}
	for (const [name, files] of Object.entries(ns)) {
		if (RESOLVED_NS[name]) continue;
		fail(`未知の名前空間 ${name}: ${JSON.stringify(files)}`);
	}
}

function assertPolicyIsolation() {
	walkRego(POLICY, (abs) => {
		const rel = relative(POLICY, abs).replaceAll('\\', '/');
		const text = readFileSync(abs, 'utf8');
		if (FORBIDDEN_LEARNED_BUILTIN.test(text)) {
			fail(`policy/${rel} は http.send / opa.runtime / net.lookup_ip_addr / io.jwt を使えない`);
		}
		if (!PACKAGE_HOME_FILES.has(rel)) {
			fail(`policy/${rel} は許可された正本ファイルではない`);
		}
	});
	assertResolvedNamespaces();
}

function runProductTypes(gateLayout) {
	const config = ['tsconfig.json', 'src/tsconfig.json', 'app/tsconfig.json', 'apps/tsconfig.json'].find((rel) =>
		existsSync(join(gateLayout.dataRoot, rel))
	);
	if (!config) {
		console.log('[feature-gate] tsconfig は無い。型検査はしない');
		return;
	}
	const tsc = join(gateLayout.scriptDir, '..', 'node_modules', 'typescript', 'lib', 'tsc.js');
	if (!existsSync(tsc)) fail('typescript が無い。pnpm install が必要');
	try {
		execFileSync(process.execPath, [tsc, '--noEmit', '--pretty', 'false', '-p', join(gateLayout.dataRoot, config)], {
			stdio: 'inherit',
			cwd: gateLayout.dataRoot
		});
	} catch (e) {
		fail(`プロダクトの型検査が失敗（終了コード ${e.status ?? '不明'}）`);
	}
}

function runProductDiff(gateLayout) {
	let diff;
	try {
		diff = listDiffPaths(gateLayout.dataRoot);
	} catch (e) {
		fail(`プロダクト差分を分類できない: ${e.message || e}`);
	}
	let product;
	try {
		product = evalProductPaths(diff, gateLayout.policy);
	} catch (e) {
		fail(`プロダクト差分の評価が失敗: ${e.message || e}`);
	}
	const plan = checksForProductPaths(product);
	if (!plan.behavior && !plan.types && !plan.crates) {
		console.log('[feature-gate] プロダクト差分は無い');
		return;
	}
	if (plan.behavior) {
		const result = runCheckBehavior(gateLayout.dataRoot);
		for (const line of result.lines) console.log(line);
		if (!result.ok) fail('check-behavior が失敗');
		if (result.lines.some((line) => line.includes('機能は無い'))) {
			fail('features/ の差分があるが振る舞いが無い');
		}
	}
	if (plan.types) runProductTypes(gateLayout);
	if (plan.crates) {
		const crate = runCrateTests(gateLayout.dataRoot);
		for (const line of crate.lines) console.log(line);
		if (!crate.ok) fail('crates のテストが失敗');
	}
}

function runOpaTest() {
	assertPolicyIsolation();
	try {
		execFileSync(opa, ['test', POLICY, '-v'], { stdio: 'inherit', cwd: ROOT });
	} catch (e) {
		fail(`opa test が失敗（終了コード ${e.status ?? '不明'}）`);
	}
}

const entry = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (import.meta.url === entry) {
	opa = ensureOpa();
	runOpaTest();
	if (testOnly) {
		console.log('[feature-gate] opa test 成功');
		process.exit(0);
	}

	execFileSync(process.execPath, [layout.contractCheck, layout.dataRoot], {
		stdio: 'inherit',
		cwd: ROOT
	});
	runProductDiff(layout);
	const nestedGaps = nestedTypecheckGaps(layout.dataRoot);
	if (nestedGaps.length) fail(`入れ子の tsconfig を型検査する CI が無い: ${nestedGaps.join('、')}`);
	let missingChoice;
	try {
		missingChoice = [...choiceGapAt(layout.dataRoot), ...choiceMomentGapsAt(layout.dataRoot)];
	} catch (e) {
		fail(`選択を読めない: ${e.message || e}`);
	}
	if (missingChoice.length) {
		console.error(currentFigure(layout.dataRoot).trimEnd());
		console.error(choiceSheet().trimEnd());
		fail(
			`人の選択が無い: ${missingChoice.join(', ')}。推奨は1つ。入力は node scripts/work-log.mjs choose の番号か自由記述。既存は依存と一致させる。`
		);
	}
	let flow;
	try {
		flow = skillWorkflowGaps(listDiffPaths(layout.dataRoot));
	} catch (e) {
		fail(`skill の条件を読めない: ${e.message || e}`);
	}
	if (flow.length) fail(`skill の条件: ${flow.join(', ')}`);
	let gap;
	try {
		gap = screenGap(layout.dataRoot);
	} catch (e) {
		fail(`画面検証の記録を読めない: ${e.message || e}`);
	}
	if (gap.length) {
		fail(
			`画面の差分に操作の記録が無い: ${gap.join(', ')}。cycle/runtime-verify.jsonl に kind が screen の行と、実在するスクリーンショットか録画を書く`
		);
	}
	let leak;
	try {
		leak = assessProcedure(layout.dataRoot);
	} catch (e) {
		fail(`手順を読めない: ${e.message || e}`);
	}
	if (leak.keys.length) fail(`手順に packet の禁則キーがある: ${leak.keys.join(', ')}`);
	if (leak.diary) fail('手順が docs/learnings.md の日記を写している');
	let left;
	try {
		left = workGapAt(layout.dataRoot, 'HEAD');
	} catch (e) {
		fail(`作業ログを読めない: ${e.message || e}`);
	}
	if (left.length) fail(`続きがある: ${left.join(', ')}。node scripts/work-log.mjs resume`);
	let design;
	try {
		design = designBehaviorGapAt(layout.dataRoot);
	} catch (e) {
		fail(`設計の入出力を読めない: ${e.message || e}`);
	}
	if (design.length) {
		const hint = design.includes('設計の入出力が契約に無い')
			? '。contracts/*.contract.ts の behaviors に、この commit の入出力を書く'
			: '';
		fail(`${design.join('、')}${hint}`);
	}
	execFileSync(process.execPath, [layout.oracleCheck, layout.dataRoot], {
		stdio: 'inherit',
		cwd: ROOT
	});

	console.log('[feature-gate] 成功');
}
