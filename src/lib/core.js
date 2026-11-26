// Pure contest logic — no I/O. Used by the API routes and by the unit tests.

import { POSITION_COUNTS, POSITIONS, ROSTER_SIZE, ROUND_IDS, SCORING, STAT_FIELDS } from './config.js';

/**
 * Validate a roster selection.
 * @param {string[]} picks player ids selected by the entrant
 * @param {Array<{id:string,name:string,team:string,position:string}>} pool full player pool
 * @returns {{ok:boolean, errors:string[]}}
 */
export function validateRoster(picks, pool) {
	const errors = [];
	if (!Array.isArray(picks)) return { ok: false, errors: ['Picks must be a list of player ids.'] };

	const byId = new Map(pool.map((p) => [p.id, p]));

	if (picks.length !== ROSTER_SIZE) {
		errors.push(`Roster must have exactly ${ROSTER_SIZE} players (got ${picks.length}).`);
	}
	if (new Set(picks).size !== picks.length) {
		errors.push('Roster contains a duplicate player.');
	}

	const teamCounts = {};
	const posCounts = Object.fromEntries(POSITIONS.map((p) => [p, 0]));

	for (const id of picks) {
		const player = byId.get(id);
		if (!player) {
			errors.push(`Unknown player: ${id}`);
			continue;
		}
		teamCounts[player.team] = (teamCounts[player.team] || 0) + 1;
		if (posCounts[player.position] !== undefined) posCounts[player.position] += 1;
	}

	for (const [team, n] of Object.entries(teamCounts)) {
		if (n > 1) errors.push(`More than one player from ${team} (${n}) — exactly one per team.`);
	}
	// 14 picks with ≤1 per team covers all 14 teams automatically when the pool has 14 teams.
	for (const pos of POSITIONS) {
		if (posCounts[pos] !== POSITION_COUNTS[pos]) {
			errors.push(`Need exactly ${POSITION_COUNTS[pos]} ${pos} (got ${posCounts[pos]}).`);
		}
	}

	return { ok: errors.length === 0, errors };
}

/**
 * The round the 2x page should open on: the earliest round whose lock is
 * still in the future — that's the round open for picking right now. A round
 * with no lock set counts as still open. If every round has locked, the last
 * round (so the page shows the most recent state rather than nothing).
 * Lock comparison is lexicographic on ISO strings, the same comparison the
 * save path and the pages already use (`now >= lock` means locked).
 * @param {string[]} roundIds round ids in contest order
 * @param {Object<string,string|null>} roundLocks round id -> lock ISO string
 * @param {string} nowIso current time as an ISO string
 * @returns {string|null} the default round id (null when there are no rounds)
 */
export function defaultRoundId(roundIds, roundLocks, nowIso) {
	if (!Array.isArray(roundIds) || roundIds.length === 0) return null;
	const now = nowIso || new Date().toISOString();
	for (const r of roundIds) {
		const lock = roundLocks?.[r];
		if (!lock || now < lock) return r;
	}
	return roundIds[roundIds.length - 1];
}

/**
 * State for the layout's status strip: which round the contest is on and
 * when it locks — or that every round has locked. Only rounds with teams
 * playing count as rounds of the contest (teamsByRound): a round with no
 * teams (the unused shadow SB, whose seed lock is a far-future placeholder)
 * must not read as "current". Which open round is current is decided by
 * defaultRoundId — this helper only adds the all-locked state on top of it.
 * @param {string[]} roundIds round ids in contest order
 * @param {Object<string,string|null>} roundLocks round id -> lock ISO string
 * @param {Object<string,string[]>} teamsByRound round id -> team abbrs playing
 * @param {string} nowIso current time as an ISO string
 * @returns {{kind:'open', roundId:string, lock:string|null} |
 *           {kind:'locked', roundId:string, lock:string|null} | null}
 *   null when no round is in play (strip hidden)
 */
export function statusStripState(roundIds, roundLocks, teamsByRound, nowIso) {
	const ids = (roundIds || []).filter(
		(id) => !teamsByRound || (teamsByRound[id] || []).length > 0
	);
	if (ids.length === 0) return null;
	const now = nowIso || new Date().toISOString();
	const allLocked = ids.every((id) => roundLocks?.[id] && now >= roundLocks[id]);
	if (allLocked) {
		const last = ids[ids.length - 1];
		return { kind: 'locked', roundId: last, lock: roundLocks?.[last] || null };
	}
	const current = defaultRoundId(ids, roundLocks, now);
	return { kind: 'open', roundId: current, lock: roundLocks?.[current] || null };
}

/**
 * Display label for a team's matchup in one week, from that week's games.
 * @param {string} team NFL team abbreviation
 * @param {Array<{home:string,away:string}>} games the week's games
 * @returns {string} "vs XXX" (home), "@ XXX" (away), or "Bye" (no game)
 */
export function opponentLabel(team, games) {
	for (const g of games || []) {
		if (g.home === team) return `vs ${g.away}`;
		if (g.away === team) return `@ ${g.home}`;
	}
	return 'Bye';
}

/**
 * Repeat-doubler rule (fixed: each player can be doubled only ONCE per entrant).
 * Given ONE entrant's doubler picks, returns the id of the OTHER round in which
 * `playerId` was already doubled, or null when doubling him in `round` is legal.
 * A pick in `round` itself never conflicts — re-saving/changing a round's pick
 * before its lock is always fine.
 * @param {Array<{round:string,playerId:string}>} picks the entrant's doubler picks
 * @param {string} round the round being saved
 * @param {string} playerId the player being doubled
 * @returns {string|null} conflicting round id, or null
 */
export function repeatDoubleConflict(picks, round, playerId) {
	const hit = (picks || []).find((d) => d.playerId === playerId && d.round !== round);
	return hit ? hit.round : null;
}

/**
 * Score one player's stat line for one round.
 * @param {Object} statLine fields: pass_yd, pass_td, pass_int, rush_yd, rush_td,
 *                          rec, rec_yd, rec_td, fum_lost, two_pt
 * @param {Object} [scoring] weights, defaults to full-PPR SCORING in config.js
 * @returns {number} fantasy points, rounded to 2 decimals
 */
export function computePoints(statLine = {}, scoring = SCORING) {
	let pts = 0;
	for (const [field, weightKey] of Object.entries(STAT_FIELDS)) {
		const v = Number(statLine?.[field]);
		if (Number.isFinite(v) && v !== 0) pts += v * (scoring[weightKey] ?? 0);
	}
	return Math.round(pts * 100) / 100;
}

/**
 * Build the leaderboard.
 * @param {Array<{id:string,name:string}>} entrants
 * @param {Object<string,string[]>} rosters entrantId -> player ids
 * @param {Array<{entrantId:string,round:string,playerId:string}>} doublerPicks
 * @param {Array<{playerId:string,round:string,points:number}>|Object<string,number>} playerScores
 *        array of score rows, or a map keyed `${playerId}|${round}` -> points
 * @param {string[]} [rounds] round ids to include (default all four)
 * @returns {Array<{entrantId,name,rounds:Object<string,number>,total:number,doublers:Object<string,string|null>}>}
 *          sorted by total desc (name asc breaks ties)
 */
export function computeLeaderboard(entrants, rosters, doublerPicks, playerScores, rounds = ROUND_IDS) {
	const scoreOf = (playerId, round) => {
		if (Array.isArray(playerScores)) {
			const row = playerScores.find((s) => s.playerId === playerId && s.round === round);
			return row ? Number(row.points) || 0 : 0;
		}
		const v = playerScores?.[`${playerId}|${round}`];
		return v == null ? 0 : Number(v) || 0;
	};

	const doublerOf = (entrantId, round) => {
		const pick = (doublerPicks || []).find((d) => d.entrantId === entrantId && d.round === round);
		return pick ? pick.playerId : null;
	};

	const rows = (entrants || []).map((e) => {
		const roster = rosters?.[e.id] || [];
		const roundPts = {};
		const doublers = {};
		let total = 0;
		for (const round of rounds) {
			let sum = 0;
			for (const pid of roster) sum += scoreOf(pid, round);
			const dbl = doublerOf(e.id, round);
			doublers[round] = dbl;
			// Doubled player contributes a second copy of his points for the round.
			if (dbl && roster.includes(dbl)) sum += scoreOf(dbl, round);
			roundPts[round] = Math.round(sum * 100) / 100;
			total += roundPts[round];
		}
		return { entrantId: e.id, name: e.name, rounds: roundPts, total: Math.round(total * 100) / 100, doublers };
	});

	rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
	return rows;
}
