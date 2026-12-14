#!/usr/bin/env node
import { lookup } from 'node:dns/promises';
import { oracleReport } from './lib/requirement-oracle.mjs';

const root = process.argv[2];
if (!root) {
	console.error('[oracle] root が必要');
	process.exit(1);
}

const gaps = await oracleReport(root, {
	lookupImpl: async (host) => (await lookup(host, { verbatim: true })).address,
	fetchImpl: globalThis.fetch
});
if (gaps.length) {
	console.error(`[oracle] ${gaps.join('、')}`);
	process.exit(1);
}
console.log('[oracle] 要件の実行が一致');
