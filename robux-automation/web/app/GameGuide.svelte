<!-- The game steps on /app. The order form is plain JS, so it asks for them
     with a `game-guide` event; `detail.message` says what a game still lacks. -->
<script lang="ts">
	import GameSteps from '../shared/GameSteps.svelte';
	import { signInHere } from '../../public/js/storefront/oauth.js';

	let open = $state(false);
	let message = $state<string | null>(null);

	function show(event: Event) {
		message = (event as CustomEvent<{ message?: string }>).detail?.message || null;
		open = true;
	}
</script>

<svelte:window on:game-guide={show} />
<GameSteps {open} {message} choose={() => signInHere('/app#buy')} close={() => (open = false)} />
