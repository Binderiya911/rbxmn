<!-- «Энгийн цэнэглэлт» needs a game of the buyer's own. Opened when they go to
     buy without one shared with us, or when the shared one is not ready. -->
<script lang="ts">
	import GameSteps from '../../shared/GameSteps.svelte';
	import { checkout } from './store.svelte';

	const prompt = $derived(checkout.gamePrompt);
</script>

<GameSteps
	open={Boolean(prompt)}
	message={prompt?.kind === 'setup' ? prompt.message : null}
	choose={() => checkout.signIn()}
	close={() => (checkout.gamePrompt = null)}
/>
