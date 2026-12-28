<!-- «Энгийн цэнэглэлт» needs a game of the buyer's own. Opened when they pick
     it without one shared with us, or when the shared one is not ready. -->
<script lang="ts">
	import { checkout } from './store.svelte';

	let dialog = $state<HTMLDialogElement | null>(null);
	let busy = $state(false);
	let error = $state('');

	$effect(() => {
		if (!dialog) return;
		if (checkout.gamePrompt && !dialog.open) dialog.showModal();
		if (!checkout.gamePrompt && dialog.open) dialog.close();
	});

	async function chooseGame() {
		busy = true;
		error = '';
		try {
			await checkout.signIn();
		} catch (e) {
			error = (e as Error).message;
			busy = false;
		}
	}
</script>

<dialog class="lp-modal" bind:this={dialog} onclose={() => { checkout.gamePrompt = null; error = ''; }} aria-labelledby="game-title">
	{#if checkout.gamePrompt?.kind === 'setup'}
		<h3 id="game-title">Тоглоомоо бэлдэнэ үү</h3>
		<p>{checkout.gamePrompt.message}</p>
		<a class="lp-cta" href="/game-guide#publish" target="_blank" rel="noopener">Зурагтай заавар үзэх</a>
		<button type="button" class="lp-ghost lp-wide" onclick={() => (checkout.gamePrompt = null)}>Бэлэн болсон, буцах</button>
		<button type="button" class="lp-link" onclick={chooseGame} disabled={busy}>{busy ? 'Roblox руу шилжиж байна…' : 'Өөр тоглоом сонгох'}</button>
	{:else}
		<h3 id="game-title">Тоглоомоо сонгоно уу</h3>
		<p>Энгийн цэнэглэлтийн Robux таны өөрийн Roblox тоглоомоор дамжиж орно.</p>
		<ol class="lp-howto">
			<li>Доорх товчоор Roblox руу орж <b>Continue</b> дарна.</li>
			<li>Доош гүйлгээд тоглоомынхоо хажууд <b>Select</b> дарна.</li>
			<li>Хамгийн доор <b>Continue</b> дарна. Энд буцаж ирнэ.</li>
		</ol>
		<img class="lp-howto-img" src="/img/guide/select-game.webp" width="787" height="495" alt="Roblox-ийн хуудсан дээр тоглоомын хажуудах Select товч" />
		<button type="button" class="lp-cta" onclick={chooseGame} disabled={busy}>{busy ? 'Roblox руу шилжиж байна…' : 'Roblox дээр тоглоомоо сонгох'}</button>
		<a class="lp-ghost lp-wide" href="/game-guide#create" target="_blank" rel="noopener">Тоглоом байхгүй юу? Үүсгэх заавар</a>
		<button type="button" class="lp-link" onclick={() => (checkout.gamePrompt = null)}>Хаах</button>
	{/if}
	{#if error}<p class="lp-note is-error" role="alert">{error}</p>{/if}
</dialog>
