/** 行ストア。無い id の update は挿入しない。送金は書く直前の残高を読む。 */

export function read(store, id) {
	const row = store.find((r) => r.id === id);
	return row ? row.balance : null;
}

export function create(store, id, balance) {
	if (store.some((r) => r.id === id)) throw new Error('duplicate id');
	return [...store, { id, balance }];
}

export function update(store, id, balance) {
	const index = store.findIndex((r) => r.id === id);
	if (index < 0) return store.slice();
	const next = store.slice();
	next[index] = { id, balance };
	return next;
}

export function remove(store, id) {
	return store.filter((r) => r.id !== id);
}

export function commitFresh(store, from, to, amount) {
	const snapshot = read(store, from);
	if (snapshot === null || snapshot < amount) return store;
	return store.map((row) => {
		if (row.id === from) return { id: row.id, balance: snapshot - amount };
		if (row.id === to) return { id: row.id, balance: row.balance + amount };
		return row;
	});
}
