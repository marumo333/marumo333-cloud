import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const spec = JSON.parse(process.argv[2] || '');
const root = resolve(String(spec.root || ''));
const modulePath = resolve(root, String(spec.module || ''));
const imported = await import(pathToFileURL(modulePath).href);
const fn = imported[spec.exportName];
if (typeof fn !== 'function') {
	process.stdout.write(JSON.stringify({ missing: true }));
	process.exit(0);
}
try {
	const returns = fn(...(Array.isArray(spec.args) ? spec.args : []));
	process.stdout.write(JSON.stringify({ returns }));
} catch (error) {
	process.stdout.write(JSON.stringify({ threw: String(error?.message || error) }));
}
