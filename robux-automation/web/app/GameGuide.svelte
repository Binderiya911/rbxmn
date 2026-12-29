<!-- The game steps and the admin offer on /app. The order form is plain JS, so
     it asks for them with a `game-guide` event. `detail.problems` is what a game
     still lacks; `detail.reason` or `detail.admin` goes straight to the offer; `detail.payAdmin`
     places the order that an admin will set up; `detail.proceed` goes on once
     the steps have been checked. -->
<script lang="ts">
	import GameSteps from '../shared/GameSteps.svelte';
	import AdminSetup from '../shared/AdminSetup.svelte';
	import type { Problem } from '../shared/game-steps';
	import { signInHere } from '../../public/js/storefront/oauth.js';

	type Detail = { problems?: Problem[]; universeId?: string; reason?: string; admin?: boolean; proceed?: (universeId: string) => void; payAdmin?: () => Promise<unknown> };
	let view = $state<'steps' | 'admin' | null>(null);
	let detail = $state.raw<Detail | null>(null);

	function show(event: Event) {
		detail = (event as CustomEvent<Detail>).detail;
		view = detail.admin || detail.reason ? 'admin' : 'steps';
	}
	const close = (mine: 'steps' | 'admin') => { if (view === mine) view = null; };
</script>

<svelte:window on:game-guide={show} />
<GameSteps
	open={view === 'steps'}
	problems={detail?.problems || []}
	universeId={detail?.universeId || ''}
	proceed={(universeId) => { view = null; detail?.proceed?.(universeId); }}
	choose={() => signInHere('/app#buy', { guided: true })}
	askAdmin={detail?.payAdmin && (() => (view = 'admin'))}
	close={() => close('steps')}
/>
<AdminSetup
	open={view === 'admin'}
	reason={detail?.reason || null}
	choose={async () => { await detail?.payAdmin?.(); view = null; }}
	close={() => close('admin')}
/>
