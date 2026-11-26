import { json } from '@sveltejs/kit';
import { getRoundMatchups } from '$lib/server/matchups.js';
import { ROUND_IDS } from '$lib/config.js';

// GET /api/doubler/matchups?round=DIV
// Display-only data for the 2x page: for the round's mapped NFL week, each
// pool player's opponent ("vs PIT" / "@ NYJ" / "Bye") and projected points
// under THIS app's scoring (null → the page shows a dash). Public like
// /api/pool — no entrant data involved. Never fails the pick flow:
// getRoundMatchups degrades to an empty player map when Sleeper is down.
export async function GET({ url }) {
	const round = url.searchParams.get('round') || '';
	if (!ROUND_IDS.includes(round)) {
		return json({ error: `Unknown round: ${round}` }, { status: 400 });
	}
	return json(await getRoundMatchups(round));
}
