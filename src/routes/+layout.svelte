<script>
	import { page } from '$app/stores';
	import { onMount } from 'svelte';
	import '../app.css';
	import { statusStripState } from '$lib/core.js';
	$: path = $page.url.pathname;

	let mode = 'demo';
	let pool = null;
	onMount(async () => {
		try {
			const res = await fetch('/api/pool');
			const d = await res.json();
			if (d.mode) mode = d.mode;
			if (res.ok) pool = d;
		} catch { /* keep demo banner; status strip stays hidden */ }
	});

	// Lock times in the strip are shown in Eastern Time, like the Rules page.
	const fmtET = (iso) =>
		iso
			? new Date(iso).toLocaleString('en-US', {
					timeZone: 'America/New_York',
					weekday: 'short',
					month: 'short',
					day: 'numeric',
					hour: 'numeric',
					minute: '2-digit'
				}) + ' ET'
			: 'TBD';

	// Status strip: the current round + its 2x lock, or the all-locked state.
	// Round selection is statusStripState/defaultRoundId (src/lib/core.js) —
	// the same rule the 2x page uses to pick its default round.
	$: strip = pool
		? statusStripState(
				(pool.rounds || []).map((r) => r.id),
				pool.locks?.roundLocks,
				pool.teamsByRound,
				new Date().toISOString()
			)
		: null;
	$: stripRound = strip ? (pool.rounds || []).find((r) => r.id === strip.roundId) : null;
</script>

{#if mode === 'shadow'}
	<div class="demo-banner">SHADOW MODE — rehearsal field (Weeks 9–11). Real playoff field + locks arrive in January.</div>
{:else}
	<div class="demo-banner">DEMO — January 2026 field. Real field, scoring and locks get set in January.</div>
{/if}
<header class="topbar">
	<a class="brand" href="/">🏈 Playoff Challenge</a>
	<nav>
		<a href="/" class:active={path === '/'}>Leaderboard</a>
		<a href="/enter" class:active={path === '/enter'}>Enter</a>
		<a href="/doubler" class:active={path === '/doubler'}>2x Pick</a>
		<a href="/admin" class:active={path === '/admin'}>Rules</a>
	</nav>
</header>
{#if strip && stripRound}
	<div class="status-strip">
		{#if strip.kind === 'locked'}
			All rounds locked — final standings · {stripRound.label} locked {fmtET(strip.lock)}
		{:else}
			Round: {stripRound.label} — 2x lock {fmtET(strip.lock)}
		{/if}
	</div>
{/if}
<main>
	<slot />
</main>
