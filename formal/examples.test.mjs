import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commitFresh, create, read, remove, update } from './store.mjs';

test('create のあと read は残高を返す', () => {
	assert.equal(read(create([], 'a', 10), 'a'), 10);
});

test('ある行の update のあと read は新しい残高を返す', () => {
	assert.equal(read(update(create([], 'a', 10), 'a', 4), 'a'), 4);
});

test('無い id の update は行を作らない', () => {
	assert.equal(read(update([], 'a', 1), 'a'), null);
});

test('delete のあと read は無い', () => {
	assert.equal(read(remove(create([], 'a', 10), 'a'), 'a'), null);
});

test('同じ id の create は拒否する', () => {
	assert.throws(() => create(create([], 'a', 10), 'a', 1), /duplicate id/);
});

test('残高 10 から 6 を順に送ると 2 回目は動かない', () => {
	let store = [
		{ id: 'a', balance: 10 },
		{ id: 'b', balance: 10 }
	];
	store = commitFresh(store, 'a', 'b', 6);
	store = commitFresh(store, 'a', 'b', 6);
	assert.equal(read(store, 'a'), 4);
	assert.equal(read(store, 'b'), 16);
});
