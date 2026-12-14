/** 読んだ時点の残高を、あとから書く。列挙が落とす対象。 */

export function commitStale(store, from, to, snapshot, amount) {
	if (snapshot === null || snapshot < amount) return store;
	return store.map((row) => {
		if (row.id === from) return { id: row.id, balance: snapshot - amount };
		if (row.id === to) return { id: row.id, balance: row.balance + amount };
		return row;
	});
}
