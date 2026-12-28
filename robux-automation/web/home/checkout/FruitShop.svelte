<script lang="ts">
	import { checkout } from './store.svelte';
	import { fruits, quoteRobux, fruitFrame } from '../../../public/js/common/shop.mjs';
	import { formatMnt, formatNumber } from '../../../public/js/common/format.js';
	let search = $state('');
	let sort = $state('high');
	const shown = $derived(fruits.filter(f=>f.name.toLowerCase().includes(search.trim().toLowerCase()))
		.sort((a,b)=>sort==='name' ? a.name.localeCompare(b.name) : sort==='low' ? a.amount-b.amount : b.amount-a.amount));
</script>

{#snippet icon(index:number)}
	<svg focusable="false" viewBox={fruitFrame(index)} width="50" height="50" aria-hidden="true">
		<image href={index<20 ? '/img/fruits/collection-a.jpg' : '/img/fruits/collection-b.jpg'} width="1024" height="1536" />
	</svg>
{/snippet}

<section class="lp-block fruit-shop">
	<h3 class="lp-label"><span>1</span>Permanent Fruit сонгох</h3>
	<p>Сонгосон жимсийг тоглоом дотор хүргэнэ. Robux дансанд нэмэгдэхгүй.</p>
	{#if checkout.fruit}
		<div class="choice">
			{@render icon(checkout.fruit.index)}
			<div><strong>{checkout.fruit.title}</strong><small>{formatMnt(checkout.selected?.total)}</small></div>
			<button class="lp-link" disabled={checkout.paymentOpening} onclick={()=>checkout.chooseFruit('')}>Солих</button>
		</div>
	{:else}
		<div class="tools">
			<input type="search" placeholder="Жимс хайх" aria-label="Жимс хайх" bind:value={search} />
			<select aria-label="Эрэмбэлэх" bind:value={sort}>
				<option value="high">Үнэ буурахаар</option><option value="low">Үнэ өсөхөөр</option><option value="name">A–Z</option>
			</select>
		</div>
		<div class="catalog" aria-label="Permanent Fruits" role="group">
			{#each shown as f (f.id)}
				<button onclick={()=>checkout.chooseFruit(f.id)}>
					{@render icon(f.index)}
					<span><strong>{f.name}</strong><small>{formatNumber(f.amount)} Robux</small><b>{formatMnt(quoteRobux(f.amount).total)}</b></span>
				</button>
			{:else}<p>Ийм нэртэй жимс олдсонгүй.</p>{/each}
		</div>
		<small aria-live="polite">{shown.length} / {fruits.length} жимс · Robux нь үнэ тооцох хэмжээ.</small>
	{/if}
</section>

<style>
	.fruit-shop {container-type:inline-size}
	p,small {margin:0;font-size:13px;color:#485f84;font-weight:650;line-height:1.45}
	.tools,.choice {display:flex;gap:9px;align-items:center}
	input,select {padding:11px;border:1.5px solid #cfdef7;border-radius:13px;font:inherit;font-size:16px;background:#f7faff;color:#163668;min-width:0}
	input {flex:1;width:0}
	.catalog {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;max-height:375px;overflow:auto;padding:3px;scrollbar-width:thin;align-content:start}
	.catalog button,.choice {background:linear-gradient(125deg,#f0f6ff,#fff);border:1.5px solid #d2e1fa;border-radius:16px;display:flex;align-items:center;gap:10px;padding:10px;text-align:left;color:#102b59;transition:background .16s,border-color .16s,transform .16s}
	.catalog button:hover,.choice {background:#e5eeff;border-color:#6496ff}
	.catalog button:active {transform:scale(.97)}
	strong,small,b {display:block}
	strong {font-weight:950;font-size:1rem}
	.catalog small {font-size:12px}
	b {color:#1c56ce;font-size:15px;font-weight:900}
	svg {overflow:hidden;border-radius:12px;flex-shrink:0;background:#d4e8ff;box-shadow:0 3px 6px #11286632}
	.choice button {margin-left:auto}
	@container (max-width:380px) {
		.catalog button {gap:5px;flex-direction:column;text-align:center;padding:8px 2px}
		.catalog {max-height:388px}
	}
</style>
