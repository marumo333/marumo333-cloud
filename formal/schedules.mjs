import { commitFresh, read } from './store.mjs';
import { commitStale } from './stale.mjs';

const start = [
	{ id: 'a', balance: 10 },
	{ id: 'b', balance: 10 }
];

const orders = [
	['r1', 'w1', 'r2', 'w2'],
	['r2', 'w2', 'r1', 'w1'],
	['r1', 'r2', 'w1', 'w2'],
	['r1', 'r2', 'w2', 'w1'],
	['r2', 'r1', 'w1', 'w2'],
	['r2', 'r1', 'w2', 'w1']
];

function run(order, write) {
	let store = start.map((row) => ({ ...row }));
	let snaps = { s1: null, s2: null };
	for (const step of order) {
		if (step === 'r1') snaps = { ...snaps, s1: read(store, 'a') };
		else if (step === 'r2') snaps = { ...snaps, s2: read(store, 'a') };
		else if (step === 'w1') store = write(store, snaps.s1);
		else store = write(store, snaps.s2);
	}
	return read(store, 'a') + read(store, 'b');
}

function broken(write) {
	return orders.filter((order) => run(order, write) !== 20).length;
}

const report = {
	schedules: orders.length,
	freshBroken: broken((store) => commitFresh(store, 'a', 'b', 6)),
	staleBroken: broken((store, snapshot) => commitStale(store, 'a', 'b', snapshot, 6))
};

console.log(JSON.stringify(report));
if (report.freshBroken !== 0 || report.staleBroken !== 4) process.exit(1);
