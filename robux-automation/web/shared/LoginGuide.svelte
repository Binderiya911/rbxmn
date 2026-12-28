<!-- What to press on Roblox's page, shown before this tab goes there. Answers
     the `login-guide` event from public/js/storefront/oauth.js. -->
<script lang="ts">
	import GameSteps from './GameSteps.svelte';

	type Request = { go: () => Promise<unknown>; cancel: () => void };
	let request = $state.raw<Request | null>(null);

	function show(event: Event) {
		event.preventDefault();
		request = (event as CustomEvent<Request>).detail;
	}

	function close() {
		request?.cancel();
		request = null;
	}
</script>

<svelte:window on:login-guide={show} />
<GameSteps login open={Boolean(request)} choose={async () => request?.go()} {close} />
