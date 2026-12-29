<!-- Signed out, with an amount chosen: one button to buy, then the two ways to
     do it. An admin delivers to a username they type, or they sign in with
     Roblox and do it themselves. Roblox signs in nobody under 13. -->
<script lang="ts">
	import { slide } from 'svelte/transition';
	import { ADMIN_REPLY } from '../../../public/js/storefront/order-status-view.js';
	import { checkout } from './store.svelte';

	let open = $state(Boolean(checkout.guestName));
	let name = $state(checkout.guestName);
	let busy = $state<'' | 'admin' | 'roblox'>('');
	let adminError = $state('');
	let signInError = $state('');

	async function order(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = 'admin';
		adminError = '';
		try {
			await checkout.payAsGuest(name.trim());
		} catch (e) {
			// Once there is an order, its own screen is showing instead of this.
			if (checkout.order) checkout.orderError = (e as Error).message;
			else adminError = (e as Error).message;
		} finally {
			busy = '';
		}
	}

	async function signIn() {
		if (busy) return;
		busy = 'roblox';
		signInError = '';
		try {
			if (!await checkout.signIn()) busy = '';
		} catch (e) {
			signInError = (e as Error).message;
			busy = '';
		}
	}
</script>

<!-- Back from Roblox with the browser's Back button. -->
<svelte:window onpageshow={(event) => { if (event.persisted) busy = ''; }} />

{#if !open}
	<button type="button" class="lp-cta lp-buy" onclick={() => (open = true)}>Худалдан авах, үргэлжлүүлэх</button>
{:else}
	<div class="lp-ways" transition:slide={{ duration: 220 }}>
		<form class="lp-way" onsubmit={order}>
			<div class="lp-method-head"><strong>{checkout.fruit ? 'Нэрээ бичээд захиалах' : 'Админаар цэнэглүүлэх'}</strong><span class="lp-method-tag">Нэвтрэх шаардлагагүй</span></div>
			{#if checkout.contactUrl && checkout.gateway}
				<label for="guest-name">Roblox username (@-тэй нэр)</label>
				<input id="guest-name" class="lp-input" type="text" bind:value={name} placeholder="Жишээ нь Builderman" maxlength="21" required
					autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="guest-note" disabled={Boolean(busy)} />
				<p id="guest-note" class="lp-way-wait"><span aria-hidden="true">⚠️</span> Төлсний дараа кодоо Facebook хуудсанд илгээнэ. {ADMIN_REPLY}</p>
				{#if adminError}<p class="lp-note is-error" role="alert">{adminError}</p>{/if}
				<button type="submit" class="lp-cta" disabled={Boolean(busy) || !name.trim()}>{busy === 'admin' ? 'Шалгаж байна…' : 'Үргэлжлүүлэх'}</button>
			{:else}
				<p class="lp-note is-error">Одоогоор боломжгүй байна. <button type="button" class="lp-link" onclick={() => checkout.loadContact()}>Дахин шалгах</button></p>
			{/if}
		</form>
		<div class="lp-way">
			<div class="lp-method-head"><strong>{checkout.fruit ? 'Roblox-оор нэвтэрч захиалах' : 'Өөрөө автоматаар цэнэглэх'}</strong><span class="lp-method-tag">13+</span></div>
			<p>{checkout.fruit ? 'Захиалгаа аккаунтдаа хадгална.' : 'Roblox аккаунтаа холбож, цэнэглэлтээ өөрөө хийнэ.'} 13-аас доош насны аккаунтыг Roblox нэвтрүүлдэггүй.</p>
			<button type="button" class="lp-ghost lp-wide" onclick={signIn} disabled={Boolean(busy)}>{busy === 'roblox' ? 'Roblox руу шилжиж байна…' : 'Roblox аккаунтаа холбох'}</button>
			<p class="lp-fine">Нууц үг шаардахгүй — Roblox-ийн албан ёсны нэвтрэлт.</p>
			{#if signInError}<p class="lp-note is-error" role="alert">{signInError}</p>{/if}
		</div>
	</div>
{/if}
