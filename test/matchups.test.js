import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { defaultRoundId, opponentLabel, computePoints } from '../src/lib/core.js';
import { toStatLine, isZeroLine } from '../src/lib/server/sleeper.js';

// 2x page improvements (Jake, Nov 12 2026): the page must open on the round
// that's actually current, and each player shows his opponent + projection
// under THIS app's scoring.

const IDS = ['WC', 'DIV', 'CONF', 'SB'];
const LOCKS = {
	WC: '2026-11-06T01:00:00Z',
	DIV: '2026-11-13T01:00:00Z',
	CONF: '2026-11-20T01:00:00Z',
	SB: '2027-02-01T00:00:00Z'
};

test('default round: before the first lock → first round', () => {
	assert.equal(defaultRoundId(IDS, LOCKS, '2026-11-01T00:00:00Z'), 'WC');
});

test('default round: between locks → the next upcoming round', () => {
	// Thu Nov 12 2026, Week 10 in progress: WC locked Nov 6, DIV locks tonight.
	assert.equal(defaultRoundId(IDS, LOCKS, '2026-11-12T14:00:00Z'), 'DIV');
	assert.equal(defaultRoundId(IDS, LOCKS, '2026-11-15T00:00:00Z'), 'CONF');
});

test('default round: exactly at a lock counts as locked (same rule as the save path)', () => {
	assert.equal(defaultRoundId(IDS, LOCKS, '2026-11-13T01:00:00Z'), 'CONF');
});

test('default round: after every lock → last round', () => {
	assert.equal(defaultRoundId(IDS, LOCKS, '2027-03-01T00:00:00Z'), 'SB');
});

test('default round: a round with no lock set counts as still open', () => {
	assert.equal(defaultRoundId(IDS, { WC: LOCKS.WC, DIV: null }, '2026-11-12T14:00:00Z'), 'DIV');
	assert.equal(defaultRoundId(IDS, {}, '2026-11-12T14:00:00Z'), 'WC');
});

test('default round: no rounds → null', () => {
	assert.equal(defaultRoundId([], LOCKS, '2026-11-12T14:00:00Z'), null);
	assert.equal(defaultRoundId(null, LOCKS, '2026-11-12T14:00:00Z'), null);
});

test('opponent label: home game → "vs XXX", away game → "@ XXX"', () => {
	const games = [
		{ home: 'CIN', away: 'PIT' },
		{ home: 'NYJ', away: 'BUF' }
	];
	assert.equal(opponentLabel('CIN', games), 'vs PIT');
	assert.equal(opponentLabel('PIT', games), '@ CIN');
	assert.equal(opponentLabel('BUF', games), '@ NYJ');
});

test('opponent label: team with no game that week → "Bye"', () => {
	const games = [{ home: 'CIN', away: 'PIT' }];
	assert.equal(opponentLabel('DEN', games), 'Bye');
	assert.equal(opponentLabel('DEN', []), 'Bye');
	assert.equal(opponentLabel('DEN', null), 'Bye');
});

test('projection scoring: a projected stat line is scored with app scoring (INT −2, not Sleeper −1)', () => {
	// Raw Sleeper projections `stats` shape. Sleeper's own pts_ppr for this
	// line would use INT −1; the app must use its own pipeline.
	const stats = { pass_yd: 250, pass_td: 2, pass_int: 1, rush_yd: 20, rush_td: 0, pass_2pt: 0, rush_2pt: 0, rec_2pt: 0 };
	const line = toStatLine(stats);
	// 250*.04 + 2*4 + 1*(−2) + 20*.1 = 10 + 8 − 2 + 2 = 18
	assert.equal(computePoints(line), 18);
});

test('projection scoring: an all-zero projected line reads as "no projection"', () => {
	assert.equal(isZeroLine(toStatLine({ pass_yd: 0, pass_td: 0 })), true);
	assert.equal(isZeroLine(toStatLine({})), true);
	assert.equal(isZeroLine(toStatLine({ rec: 1 })), false);
});

test('2x page: opens on the computed current round and loads matchups per round (source pin)', () => {
	const page = fs.readFileSync(new URL('../src/routes/doubler/+page.svelte', import.meta.url), 'utf8');
	assert.ok(page.includes('defaultRoundId'), 'page must compute its default round from the locks');
	assert.ok(page.includes('/api/doubler/matchups?round='), 'page must fetch matchup data for the viewed round');
});

test('matchups module: scores projections through the app pipeline, never Sleeper pts (source pin)', () => {
	const src = fs.readFileSync(new URL('../src/lib/server/matchups.js', import.meta.url), 'utf8');
	assert.ok(src.includes('toStatLine') && src.includes('computePoints'), 'must reuse toStatLine + computePoints');
	assert.ok(!/stats\.pts_ppr|entry\.pts/.test(src), "must not read Sleeper's own points fields");
	assert.ok(src.includes('/projections/nfl/') && src.includes('/schedule/nfl/'), 'must use the projections + schedule feeds');
});
