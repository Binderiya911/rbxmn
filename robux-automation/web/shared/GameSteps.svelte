<!-- The game instructions, one step per screen: swipe, use the arrows, or the
     arrow keys. Shared by the homepage checkout and /app.
     Icons: Lucide (lucide.dev, ISC licence). -->
<script lang="ts">
	import { tick } from 'svelte';
	import { request, jsonBody } from '../../public/js/common/api.js';
	import { SELECT_STEPS, CREATE_STEPS, stepFor, type Problem } from './game-steps';

	type Path = 'select' | 'create';
	let { open, login = false, problems = [], universeId = '', choose, proceed, askAdmin, close }: {
		open: boolean;
		/** On the way to sign in: only what to press on Roblox's page. */
		login?: boolean;
		/** What the server found missing, when it has already looked. */
		problems?: Problem[];
		/** The game they picked, when they have shared several. */
		universeId?: string;
		choose: () => Promise<unknown>;
		/** Everything is in place on this game: on to the payment. */
		proceed?: (universeId: string) => void;
		/** Offers to pay now and leave the setup to an admin. */
		askAdmin?: () => void;
		close: () => void;
	} = $props();

	// Making a game takes a while: come back to the step they stopped at.
	const PLACE_KEY = 'rbxmn:setup-step';
	const savedPlace = () => {
		try { return Math.min(Number(localStorage.getItem(PLACE_KEY)) || 0, CREATE_STEPS.length - 1); } catch { return 0; }
	};

	let dialog = $state<HTMLDialogElement | null>(null);
	let track = $state<HTMLElement | null>(null);
	let path = $state<Path>('select');
	let index = $state(0);
	let busy = $state(false);
	let error = $state('');
	let missing = $state.raw<Problem[]>([]);
	let friend = $state<string | null>(null);
	let bot = $state.raw<{ username: string; profileUrl: string } | null>(null);

	const steps = $derived(path === 'select' ? SELECT_STEPS : CREATE_STEPS);
	const last = $derived(index === steps.length - 1);
	/** They have a game with us already; it is the game that needs work. */
	const hasGame = $derived(missing.some((each) => stepFor(each)[0] === 'create') && !missing.some((each) => stepFor(each)[0] === 'select'));
	const named = (text: string) => text.replace('{bot}', bot?.username || 'Манай bot');

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			dialog.showModal();
			error = '';
			busy = false;
			missing = problems;
			const place = savedPlace();
			if (!login) look();
			if (login) show('select', 0);
			else if (problems.length) show(...stepFor(problems[0]));
			else if (place) show('create', place);
			else show('select', 0);
		}
		if (!open && dialog.open) dialog.close();
	});

	async function show(next: Path, step: number) {
		path = next;
		index = step;
		await tick();
		track?.scrollTo({ left: step * track.clientWidth, behavior: 'instant' });
		track?.focus({ preventScroll: true });
	}

	function go(step: number) {
		if (!track || step < 0 || step >= steps.length) return;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		track.scrollTo({ left: step * track.clientWidth, behavior: calm ? 'instant' : 'smooth' });
	}

	// The scroll position is the one truth, whichever way they moved.
	function moved() {
		if (!track?.clientWidth) return;
		index = Math.max(0, Math.min(steps.length - 1, Math.round(track.scrollLeft / track.clientWidth)));
		if (path !== 'create') return;
		try { localStorage.setItem(PLACE_KEY, String(last ? 0 : index)); } catch { /* they start from the first step */ }
	}

	function keys(event: KeyboardEvent) {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		event.preventDefault();
		go(index + (event.key === 'ArrowRight' ? 1 : -1));
	}

	const check = () => request('/gamepass/check', jsonBody('POST', { universeId: universeId || undefined }), 'Шалгаж чадсангүй. Дахин оролдоно уу.');

	// Quietly, whenever they come back from Roblox: the bot takes up their friend
	// request, and what they have just fixed stops being listed.
	let lookedAt = 0;
	async function look() {
		if (!open || login || busy || document.hidden || Date.now() - lookedAt < 4000) return;
		lookedAt = Date.now();
		try {
			const found = await check();
			bot = found.bot;
			friend = found.friend;
			if (!busy) missing = missing.filter((old) => found.problems.some((each: Problem) => each.id === old.id));
		} catch { /* the button says what is wrong when they press it */ }
	}

	/** The way on: only when everything is in place, or it says what is not. */
	async function finish() {
		busy = true;
		error = '';
		try {
			const found = await check();
			bot = found.bot;
			friend = found.friend;
			missing = found.problems;
			if (found.ready) proceed?.(found.universeId);
			else await show(...stepFor(missing[0]));
		} catch (e) {
			error = (e as Error).message;
		} finally {
			busy = false;
		}
	}

	async function toRoblox() {
		busy = true;
		error = '';
		try {
			await choose();
		} catch (e) {
			error = (e as Error).message;
			busy = false;
		}
	}
</script>

<!-- Back from Roblox with the browser's Back button: the page returns as it was left. -->
<svelte:window onpageshow={(event) => { if (event.persisted) busy = false; }} onfocus={look} />
<svelte:document onvisibilitychange={look} />

{#snippet icon(d: string)}
	<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path {d} /></svg>
{/snippet}

<dialog bind:this={dialog} class:has-message={missing.length > 0} onclose={close} onkeydown={keys} aria-labelledby="steps-title">
	<header>
		<h3 id="steps-title">{login ? 'Roblox дээр юу дарах вэ?' : path === 'create' ? 'Тоглоомоо бэлдэнэ үү' : 'Тоглоомоо сонгоно уу'}</h3>
		<button type="button" class="round" onclick={close} aria-label="Хаах">{@render icon('M18 6 6 18M6 6l12 12')}</button>
	</header>
	{#if missing.length}
		<div class="message" role="alert">
			<strong>{missing[0].title}</strong>
			<p>{missing[0].text}</p>
			{#if missing.length > 1}<p>Дараа нь: {missing.slice(1).map((each) => each.title).join(', ')}.</p>{/if}
		</div>
	{/if}

	{#if !login}<div class="paths" role="group" aria-label="Танд Roblox тоглоом бий юу?">
		<button type="button" aria-pressed={path === 'select'} onclick={() => show('select', 0)}>{hasGame ? 'Өөр тоглоом сонгох' : 'Тоглоом бий'}</button>
		<button type="button" aria-pressed={path === 'create'} onclick={() => show('create', path === 'create' ? index : savedPlace())}>{hasGame ? 'Тоглоомоо бэлдэх' : 'Тоглоом байхгүй'}</button>
	</div>{/if}

	{#key path}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="track" bind:this={track} onscroll={moved} tabindex="0" role="group" aria-label="Заавар">
			{#each steps as step, i (step.image)}
				<section aria-hidden={i !== index} inert={i !== index}>
					<div class="picture"><img src="/img/guide/{step.image}.webp" alt={step.alt} loading={Math.abs(i - index) < 2 ? 'eager' : 'lazy'} draggable="false" /></div>
					<h4><span>{i + 1}</span>{named(step.title)}</h4>
					<p>{step.text}</p>
					{#if step.bot && friend === 'yes'}<strong class="done">✓ Найз болсон</strong>
					{:else if step.bot && bot}<a href={bot.profileUrl} target="_blank" rel="noopener">{bot.username}-ийн профайл нээх</a>{/if}
					{#if step.link}<a href={step.link.href} target="_blank" rel="noopener">{step.link.label}</a>{/if}
				</section>
			{/each}
		</div>
	{/key}

	{#if login}<p class="aside">Тоглоом байхгүй бол шууд Continue дарна. VIP цэнэглэлт, Blox Fruits-д тоглоом хэрэггүй.</p>{/if}
	<footer>
	<nav aria-label="Алхам хооронд шилжих">
		<button type="button" class="round" disabled={index === 0} onclick={() => go(index - 1)} aria-label="Өмнөх алхам">{@render icon('m15 18-6-6 6-6')}</button>
		<div class="progress">
			<span aria-live="polite">{index + 1} / {steps.length}</span>
			<i aria-hidden="true"><b style:width="{((index + 1) / steps.length) * 100}%"></b></i>
		</div>
		<button type="button" class="round is-next" disabled={last} onclick={() => go(index + 1)} aria-label="Дараагийн алхам">{@render icon('m9 18 6-6-6-6')}</button>
	</nav>

	{#if path === 'select'}
		<button type="button" class="main" onclick={toRoblox} disabled={busy}>{busy ? 'Roblox руу шилжиж байна…' : login ? 'Roblox руу нэвтрэх' : 'Roblox дээр тоглоомоо сонгох'}</button>
	{:else}
		<button type="button" class="main" onclick={finish} disabled={busy}>{busy ? 'Шалгаж байна…' : 'Шалгаад үргэлжлүүлэх'}</button>
	{/if}
	</footer>
	{#if askAdmin}<button type="button" class="help" onclick={askAdmin}>Өөрөө хийж чадахгүй байна уу? Админаар хийлгэх</button>{/if}
	{#if error}<p class="message is-error" role="alert">{error}</p>{/if}
</dialog>

<style>
	dialog {
		box-sizing: border-box;
		width: min(460px, calc(100vw - 1.5rem));
		max-width: none;
		max-height: calc(100dvh - 1.5rem);
		margin: auto;
		padding: 1.1rem;
		border: 1px solid var(--lp-line, #dbe6ff);
		border-radius: 22px;
		background: #fff;
		color: var(--lp-ink, #1b2a4a);
		box-shadow: 0 40px 80px -30px rgba(31, 79, 216, 0.5);
		overflow-y: auto;
	}
	dialog[open] { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.8rem; }
	dialog::backdrop { background: rgba(27, 42, 74, 0.35); backdrop-filter: blur(4px); }
	button { margin: 0; border: 0; font: inherit; cursor: pointer; }
	button:disabled { cursor: default; }
	button:focus-visible, .track:focus-visible, a:focus-visible { outline: 3px solid var(--lp-line-strong, #b9ccff); outline-offset: 2px; }

	header { display: flex; align-items: center; justify-content: space-between; gap: 0.8rem; }
	h3 { margin: 0; font-size: 1.15rem; font-weight: 900; }
	.message { margin: 0; padding: 0.65rem 0.8rem; border-radius: 12px; background: var(--lp-orange-soft, #fff1e3); color: #8a4b0f; font-size: 0.86rem; font-weight: 700; line-height: 1.45; }

	.message strong { font-weight: 900; }
	.message p { margin: 0.2rem 0 0; }
	.done { display: inline-block; padding: 0.35rem 0; color: #147a4b; font-size: 0.9rem; font-weight: 850; }

	.aside { margin: 0; color: var(--lp-muted, #5f6f91); font-size: 0.86rem; font-weight: 600; line-height: 1.45; }

	.paths { display: grid; grid-template-columns: 1fr 1fr; gap: 0.25rem; padding: 0.25rem; border-radius: 14px; background: var(--lp-blue-soft, #e8efff); }
	.paths button { min-height: 44px; border-radius: 11px; background: none; color: var(--lp-ink, #1b2a4a); font-size: 0.92rem; font-weight: 800; }
	.paths button[aria-pressed='true'] { background: #fff; color: var(--lp-blue-deep, #1f4fd8); box-shadow: 0 4px 12px -6px rgba(31, 79, 216, 0.5); }

	.track { display: flex; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; scrollbar-width: none; border-radius: 14px; }
	.track::-webkit-scrollbar { display: none; }
	section { box-sizing: border-box; flex: 0 0 100%; min-width: 0; padding: 0 1px; scroll-snap-align: start; scroll-snap-stop: always; }
	.picture { position: relative; height: min(300px, 38dvh); border-radius: 14px; background: #17181c; overflow: hidden; }
	.has-message .picture { height: min(150px, 20dvh); }
	/* Always the whole picture: the marked button must never be cut off. */
	.picture img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
	h4 { display: flex; align-items: center; gap: 0.55rem; margin: 0.8rem 0 0.3rem; font-size: 1.02rem; font-weight: 900; line-height: 1.3; }
	h4 span { flex: none; display: grid; place-items: center; width: 1.7rem; height: 1.7rem; border-radius: 50%; background: var(--lp-blue, #2f6bff); color: #fff; font-size: 0.82rem; }
	section p { min-height: 4.2em; margin: 0; color: var(--lp-muted, #6a7a9c); font-size: 0.9rem; font-weight: 600; line-height: 1.5; }
	.has-message section p { min-height: 0; }
	section a { display: inline-block; padding: 0.35rem 0; color: #194fc8; font-size: 0.9rem; font-weight: 850; text-decoration: underline; text-underline-offset: 3px; }

	/* The way on stays in view however long the explanation above it is. */
	footer { position: sticky; bottom: -1.1rem; display: grid; gap: 0.7rem; padding: 0.3rem 0 0.6rem; background: #fff; }
	nav { display: flex; align-items: center; gap: 0.9rem; }
	.round { flex: none; display: grid; place-items: center; width: 48px; height: 48px; padding: 0; border-radius: 50%; background: var(--lp-blue-soft, #e8efff); color: var(--lp-blue-deep, #1f4fd8); }
	header .round { width: 44px; height: 44px; }
	.round.is-next { background: var(--lp-blue, #2f6bff); color: #fff; }
	.round:disabled { opacity: 0.35; }
	.progress { flex: 1; display: grid; gap: 0.4rem; text-align: center; font-size: 0.86rem; font-weight: 800; font-variant-numeric: tabular-nums; }
	.progress i { display: block; height: 6px; border-radius: 3px; background: var(--lp-blue-soft, #e8efff); overflow: hidden; }
	.progress b { display: block; height: 100%; border-radius: 3px; background: var(--lp-blue, #2f6bff); transition: width 0.2s ease; }

	.help { min-height: 44px; background: none; color: #194fc8; font-size: 0.9rem; font-weight: 800; text-decoration: underline; text-underline-offset: 3px; }
	.main { min-height: 52px; padding: 0.7rem 1rem; border-radius: 16px; background: var(--lp-blue, #2f6bff); color: #fff; font-size: 1rem; font-weight: 900; }
	.main:hover { background: var(--lp-blue-deep, #1f4fd8); }
	.main:disabled { background: #b9ccff; }
	@media (max-height: 640px) {
		dialog { padding: 0.8rem; }
		dialog[open] { gap: 0.55rem; }
		footer { bottom: -0.8rem; }
		.picture { height: max(130px, 26dvh); }
		section p { min-height: 0; }
	}
	@media (prefers-reduced-motion: reduce) { .progress b { transition: none; } }
</style>
