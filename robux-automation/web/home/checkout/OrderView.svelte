<!-- After «Төлөх»: the order code, what is owed, and a live track until the
     Robux land. -->
<script lang="ts">
	import { checkout, statusView } from './store.svelte';
	import { formatMnt, formatNumber } from '../../../public/js/common/format.js';
	import { ADMIN_REPLY, canCancel, canRequestRefund, SENDING_TEXT } from '../../../public/js/storefront/order-status-view.js';
	import { vipView } from '../../../public/js/common/vip.js';
	import { fruitContact } from '../../../public/js/common/shop.mjs';
	import { ART } from '../art';

	const STAGES = ['Захиалга', 'Төлбөр', 'Хүргэлт', 'Дууссан'];
	const NAMES = { fruit: 'Blox Fruits · Оператор хүргэнэ', group: 'VIP · Шууд цэнэглэлт', robux_send: 'Админтай холбогдож шууд цэнэглэх', gamepass: 'Энгийн цэнэглэлт', manual: 'Админ тохируулж өгнө' } as const;
	const PAYABLE = ['awaiting_payment', 'payment_rejected'];
	// Paid, not yet delivered: an admin-delivered order needs its code sent to us.
	const PAID = ['payment_approved', 'fulfillment_pending', 'fulfillment_processing'];

	let busy = $state(false);
	let error = $state('');
	let copied = $state(false);
	let confirmId = $state<number | null>(null);
	let cancelId = $state<number | null>(null);

	const order = $derived(checkout.order!);
	const view = $derived(statusView(order.status, order.method, order.completedAt, order.refundRequestedAt));
	const done = $derived(order.status === 'completed');
	// statusView: 2 awaiting payment, 3 checking, 4 approved/delivering, 5 done.
	const stage = $derived((view.step || 2) <= 3 ? 2 : Math.min(4, view.step - 1));
	const pendingWait = $derived(order.method === 'gamepass' && done);
	const refund = $derived(order.status.startsWith('refund'));
	const cancelled = $derived(order.status === 'cancelled');
	const failed = $derived(order.status === 'payment_rejected' || order.status === 'failed');
	const art = $derived(pendingWait ? ART.pending : done ? ART.success : failed ? ART.error : ART.waiting);
	const moving = $derived(!done && !failed && !refund && (checkout.live || PAID.includes(order.status)));
	const fruit = $derived(order.method === 'fruit');
	const contactAdmin = $derived((fruit || ['robux_send', 'manual'].includes(order.method)) && PAID.includes(order.status));
	// Asked once the money is in, not before it: see groupGateBeforePayment.
	const groupStep = $derived(order.method === 'gamepass' && (done || PAID.includes(order.status)));
	const vip = $derived(checkout.vip);
	const facebook = $derived(fruit ? fruitContact : checkout.contactUrl);

	async function requestRefund() {
		if (busy || confirmId !== order.id) return;
		busy = true;
		error = '';
		try {
			await checkout.requestRefund(order);
		} catch (e) {
			error = (e as Error).message;
			await checkout.refreshOrder();
		} finally {
			confirmId = null;
			busy = false;
		}
	}

	async function cancel() {
		if (busy || cancelId !== order.id) return;
		busy = true;
		error = '';
		try {
			await checkout.cancelOrder(order);
		} catch (e) {
			error = (e as Error).message;
			await checkout.refreshOrder();
		} finally {
			cancelId = null;
			busy = false;
		}
	}

	async function pay() {
		busy = true;
		error = '';
		try {
			await checkout.openPayment();
		} catch (e) {
			error = (e as Error).message;
		} finally {
			busy = false;
		}
	}

	async function copy() {
		try {
			await navigator.clipboard.writeText(order.reference);
			copied = true;
			setTimeout(() => (copied = false), 1500);
		} catch {
			/* the code is on screen anyway */
		}
	}
</script>

<div class="lp-order">
	<div class="lp-order-head" class:is-fresh={checkout.justCompleted} class:is-ok={done || pendingWait} class:is-bad={failed}>
		<img class="lp-order-art" src={art} alt="" width="1086" height="1448" />
		<div>
			<span class="lp-big">{#if fruit}<small>{order.productName}</small>{:else}{formatNumber(order.robux)} <small>Robux</small>{/if}</span>
			<span class="lp-pill">{checkout.guest && order.method === 'manual' ? 'Админ цэнэглэнэ' : NAMES[order.method]}</span>
		</div>
	</div>

	{#if !refund && !cancelled}
	<ol class="lp-track" class:is-fresh={checkout.justCompleted} aria-label="Захиалгын явц" tabindex="-1">
		{#each STAGES as label, index}
			{@const n = index + 1}
			<li class:is-done={done || n < stage} class:is-active={!done && n === stage} class:is-next={moving && n === stage + 1}>
				<span aria-hidden="true">{done || n < stage ? '✓' : n}</span>{pendingWait && n === 4 ? 'Pending' : label}
			</li>
		{/each}
	</ol>
	{/if}

	<div class="lp-status" class:is-ok={done || pendingWait} class:is-bad={failed} role="status" aria-live="polite">
		<strong>{#if checkout.live}<span class="lp-spinner" aria-hidden="true"></span>{/if}{checkout.confirmingPayment ? 'Төлбөрийг шалгаж байна' : checkout.live ? SENDING_TEXT.label : view.label}</strong>
		<p>
			{#if checkout.confirmingPayment}
				Төлбөрийн хариу хүлээж байна. Дахин төлөх шаардлагагүй, энэ хуудас өөрөө шинэчлэгдэнэ.
			{:else if checkout.live}
				{SENDING_TEXT.note}
			{:else if order.status === 'payment_rejected'}
				{order.rejectionReason ? `Төлбөр татгалзсан: ${order.rejectionReason}.` : 'Төлбөр татгалзсан.'} Дахин төлнө үү.
			{:else if order.status === 'awaiting_payment'}
				QPay QR код уншуулж эсвэл банкны аппаар төлнө. Мөнгө суутгагдсан бол дахин төлөхгүйгээр төлөвөө шалгаарай.
			{:else}
				{fruit && contactAdmin ? 'Таны захиалга операторт очлоо.' : view.note || ''}
			{/if}
		</p>
		{#if checkout.live}<span class="lp-progress" aria-hidden="true"></span>{/if}
	</div>

	{#if pendingWait}
		<a href="https://www.roblox.com/transactions" target="_blank" rel="noopener noreferrer">Pending Robux шалгах</a>
	{/if}
	{#if groupStep && vip?.isMember}
		{@const v = vipView(vip)}
		<div class="lp-status is-ok lp-group" role="status">
			<strong>✓ Та манай группд нэгдсэн байна</strong>
			{#if v.tone !== 'blocked'}<p>{v.title} {v.text}</p>{/if}
		</div>
	{:else if groupStep && vip}
		<div class="lp-status lp-group">
			<span class="lp-pill">Дараагийн алхам</span>
			<strong>Манай Roblox группд нэгдээрэй</strong>
			<p><b>@{checkout.username}</b> аккаунтаар <b>Join</b> дарна уу. VIP эрхийн {vip.requiredDays ?? 14} хоног яг нэгдсэн мөчөөс тоологдоно. Дараа нь цэнэглэлтээ 5 хоног хүлээхгүй, шууд авна.</p>
			{#if checkout.watchingJoin && !checkout.confirmingJoin}
				<p class="lp-join-wait" role="status"><span class="lp-spinner" aria-hidden="true"></span> Таныг группд нэгдэхийг хүлээж байна…</p>
			{/if}
			{#if checkout.groupError && !checkout.confirmingJoin}<p class="lp-note is-error" role="alert">{checkout.groupError}</p>{/if}
			<button type="button" class="lp-cta" onclick={() => checkout.joinGroup()}>{checkout.watchingJoin ? 'Группийн хуудсыг дахин нээх' : 'Группд нэгдэх'}</button>
			<button type="button" class="lp-ghost lp-wide" disabled={checkout.confirmingJoin} onclick={() => checkout.checkGroup()}>{checkout.confirmingJoin ? 'Шалгаж байна…' : 'Нэгдсэн, шалгах'}</button>
		</div>
	{:else if groupStep && checkout.vipState === 'error'}
		<button type="button" class="lp-link" disabled={checkout.confirmingJoin} onclick={() => checkout.checkGroup()}>Группийн гишүүнчлэлээ шалгах</button>
	{/if}
	{#if done && !fruit && !checkout.guest && !['group', 'gamepass'].includes(order.method)}
		<p class="lp-note">Манай Roblox группт 14 хоног гишүүн байхад VIP эрх нээгдэнэ. Дараагийн цэнэглэлтээ админд бичихгүйгээр шууд авна.</p>
	{/if}
	<dl class="lp-receipt">
		<div><dt>Хүлээн авагч</dt><dd>@{checkout.username}</dd></div>
		<div><dt>{order.status === 'refunded' ? 'Буцаасан дүн' : done || refund || PAID.includes(order.status) ? "Төлсөн дүн" : "Төлөх дүн"}</dt><dd>{formatMnt(order.amountMnt)}</dd></div>
		<div>
			<dt>Захиалгын ID</dt>
			<dd><button type="button" class="lp-code" onclick={copy} aria-label="Код хуулах">{order.reference}<span>{copied ? '✓' : '⧉'}</span></button></dd>
		</div>
	</dl>

	{#if checkout.guest && !view.terminal}
		<p class="lp-note">Та нэвтрээгүй тул захиалга зөвхөн энэ хөтөч дээр харагдана. Захиалгын ID-гаа хадгалаарай.</p>
	{/if}

	{#if contactAdmin}
		<div class="lp-status is-ok lp-contact">
			<strong>✓ Төлбөр амжилттай</strong>
			<p>Захиалгын ID-гаа хуулаад манай Facebook хуудсанд зурвасаар илгээнэ үү. {fruit ? 'Оператор ' + order.productName + ' жимсийг хүргэнэ.' : order.method === 'manual' && checkout.guest ? 'Админ таны аккаунтыг цэнэглэнэ. ' + ADMIN_REPLY : order.method === 'manual' ? 'Админ тоглоом, Game Pass-ийг тань тохируулна. ' + ADMIN_REPLY : 'Админ шалгаад Robux-ыг тань шууд илгээнэ.'}</p>
			<button type="button" class="lp-ghost lp-wide" onclick={copy}>{copied ? '✓ Хуулсан' : `ID хуулах · ${order.reference}`}</button>
			{#if facebook}
				<a class="lp-cta" href={facebook} target="_blank" rel="noopener noreferrer">Facebook хуудас руу очих</a>
			{/if}
		</div>
	{/if}

	{#if !checkout.statusError && canRequestRefund(order.status, order.method, order.reference)}
		{#if confirmId === order.id}
			<div class="lp-status" role="group" aria-label="Буцаалтын хүсэлт">
				<strong>{formatMnt(order.amountMnt)} буцаах хүсэлт илгээх үү?</strong>
				<p>Хүсэлт илгээвэл хүргэлт зогсоно. Оператор Game Pass аль хэдийн зарагдсан эсэхийг шалгана. Зарагдсан бол төлбөр буцаахгүй.</p>
				<button type="button" class="lp-ghost lp-wide" disabled={busy} onclick={requestRefund}>{busy ? 'Илгээж байна…' : 'Хүсэлт илгээх'}</button>
				<button type="button" class="lp-link" disabled={busy} onclick={()=>confirmId=null}>Болих</button>
			</div>
		{:else}
			<button type="button" class="lp-link" onclick={()=>confirmId=order.id}>Буцаалт хүсэх</button>
		{/if}
	{/if}
	{#if checkout.confirmingPayment}
		<button type="button" class="lp-link" onclick={() => (checkout.confirmingPayment = false)}>Төлбөр төлөөгүй бол энд дарна уу</button>
	{:else if !view.terminal && !checkout.live}
		<button class="lp-ghost lp-wide" disabled={checkout.checkingOrder} onclick={()=>checkout.refreshOrder()}>
			{checkout.checkingOrder ? 'Шалгаж байна…' : 'Төлөв шинэчлэх'}
		</button>
		<small class="lp-channel">Төлөв автоматаар шинэчлэгдэнэ.</small>
	{/if}
	{#if checkout.statusError}<p class="lp-note is-error" role="alert">{checkout.statusError} <button type="button" class="lp-link" onclick={()=>location.reload()}>Хуудас шинэчлэх</button></p>{/if}
	{#if checkout.orderError}<p class="lp-note is-error" role="alert">{checkout.orderError}</p>{/if}
	{#if PAYABLE.includes(order.status) && !checkout.statusError && !checkout.confirmingPayment}
		<button type="button" class="lp-cta" onclick={pay} disabled={busy}>{busy ? 'Нээж байна…' : `Төлөх · ${formatMnt(order.amountMnt)}`}</button>
	{/if}
	{#if canCancel(order.status) && !checkout.confirmingPayment}
		{#if cancelId === order.id}
			<div class="lp-status" role="group" aria-label="Захиалга цуцлах">
				<strong>Захиалгаа цуцлах уу?</strong>
				<p>Банкны апп дээр нээлттэй QPay төлбөр байвал бүү төлөөрэй.</p>
				<button type="button" class="lp-ghost lp-wide" disabled={busy} onclick={cancel}>{busy ? 'Цуцалж байна…' : 'Тийм, цуцлах'}</button>
				<button type="button" class="lp-link" disabled={busy} onclick={() => (cancelId = null)}>Болих</button>
			</div>
		{:else}
			<button type="button" class="lp-link" disabled={busy} onclick={() => (cancelId = order.id)}>Захиалга цуцлах</button>
		{/if}
	{/if}
	{#if error}<p class="lp-note is-error" role="alert">{error}</p>{/if}

	{#if view.terminal}
		<button type="button" class="lp-ghost lp-wide" onclick={() => checkout.startOver()}>{fruit ? 'Дахин захиалах' : 'Энэ аккаунтаа дахин цэнэглэх'}</button>
		<button type="button" class="lp-link" disabled={checkout.switching} onclick={async()=>{try{if(checkout.guest) checkout.startOver(true); else await checkout.switchAccount();}catch(e){error=(e as Error).message;}}}>Өөр аккаунт цэнэглэх</button>
	{/if}
</div>
