<script>
  import {onMount} from 'svelte';
  import {request,post,statuses} from './api';
  let data, busy=false, error='';
  async function load(path,body){
    busy=true;
    error='';
    try{
      if(path)await post('manage/'+path,body);
      data=await request('/rewards/manage');
    }catch(e){error=e.message;}
    finally{busy=false;}
  }
  onMount(()=>{load();});
  function handle(id,status,source){
    let reference;
    if(status==='delivered'){
      reference=prompt('Хүргэлт хийгдсэн бол баталгаажуулах дугаараа оруулна уу.');
      if(!reference)return;
    }
    if(status==='refunded'&&!confirm(source==='wheel'?'Тасалбар буцаах уу?':'Хүргэлт хийгдээгүйг шалгасан уу? Оноо буцаах уу?'))return;
    load('request',{id,status,reference});
  }
</script>
<div class="between"><h1>Удирдлага</h1><a href="/admin">Админ самбар</a></div>
{#if error}<p class="notice">{error} <a href="/admin-login">Админаар нэвтрэх</a></p>{/if}
{#if data}
  <section class="panel">
    <div class="between"><h2>Robux хүсэлт</h2><button class="soft" disabled={busy} on:click={()=>load()}>Шинэчлэх</button></div>
    <p>Хүсэлтийг хариуцаж авсны дараа зөвшөөрөгдсөн сувгаар хүргэлт хийж, баталгаажуулах дугаарыг бүртгэнэ. Энэ хуудас Robux илгээхгүй.</p>
    {#each data.requests as r}
      <div class="between line">
        <div><b>#{r.id} · @{r.username} ({r.roblox_id})</b><br>{r.robux} Robux · {r.source==='wheel'?'Хүрд · 1 тасалбар':r.cost+' оноо'} · {statuses[r.status]}</div>
        {#if r.status==='pending'}
          <button class="primary" disabled={busy} on:click={()=>handle(r.id,'processing')}>Хариуцах</button>
        {:else if r.admin_id===data.admin}
          <button class="primary" disabled={busy} on:click={()=>handle(r.id,'delivered')}>Хүргэлт бүртгэх</button>
          <button class="soft" disabled={busy} on:click={()=>handle(r.id,'refunded',r.source)}>{r.source==='wheel'?'Тасалбар буцаах':'Оноо буцаах'}</button>
        {:else}Админ #{r.admin_id}{/if}
      </div>
    {:else}<p>Хүсэлт алга.</p>{/each}
  </section>
  <section class="panel">
    <h2>Борлуулагчид</h2>
    {#each data.vendors as v}
      <div class="between line">
        <div><b>@{v.username} ({v.roblox_id})</b><br>{statuses[v.vendor]}</div>
        {#if data.owner}
          {#each ['approved','blocked'].filter(s=>s!==v.vendor) as status}
            <button class="soft" disabled={busy} on:click={()=>load('vendor',{id:v.id,status})}>{status==='approved'?'Эрх олгох':'Эрх хаах'}</button>
          {/each}
        {/if}
      </div>
    {:else}<p>Хүсэлт алга.</p>{/each}
  </section>
{/if}
