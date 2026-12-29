<!-- "An admin can do it for you", at the start of «Энгийн цэнэглэлт»: before the
     game steps, so nobody has to fail at them to find it. Says how long the
     answer takes. /app has the same card in app.html; the styles are in base.css. -->
<script lang="ts">
	import { ADMIN_REPLY } from '../../public/js/storefront/order-status-view.js';

	let { ask, disabled = false }: { ask: () => void; disabled?: boolean } = $props();
</script>

<div class="admin-help">
	<p>
		<strong>Чадахгүй бол админ хийж өгнө</strong>
		<span><span aria-hidden="true">⚠️</span> {ADMIN_REPLY}</span>
	</p>
	<button type="button" onclick={ask} {disabled}>Админаар хийлгэх</button>
</div>
