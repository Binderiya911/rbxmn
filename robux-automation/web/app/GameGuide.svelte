<!-- The game steps and the admin offer on /app. The order form is plain JS, so
     it asks for them with a `game-guide` event. `detail.message` says what a
     game still lacks; `detail.failed` goes straight to the offer;
     `detail.payAdmin` places the order that an admin will set up. -->
<script lang="ts">
	import GameSteps from '../shared/GameSteps.svelte';
	import AdminSetup from '../shared/AdminSetup.svelte';
	import { signInHere } from '../../public/js/storefront/oauth.js';

	type Detail = { message?: string; failed?: boolean; payAdmin?: () => Promise<unknown> };
	let view = $state<'steps' | 'admin' | null>(null);
	let detail = $state.raw<Detail | null>(null);

	function show(event: Event) {
		detail = (event as CustomEvent<Detail>).detail;
		view = detail.failed ? 'admin' : 'steps';
	}
	const close = (mine: 'steps' | 'admin') => { if (view === mine) view = null; };
</script>

<svelte:window on:game-guide={show} />
<GameSteps
	open={view === 'steps'}
	message={detail?.message || null}
	choose={() => signInHere('/app#buy', { guided: true })}
	askAdmin={detail?.payAdmin && (() => (view = 'admin'))}
	close={() => close('steps')}
/>
<AdminSetup
	open={view === 'admin'}
	failed={Boolean(detail?.failed)}
	choose={async () => { await detail?.payAdmin?.(); view = null; }}
	close={() => close('admin')}
/>
