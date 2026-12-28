<script>
  import {jsonBody} from '../../public/js/common/api.js';
  import {onMount} from 'svelte';
  import {request,post,statuses} from './api';
  import {openCheckout} from '../../public/js/storefront/online-pay.js';
  export let player, login, refresh;
  let cards=[], filter='', amount=100, busy=false, message='', available=false;
  async function run(task){
    if(busy)return;
    busy=true;
    message='';
    try{ await task(); }catch(e){message=e.message;}
    finally{busy=false;}
  }
  async function inventory(){
    const [list,methods]=await Promise.all([request('/rewards/vendor/cards'),request('/payments/methods')]);
    cards=list.giftCards;
    available=methods.available ?? methods.bonum;
  }
  onMount(()=>{if(player?.vendor==='approved')run(inventory);});
  async function buy(){
    const order=await post('vendor/cards',{robuxAmount:amount});
    filter='awaiting_payment';
    await inventory();
    message='Захиалга үүслээ. Үнийг шалгаад төлбөрөө төлнө үү.';
  }
  async function copy(code){
    await navigator.clipboard.writeText(code);
    message='Кодыг хууллаа.';
  }
</script>
<h1>Борлуулагч</h1>
{#if player?.vendor!=='approved'}
  <section class="panel">
    <h2>Бэлгийн код худалдах</h2>
    <p>Roblox хаягаараа нэвтэрч борлуулагчийн эрх хүсээрэй. Эрх нээгдсэний дараа бэлгийн карт худалдан авч, кодоо бусдад өгч болно.</p>
    {#if !player}<button class="primary" on:click={login}>Борлуулагчаар нэвтрэх</button>
    {:else if player.vendor==='none'}
      <button class="primary" disabled={busy} on:click={()=>run(async()=>{await post('apply');await refresh();})}>Эрх хүсэх</button>
    {:else}<b>{statuses[player.vendor]}</b>{/if}
  </section>
{:else}
  <section class="panel">
    <h2>Код захиалах</h2>
    <p>100–1,000 Robux сонгоод үнийг шалгана уу. Төлбөр баталгаажмагц нэг удаагийн код идэвхжинэ. Кодыг <a href="/app#gift">бэлгийн картын хэсэгт</a> ашиглана.</p>
    {#if !player.linked}<a href="/app#gift">Утасны дугаараа холбох</a>
    {:else if !available}<b>Онлайн төлбөр идэвхгүй байна.</b>
    {:else}
      <form class="row" on:submit|preventDefault={()=>run(buy)}>
        <input aria-label="Robux" type="number" min="100" max="1000" required bind:value={amount}>
        <b>Robux</b>
        <button class="primary" disabled={busy}>Захиалга үүсгэх</button>
      </form>
    {/if}
  </section>
  <div class="between">
    <h2>Миний кодууд · {cards.length}</h2>
    <button class="soft" disabled={busy} on:click={()=>run(inventory)}>Шинэчлэх</button>
  </div>
  <div class="row filters">
    {#each ['','awaiting_payment','approved','redeemed'] as value}
      <button class:active={filter===value} on:click={()=>filter=value}>{statuses[value]||'Бүгд'}</button>
    {/each}
  </div>
{/if}
{#if message}<p role="status" class="notice">{message}</p>{/if}
{#if player?.vendor==='approved'}
  <section class="panel">
    {#each cards.filter(c=>!filter||c.status===filter) as card}
      <div class="between line">
        <div><b>#{card.id} · {card.robuxAmount} Robux · {card.amountMnt.toLocaleString()} ₮</b><br>{statuses[card.status]}</div>
        {#if card.status==='approved'}
          <code>{card.code}</code><button class="soft" on:click={()=>run(()=>copy(card.code))}>Код хуулах</button>
        {:else if card.status==='awaiting_payment' && available}
          <button class="primary" disabled={busy} on:click={()=>run(()=>openCheckout('/rewards/vendor/'+card.id+'/pay',jsonBody('POST',{})))}>Төлөх</button>
        {/if}
      </div>
    {:else}<p>Карт алга.</p>{/each}
  </section>
{/if}
