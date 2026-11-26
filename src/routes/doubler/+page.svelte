<script>
	import { onMount } from 'svelte';
	import { ROUNDS } from '$lib/config.js';
	import { defaultRoundId } from '$lib/core.js';

	let pool = null;
	let me = null;
	let myPicks = [];
	let doublers = {};
	let round = 'WC';
	let matchups = {};
	let matchupsFor = null;
	let msg = '';
	let error = '';
	let saving = false;

	onMount(async () => {
		try { me = JSON.parse(localStorage.getItem('pc_entrant') || 'null'); } catch { me = null; }
		const res = await fetch('/api/pool');
		pool = await res.json();
		// Open on the round that's actually current: the earliest round whose
		// lock hasn't passed yet (fallback until the pool arrives is WC).
		round = defaultRoundId((pool.rounds || ROUNDS).map((r) => r.id), pool?.locks?.roundLocks, new Date().toISOString()) || round;
		if (me) {
			const r = await fetch(`/api/roster?entrantId=${encodeURIComponent(me.id)}&pin=${encodeURIComponent(me.pin)}`);
			if (r.ok) {
				const d = await r.json();
				myPicks = d.picks || [];
				doublers = d.doublers || {};
			}
		}
	});

	$: byId = pool ? new Map(pool.players.map((p) => [p.id, p])) : new Map();
	$: rounds = pool?.rounds || ROUNDS;
	$: roundLabel = rounds.find((r) => r.id === round)?.label || round;
	$: aliveTeams = pool?.teamsByRound?.[round] || [];
	$: eligible = myPicks.map((id) => byId.get(id)).filter((p) => p && aliveTeams.includes(p.team));
	$: lockAt = pool?.locks?.roundLocks?.[round];
	$: roundLocked = lockAt ? new Date().toISOString() >= lockAt : false;
	$: current = doublers[round];

	// Label of the OTHER round in which this player is already the entrant's 2x
	// (each player can be doubled only once). Null when the player is still free.
	function usedElsewhere(playerId) {
		const r = Object.keys(doublers).find((k) => k !== round && doublers[k] === playerId);
		return r ? rounds.find((x) => x.id === r)?.label || r : null;
	}

	// Opponent + projection for the viewed round's week (display only).
	// Loaded per selected round; any failure leaves matchups empty and the
	// player buttons simply show a dash — picking is never affected.
	async function loadMatchups(r) {
		matchupsFor = r;
		matchups = {};
		try {
			const res = await fetch(`/api/doubler/matchups?round=${encodeURIComponent(r)}`);
			if (res.ok) {
				const d = await res.json();
				if (matchupsFor === r) matchups = d.players || {};
			}
		} catch { /* display-only data: keep dashes */ }
	}
	$: if (pool && round !== matchupsFor) loadMatchups(round);

	async function choose(playerId) {
		saving = true; msg = ''; error = '';
		const res = await fetch('/api/doubler', {
			method: 'POST', headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ entrantId: me.id, pin: me.pin, round, playerId })
		});
		const d = await res.json();
		saving = false;
		if (!res.ok) { error = d.error || 'Could not save 2x pick.'; return; }
		doublers = { ...doublers, [round]: playerId };
		msg = `2x pick saved for ${roundLabel} ✔`;
	}
</script>

<h1>2x Pick</h1>
<p class="muted">Each round, pick ONE player from your roster to score <strong>double</strong> that round. His team has to be playing that round. You can change it until the round locks. Each player can be doubled only <strong>once</strong> all playoffs — once you've used a player as your 2x in a round, he can't be doubled again in another round.</p>

{#if !pool}
	<p class="muted">Loading…</p>
{:else if !me}
	<div class="card"><p>You need to claim your name first — <a href="/enter">go to Enter</a>.</p></div>
{:else if myPicks.length === 0}
	<div class="card"><p>No roster saved yet — <a href="/enter">build your roster</a> first.</p></div>
{:else}
	<label for="round">Round</label>
	<select id="round" bind:value={round}>
		{#each rounds as r}<option value={r.id}>{r.label}</option>{/each}
	</select>
	<p class="muted small">
		{#if lockAt}Locks {new Date(lockAt).toLocaleString()}{#if roundLocked} — <span class="error">LOCKED</span>{/if}{/if}
		{#if current} · Current pick: <strong>{byId.get(current)?.name}</strong>{/if}
	</p>
	{#if error}<p class="error">{error}</p>{/if}
	{#if msg}<p class="success">{msg}</p>{/if}
	<div class="player-grid">
		{#each eligible as p}
			{@const usedIn = usedElsewhere(p.id)}
			{@const m = matchups[p.id]}
			<button class="player" class:selected={current === p.id} disabled={roundLocked || saving || !!usedIn} on:click={() => choose(p.id)}>
				<span class="pos">{p.position}</span> {p.name} <span class="muted">{p.team}</span>
				{#if current === p.id}<span class="badge">2x</span>{/if}
				<span class="matchup-line">{#if m}{m.opponent}{#if m.projPts != null} · proj {m.projPts.toFixed(1)}{/if}{:else}—{/if}</span>
				{#if usedIn}<span class="used-note">already doubled in {usedIn}</span>{/if}
			</button>
		{/each}
	</div>
	{#if eligible.length === 0}<p class="muted">None of your players' teams are playing this round.</p>{/if}
	<p class="muted small">Projections use this contest's scoring. Players on a bye show “Bye” with no projection — they can't score that round.</p>
{/if}

<style>
	.used-note { display: block; color: var(--muted); font-size: 12px; font-weight: 600; margin-top: 2px; }
	.matchup-line { display: block; color: var(--muted); font-size: 12px; margin-top: 2px; }
</style>
