import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statusStripState } from '../src/lib/core.js';

// The layout's status strip: current round + lock, or the all-locked state.
// Round selection reuses defaultRoundId; these tests pin the strip-specific
// behavior on top of it — the all-locked state, and that rounds with no
// teams playing (teamsByRound) don't count as rounds of the contest.

const IDS = ['WC', 'DIV', 'CONF', 'SB'];
const NOW = '2026-11-26T21:00:00Z'; // after the shadow CONF lock (Nov 20 01:00Z)
const SHADOW_LOCKS = {
	WC: '2026-11-06T01:00:00Z',
	DIV: '2026-11-13T01:00:00Z',
	CONF: '2026-11-20T01:00:00Z',
	SB: '2027-02-01T00:00:00Z' // placeholder — the shadow SB is unused
};
const SHADOW_TEAMS = { WC: ['BUF'], DIV: ['BUF'], CONF: ['BUF'], SB: [] };
const ALL_TEAMS = { WC: ['BUF'], DIV: ['BUF'], CONF: ['BUF'], SB: ['BUF'] };

test('status strip: shadow state reads all-locked at CONF, ignoring the unused SB placeholder lock', () => {
	const s = statusStripState(IDS, SHADOW_LOCKS, SHADOW_TEAMS, NOW);
	assert.deepEqual(s, { kind: 'locked', roundId: 'CONF', lock: '2026-11-20T01:00:00Z' });
});

test('status strip: an unlocked in-play round is current (CONF lock moved to the future)', () => {
	const locks = { ...SHADOW_LOCKS, CONF: '2026-12-01T01:00:00Z' };
	const s = statusStripState(IDS, locks, SHADOW_TEAMS, NOW);
	assert.deepEqual(s, { kind: 'open', roundId: 'CONF', lock: '2026-12-01T01:00:00Z' });
});

test('status strip: before any lock, the first round is current', () => {
	const locks = { WC: '2027-01-08T01:00:00Z', DIV: '2027-01-15T01:00:00Z', CONF: '2027-01-22T01:00:00Z', SB: '2027-02-08T01:00:00Z' };
	const s = statusStripState(IDS, locks, ALL_TEAMS, NOW);
	assert.deepEqual(s, { kind: 'open', roundId: 'WC', lock: '2027-01-08T01:00:00Z' });
});

test('status strip: when the SB is in play and every round locked, the last round is SB', () => {
	const s = statusStripState(IDS, SHADOW_LOCKS, ALL_TEAMS, '2027-02-02T00:00:00Z');
	assert.deepEqual(s, { kind: 'locked', roundId: 'SB', lock: '2027-02-01T00:00:00Z' });
});

test('status strip: when only the in-play SB remains open, it is current', () => {
	const s = statusStripState(IDS, SHADOW_LOCKS, ALL_TEAMS, NOW);
	assert.deepEqual(s, { kind: 'open', roundId: 'SB', lock: '2027-02-01T00:00:00Z' });
});

test('status strip: no rounds in play -> null (strip hidden)', () => {
	assert.equal(statusStripState(IDS, SHADOW_LOCKS, { WC: [], DIV: [], CONF: [], SB: [] }, NOW), null);
	assert.equal(statusStripState([], SHADOW_LOCKS, SHADOW_TEAMS, NOW), null);
});

test('status strip: a round with no lock set counts as open', () => {
	const s = statusStripState(IDS, { WC: SHADOW_LOCKS.WC, DIV: null, CONF: null, SB: null }, ALL_TEAMS, NOW);
	assert.deepEqual(s, { kind: 'open', roundId: 'DIV', lock: null });
});
