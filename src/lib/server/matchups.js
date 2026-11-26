// Opponent + projection display data for the 2x page (server-only).
//
// For a round's mapped NFL week (contest.roundWeeks — the same mapping the
// score loader uses, so January's postseason remap carries over) this pulls
// two Sleeper feeds:
//   - Projections: GET /projections/nfl/{season}/{week}?season_type=..&position[]=..
//     Each entry's raw `stats` are mapped with toStatLine() and scored with
//     the app's own computePoints() — Sleeper's pts_ppr is NEVER shown (our
//     scoring differs, e.g. INT −2 vs Sleeper's −1).
//   - Schedule: GET /schedule/nfl/{seasonType}/{season} (undocumented,
//     season-level; the per-week /v1/schedule/... shape 404s). A player's
//     opponent label comes from his team's game: "vs XXX" at home, "@ XXX"
//     away, "Bye" when his team has no game that week.
//
// Display only: nothing here touches scoring, validation, or the doubler
// rules. Both feeds are cached in-process per week for ~5 minutes (mirrors
// the Sleeper state cache in scoreFreshness.js). ANY failure degrades to an
// empty player map — the page then shows dashes and picking keeps working;
// failures are not cached, so the next page load retries.

import { getContest } from './contest.js';
import { fetchJSON, toStatLine, isZeroLine } from './sleeper.js';
import { fetchSleeperState } from './scoreLoader.js';
import { computePoints, opponentLabel } from '../core.js';

const SLEEPER = 'https://api.sleeper.app';
const CACHE_MS = 5 * 60 * 1000;
const PROJ_POSITIONS = ['QB', 'RB', 'WR', 'TE'].map((p) => `position[]=${p}`).join('&');

let stateCache = { at: 0, value: null };
async function getStateCached() {
	const now = Date.now();
	if (stateCache.value && now - stateCache.at < CACHE_MS) return stateCache.value;
	const value = await fetchSleeperState();
	stateCache = { at: now, value };
	return value;
}

// weekKey -> { at, games: [{home, away}], projBySleeperId: Map<string, number|null> }
const weekCache = new Map();

async function loadWeek(seasonType, season, week) {
	const key = `${seasonType}/${season}/${week}`;
	const hit = weekCache.get(key);
	if (hit && Date.now() - hit.at < CACHE_MS) return hit;
	const [projections, schedule] = await Promise.all([
		fetchJSON(`${SLEEPER}/projections/nfl/${season}/${week}?season_type=${seasonType}&${PROJ_POSITIONS}&order_by=pts_ppr`),
		fetchJSON(`${SLEEPER}/schedule/nfl/${seasonType}/${season}`)
	]);
	const games = (Array.isArray(schedule) ? schedule : [])
		.filter((g) => Number(g.week) === Number(week))
		.map((g) => ({ home: g.home, away: g.away }));
	const projBySleeperId = new Map();
	for (const entry of Array.isArray(projections) ? projections : []) {
		if (!entry?.player_id || !entry.stats) continue;
		const line = toStatLine(entry.stats);
		// A zero projected line means Sleeper doesn't project him to record
		// anything (deep backup / not expected to play) — treat as no
		// projection so the page shows a dash rather than a misleading 0.
		projBySleeperId.set(String(entry.player_id), isZeroLine(line) ? null : computePoints(line));
	}
	const data = { at: Date.now(), games, projBySleeperId };
	weekCache.set(key, data);
	return data;
}

/**
 * Matchup display data for one round.
 * @returns {Promise<{round:string, week:number|null,
 *   players:Object<string,{opponent:string, projPts:number|null}>}>}
 * Never throws: on any failure `players` is empty (the page shows dashes).
 * Rounds with no mapped week (demo contest, unused SB in shadow) return
 * week:null and no players.
 */
export async function getRoundMatchups(round) {
	const contest = await getContest();
	const m = contest.roundWeeks?.[round];
	if (!m) return { round, week: null, players: {} };
	try {
		const state = await getStateCached();
		const { games, projBySleeperId } = await loadWeek(m.seasonType, state.season, m.nflWeek);
		const players = {};
		for (const p of contest.players || []) {
			const opponent = opponentLabel(p.team, games);
			players[p.id] = {
				opponent,
				// No game → no projection, whatever the feed says.
				projPts: opponent === 'Bye' || !p.sleeperId ? null : (projBySleeperId.get(String(p.sleeperId)) ?? null)
			};
		}
		return { round, week: m.nflWeek, players };
	} catch (e) {
		console.error(`[matchups] failed to load week data for round ${round}; page will show dashes:`, e);
		return { round, week: m.nflWeek, players: {} };
	}
}
