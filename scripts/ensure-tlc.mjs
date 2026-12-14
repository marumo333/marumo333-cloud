#!/usr/bin/env node
/**
 * ピン留めした TLC の jar。PATH の tla と、digest の無い差替は使わない。
 */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { curlFetch } from './lib/curl-fetch.mjs';

const ROOT = process.env.HARNESS_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
const JAR_URL = 'https://github.com/tlaplus/tlaplus/releases/download/v1.7.3/tla2tools.jar';
const DIGEST = 'ae7a33bbe99e5a3783c28d826d20e0028fc87f5a8cc8f9520afab00eabbc0bb1';

function sha256(path) {
	return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function javaOk() {
	const ran = spawnSync('java', ['-version'], { encoding: 'utf8' });
	return ran.status === 0;
}

function accept(jar) {
	const got = sha256(jar);
	if (got !== DIGEST) throw new Error(`[ensure-tlc] digest 不一致: 実際 ${got} 期待 ${DIGEST}`);
	if (!javaOk()) throw new Error('[ensure-tlc] java が無い');
	const ran = spawnSync('java', ['-jar', jar], { encoding: 'utf8' });
	const text = `${ran.stdout || ''}\n${ran.stderr || ''}`;
	if (!text.includes('TLC2 Version 2.18')) {
		throw new Error(`[ensure-tlc] TLC 2.18 ではない:\n${text}`);
	}
	return jar;
}

export function ensureTlc() {
	if (process.env.TLA_JAR || process.env.TLC_JAR) {
		throw new Error('[ensure-tlc] TLA_JAR は受け付けない。ピン留めした .tools/tla2tools.jar を使う');
	}
	const tools = join(ROOT, '.tools');
	const jar = join(tools, 'tla2tools.jar');
	if (existsSync(jar)) {
		try {
			return accept(jar);
		} catch (error) {
			if (String(error.message || error).includes('java が無い')) throw error;
			unlinkSync(jar);
		}
	}
	mkdirSync(tools, { recursive: true });
	curlFetch(JAR_URL, jar);
	chmodSync(jar, 0o644);
	return accept(jar);
}

if (import.meta.url === `file://${process.argv[1]}`) {
	console.log(ensureTlc());
}
