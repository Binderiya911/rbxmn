<script lang="ts">
	import { checkout } from './store.svelte';
	import { quoteRobux, tiers, shortcuts, maxRobux } from '../../../public/js/common/shop.mjs';
	import { formatMnt, formatNumber } from '../../../public/js/common/format.js';

	const quote = $derived(checkout.selected);
	const next = $derived(quote && tiers.find(t=>t.min > quote.robuxAmount));
	const better = $derived(next && quoteRobux(next.min, checkout.levelDiscount));
	let copyState = $state('');
	function enter(value:string) {
		copyState = '';
		checkout.enterAmount(value);
	}
	async function copyPrice() {
		if (!quote) return;
		try {
			await navigator.clipboard.writeText(formatNumber(quote.robuxAmount)+' Robux · '+formatMnt(quote.total));
			copyState = '✓ Хуулсан';
		} catch { copyState = 'Хуулж чадсангүй'; }
	}
</script>

<section class="lp-block calculator" aria-labelledby="amount-label">
	<label class="lp-label" id="amount-label" for="topup-quantity"><span>1</span>Хэдэн Robux авах вэ?</label>
	<div class="quantity">
		<span class="lp-rbx" aria-hidden="true"></span>
		<input id="topup-quantity" type="text" inputmode="numeric" autocomplete="off" placeholder="Жишээ нь 910"
			value={checkout.amount} disabled={checkout.paymentOpening} aria-describedby="amount-help"
			aria-invalid={Boolean(checkout.amount && !quote)} oninput={e=>enter(e.currentTarget.value)} />
		<strong>Robux</strong>
	</div>
	<small id="amount-help" class:invalid={checkout.amount && !quote}>
		{#if checkout.amount && !quote}
			{Number(checkout.amount.replaceAll(',',''))>maxRobux ? 'Дээд хэмжээ '+formatNumber(maxRobux)+' Robux.' : '100-аас доошгүй бүхэл тоо оруулна уу.'}
		{:else}100 Robux-оос эхлэн хүссэн хэмжээгээ оруулна уу.{/if}
	</small>
	<div class="shortcuts" role="group" aria-label="Хэмжээ сонгох">
		{#each shortcuts as n}
			<button class="lp-tile" class:is-picked={quote?.robuxAmount===n} aria-pressed={quote?.robuxAmount===n}
				disabled={checkout.paymentOpening} onclick={()=>enter(String(n))}>{formatNumber(n)}</button>
		{/each}
	</div>
	{#if quote}
		<div class="breakdown" aria-live="polite">
			<div>Үндсэн үнэ <b>{formatMnt(quote.priceMnt)}</b></div>
			<div>Хямдрал <b>{quote.discountPercent}% · {quote.unitPrice} ₮ / Robux</b></div>
			{#if checkout.levelDiscount}<div>Түвшний хямдрал <b>{checkout.levelDiscount}%</b></div>{/if}
			<div class="saving">Хэмнэлт <b>{formatMnt(quote.savings)}</b></div>
			{#if checkout.bonusFor(quote)}<div class="saving">Эвентийн бонус <b>+{formatNumber(checkout.bonusFor(quote))} Robux</b></div>{/if}
			<div class="sum"><b>Нийт төлөх дүн</b><strong>{formatMnt(quote.total)}</strong></div>
			<button class="lp-link" onclick={copyPrice}>{copyState || 'Үнэ хуулах'}</button>
		</div>
		{#if better && better.total < quote.total}
			<button class="deal" onclick={()=>enter(String(better.robuxAmount))}>
				{formatNumber(better.robuxAmount)} Robux сонговол {formatMnt(quote.total-better.total)}-өөр хямд</button>
		{/if}
	{:else}
		<div class="tiers">{#each tiers as t}<span>{formatNumber(t.min)}+<b>{t.discount ? '−'+t.discount+'%' : '30 ₮'}</b></span>{/each}</div>
	{/if}
</section>

<style>
	.calculator {grid-template-columns:minmax(0,1fr)}
	.calculator>* {min-width:0}
	.quantity {display:flex;gap:12px;align-items:center;padding:11px 16px;border:2px solid #c3d5fa;border-radius:16px;color:#245bc9;background:#f7faff}
	.quantity:focus-within {border-color:#306aff;box-shadow:0 0 0 4px #2f6bff19}
	.quantity input {font:inherit;font-size:1.28rem;font-weight:900;letter-spacing:-.025em;min-width:0;width:0;flex:1;border:0;background:none;outline:none;color:#162b55}
	.quantity input::placeholder {color:#788aa8;font-size:1rem;font-weight:700}
	.quantity .lp-rbx {width:23px;height:23px;flex-shrink:0}
	small {font-size:13px;color:#506486;margin-top:-5px}
	small.invalid {color:#b92d30}
	.shortcuts,.tiers {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
	.shortcuts button {min-height:42px;padding:5px 1px;place-items:center;border-radius:12px;font-size:.96rem;font-weight:900}
	.tiers,.breakdown {background:#f0f5ff;border-radius:16px;color:#465b80;font-weight:700;padding:12px 6px;font-size:13px}
	.tiers span {display:grid;text-align:center;gap:3px}
	.tiers b {color:#1d50bf;font-size:15px}
	.breakdown {padding:14px 16px;display:grid;gap:6px;font-size:14px;font-variant-numeric:tabular-nums}
	.breakdown div {display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px}
	@media(max-width:420px){.breakdown {padding:12px;font-size:13px}.shortcuts button {font-size:.85rem}}
	.saving {color:#087955}
	.sum {color:#132e60;border-top:1px solid #d4e2ff;margin-top:3px;padding-top:7px}
	.sum strong {color:#1651cf;font-weight:1000;font-size:1.45rem}
	.breakdown button {justify-self:end;font-size:13px}
	.deal {border:1px solid #9fdccb;background:#e3fbf3;color:#03644c;border-radius:12px;padding:12px;font-weight:850}
</style>
