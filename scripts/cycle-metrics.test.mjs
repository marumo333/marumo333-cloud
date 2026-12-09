import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foldTokenLedger, latestOpenCycle, nextCycleId } from './lib/cycle-metrics.mjs';

test('latestOpenCycle は承認済み id を飛ばす', () => {
	assert.equal(
		latestOpenCycle([
			{ type: 'cycle_open', cycle: 'C-0001' },
			{ type: 'human_approved', cycle: 'C-0001' },
			{ type: 'cycle_open', cycle: 'C-0002' }
		]),
		'C-0002'
	);
	assert.equal(nextCycleId('C-0002'), 'C-0003');
});

test('新しい cycle を開いたら古い未承認には戻らない', () => {
	assert.equal(
		latestOpenCycle([
			{ type: 'cycle_open', cycle: 'C-0004' },
			{ type: 'cycle_open', cycle: 'C-0005' },
			{ type: 'human_approved', cycle: 'C-0005' }
		]),
		'C-0005'
	);
});

test('token_ledger は畳み込みで観測項だけ出す', () => {
	const ledger = foldTokenLedger(
		[
			{
				cycle: 'C-0010',
				type: 'token_ledger',
				seat: 'grok',
				effort: 'medium',
				packet_bytes: 120,
				tasks: 2,
				zero_value_reinject: true
			},
			{
				cycle: 'C-0010',
				type: 'token_ledger',
				seat: 'fable',
				effort: 'high',
				packet_bytes: 80,
				tasks: 1,
				zero_value_reinject: false
			},
			{
				cycle: 'C-0009',
				type: 'token_ledger',
				seat: 'opus',
				effort: 'high',
				packet_bytes: 999,
				tasks: 9,
				zero_value_reinject: true
			}
		],
		'C-0010'
	);
	assert.equal(ledger.task_count, 3);
	assert.equal(ledger.packet_bytes_sum, 200);
	assert.equal(ledger.zero_value_reinject_count, 1);
	assert.deepEqual(ledger.seats, ['grok', 'fable']);
});
