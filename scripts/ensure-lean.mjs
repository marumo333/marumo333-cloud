#!/usr/bin/env node
/**
 * ピン留めした Lean 4.36.0。PATH の lean と、digest の無い展開は使わない。
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { curlFetch } from './lib/curl-fetch.mjs';

const ROOT = process.env.HARNESS_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = '4.36.0';
const TAR_URL = `https://releases.lean-lang.org/lean4/v${VERSION}/lean-${VERSION}-linux.tar.zst`;
const DIGEST = '2b7ab1ed8b92d2e6abfaf41344823b510064dbc9c0260cac73eb496ab2dea6eb';

function sha256(path) {
	return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function linuxAmd64() {
	if (process.platform !== 'linux') throw new Error(`[ensure-lean] Linux のみ（実際は ${process.platform}）`);
	if (process.arch !== 'x64') throw new Error(`[ensure-lean] 未対応アーキ ${process.arch}。ピン留め digest が無い`);
}

function versionOk(bin) {
	const env = { ...process.env };
	delete env.LEAN_BIN;
	delete env.LEAN_PATH;
	const ran = spawnSync(bin, ['--version'], { encoding: 'utf8', env });
	return ran.status === 0 && String(ran.stdout || '').includes(`version ${VERSION}`);
}

export function ensureLean() {
	linuxAmd64();
	if (process.env.LEAN_BIN) {
		throw new Error('[ensure-lean] LEAN_BIN は受け付けない。ピン留めした .tools/lean を使う');
	}
	const tools = join(ROOT, '.tools');
	const tar = join(tools, `lean-${VERSION}-linux.tar.zst`);
	const root = join(tools, 'lean');
	const bin = join(root, 'bin', 'lean');
	mkdirSync(tools, { recursive: true });
	if (!existsSync(tar) || sha256(tar) !== DIGEST) {
		if (existsSync(tar)) rmSync(tar);
		curlFetch(TAR_URL, tar);
	}
	const got = sha256(tar);
	if (got !== DIGEST) throw new Error(`[ensure-lean] digest 不一致: 実際 ${got} 期待 ${DIGEST}`);
	if (!existsSync(bin) || !versionOk(bin)) {
		const zstd = spawnSync('zstd', ['--version'], { encoding: 'utf8' });
		if (zstd.status !== 0) throw new Error('[ensure-lean] zstd が無い');
		rmSync(root, { recursive: true, force: true });
		const extracted = spawnSync('tar', ['-I', 'zstd', '-xf', tar, '-C', tools], { encoding: 'utf8' });
		if (extracted.status !== 0) {
			throw new Error(`[ensure-lean] 展開に失敗: ${extracted.stderr || extracted.stdout}`);
		}
		const unpacked = join(tools, `lean-${VERSION}-linux`);
		if (!existsSync(unpacked)) throw new Error('[ensure-lean] 展開先が無い');
		rmSync(root, { recursive: true, force: true });
		const moved = spawnSync('mv', [unpacked, root], { encoding: 'utf8' });
		if (moved.status !== 0) throw new Error(`[ensure-lean] 配置に失敗: ${moved.stderr}`);
	}
	if (!versionOk(bin)) throw new Error(`[ensure-lean] Lean ${VERSION} ではない`);
	return bin;
}

if (import.meta.url === `file://${process.argv[1]}`) {
	console.log(ensureLean());
}
