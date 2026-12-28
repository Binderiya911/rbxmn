<!-- «Энгийн цэнэглэлт» needs a game of the buyer's own. Opened when they go to
     buy without one shared with us, or when the shared one is not ready. When
     they cannot get there, an admin does it for them after they pay. -->
<script lang="ts">
	import GameSteps from '../../shared/GameSteps.svelte';
	import AdminSetup from '../../shared/AdminSetup.svelte';
	import { checkout } from './store.svelte';

	let { pay }: { pay: () => void } = $props();

	const prompt = $derived(checkout.gamePrompt);
	const steps = $derived(prompt?.kind === 'select' || prompt?.kind === 'setup');
	// The two dialogs hand over to each other, so each only closes itself.
	const close = (mine: boolean) => { if (mine) checkout.gamePrompt = null; };
</script>

<GameSteps
	open={steps}
	problems={prompt?.kind === 'setup' ? prompt.problems : []}
	universeId={checkout.universeId}
	choose={() => checkout.signIn(true)}
	proceed={(universeId) => { checkout.useGame(universeId); pay(); }}
	askAdmin={checkout.contactUrl ? () => (checkout.gamePrompt = { kind: 'admin', reason: null }) : undefined}
	close={() => close(steps)}
/>
<AdminSetup
	open={prompt?.kind === 'admin'}
	reason={prompt?.kind === 'admin' ? prompt.reason : null}
	choose={() => checkout.payAdminSetup()}
	close={() => close(prompt?.kind === 'admin')}
/>
