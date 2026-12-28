<script>
  import { onMount } from 'svelte';
  import { games } from '../../src/services/arcade.mjs';
  import { post, request, statuses } from './api';
  import Daily from './Daily.svelte';
  import Wheel from './Wheel.svelte';
  import RewardSymbols from './RewardSymbols.svelte';
  import CountUp from '../lib/svelte-bits/CountUp.svelte';
  import { parallax } from './parallax';
  import { PARTS,vehicle } from '../../src/services/coast.mjs';
  import Manage from './Manage.svelte';
  import Vendor from './Vendor.svelte';
  const pages = { games:'Тоглоом',shop:'Онооны дэлгүүр',vendor:'Борлуулагч' };
  const styles = {blue:'Тэнгэр', violet:'Нил ягаан', mint:'Ой мод', sunset:'Нар жаргах үе'};
  const reasons = {vehicle:'Машин',part:'Сэлбэг',spin:'Азын хүрд',login:'Өдрийн бэлэг',theme:'Өнгө',redeem:'Robux хүсэлт',refund:'Буцаалт'};
  const route = ()=>['shop','vendor','manage'].includes(location.hash.slice(1))?location.hash.slice(1):'games';
  let Game, Coast;
  async function launch(game){
    if (!data?.gamesEnabled || busy) return;
    await run(async()=>{
      if (game.id==='rally') Coast=(await import('./Coast.svelte')).default;
      else Game=(await import('./Game.svelte')).default;
      if(page==='games')active=game;
    });
  }
  let couponId='';
  $: coupon=player?.coupons.find(c=>c.id===couponId);
  let page=route(), data, player, busy=false, error='', active, message='', timer, reset;
  $: player=data?.player;
  const claimIntent='rbxmn:daily-claim';
  $: pending=player?.requests.some(r=>['pending','processing'].includes(r.status));
  function navigate(){
    page=route();
    active=null;
    error='';
    window.scrollTo(0,0);
    if(!data)run(refresh);
  }
  async function refresh(){
    data=await request('/rewards');
    clearTimeout(reset);
    data.clockOffset=(data.player?.calendar||data.calendar).serverNow-Date.now();
    const {nextAt,serverNow}=data.player?.calendar||data.calendar;
    function rollover(){
      if(busy)reset=setTimeout(rollover,1000);
      else run(refresh);
    }
    reset=setTimeout(rollover,nextAt-serverNow+250);
  }
  async function run(fn){
    if(busy)return;
    error='';
    busy=true;
    try{await fn();}catch(e){error=e.message;}
    finally{busy=false;}
  }
  function announce(text){
    message=text;
    clearTimeout(timer);
    timer=setTimeout(()=>message='',3600);
  }
  async function collect(){
    if(data?.player?.calendar.claimed)return;
    const reward=await post('claim');
    await refresh();
    announce('+'+reward.points+' оноо'+(reward.tickets?' · +'+reward.tickets+' тасалбар':'')+(reward.coupon?' · '+reward.coupon+'% купон':''));
  }
  function login(thenClaim=false){
    run(async()=>{
      const next=thenClaim===true?'/arcade?claim=daily#games':active?.id==='rally'?'/arcade?game=rally':'/arcade#'+page;
      const response=await request('/auth/qr?mode=redirect&next='+encodeURIComponent(next));
      if(thenClaim===true)sessionStorage.setItem(claimIntent,String(Date.now()));
      location.assign(response.authorizationUrl);
    });
  }
  function buy(path,item,text,confirmText){
    if(!player)return login();
    if(confirmText && !confirm(confirmText))return;
    run(async()=>{
      await post(path,{item, couponId:path==='theme'?coupon?.id:undefined});
      if(path==='theme')couponId='';
      await refresh();
      announce(text);
    });
  }
  onMount(()=>{
    run(async()=>{
      await refresh();
      const params=new URLSearchParams(location.search);
      if(data.gamesEnabled && params.get('game')==='rally'){
        Coast=(await import('./Coast.svelte')).default;
        active=games.find(g=>g.id==='rally');
      }
      if(params.get('claim')==='daily'){
        const requested=Number(sessionStorage.getItem(claimIntent));
        sessionStorage.removeItem(claimIntent);
        history.replaceState(null,'','/arcade#games');
        if(!params.has('login') && data.player && Date.now()-requested<600000)await collect();
      }
      if(params.get('login')==='failed')error='Нэвтэрч чадсангүй. Дахин оролдоно уу.';
    });
    return ()=>{clearTimeout(timer);clearTimeout(reset);};
  });
</script>

<svelte:window on:hashchange={navigate} on:pageshow={e=>{if(e.persisted)run(refresh);}}/>
<div class={'shell '+(player?.theme||'blue')}>
  <RewardSymbols/>
  <header>
    <div class="wrap top">
      <a class="brand" href="/">rbxmn<span>.</span></a>
      <nav>
        {#each Object.entries(pages) as [key,label]}
          <a href={'#'+key} aria-current={page===key?'page':undefined}>{label}</a>
        {/each}
      </nav>
      <div class="row account">
        {#if player}
          <a href="#shop" class="money"><i class="coin"></i><CountUp to={player.balance} duration={0.5} trigger="load"/></a>
          <a class="soft user" href="/app">@{player.username}</a>
        {:else if page==='games'}
          <a href="#shop" class="money"><i class="coin"></i>0 оноо</a>
        {/if}
      </div>
    </div>
  </header>
  <main class="wrap">
    {#if error}<div role="alert" class="notice">{error} <button class="soft" on:click={()=>run(refresh)}>Шинэчлэх</button></div>{/if}
    {#if message}<div role="status" class="toast">{message}</div>{/if}
    {#if page==='manage'}<Manage/>
    {:else if !data}<p aria-live="polite">Ачаалж байна…</p>
    {:else if page==='vendor'}{#key player?.username}<Vendor {player} {login} {refresh}/>{/key}
    {:else if page==='shop'}
      <div class="between"><h1>Онооны дэлгүүр</h1><a href="#games">Өдрийн бэлэг</a></div>
      {#if !player}<button class="primary" on:click={login}>Нэвтрэх</button>{/if}
      <section class="panel">
        <h2>Тоглоомын хэсгийн өнгө</h2>
        <p>Худалдаж авсан өнгөө хүссэн үедээ сольж болно.</p>
        {#if player?.coupons.length}
          <label class="coupon-choice">Хөнгөлөлтийн купон
            <select bind:value={couponId} disabled={busy}>
              <option value="">Купон ашиглахгүй</option>
              {#each player.coupons as c}
                <option value={c.id}>{c.percent}% хөнгөлөлт · №{c.id}</option>
              {/each}
            </select>
          </label>
          <small>Нэг купоноор нэг шинэ өнгө хямдруулж авна.</small>
        {/if}
        <div class="products">
          {#each Object.entries(data.themes) as [id,original]}
            {@const owned=player?.owned.includes(id)}
            {@const price=Math.ceil(original*(100-(coupon?.percent||0))/100)}
            <div class={'product '+id}>
              <div class="sample"><i class="coin"></i></div>
              <b>{styles[id]}</b>
              <button class="soft wide" disabled={busy||player?.theme===id||!!player&&!owned&&player.balance<price}
                on:click={()=>buy('theme',id,'Өнгө солигдлоо.',!owned&&price?styles[id]+(coupon?' · '+coupon.percent+'% купон':'')+' · '+price+' оноо зарцуулах уу?':'')}>
                {player?.theme===id?'Сонгосон':owned?'Сонгох':price+' оноо'}
              </button>
            </div>
          {/each}
        </div>
      </section>
      <section class="panel">
        <h2>Оноогоор Robux авах</h2>
        {#if !data.enabled}<p>Robux солих үйлчилгээ одоогоор нээгдээгүй байна.</p>
        {:else}
          <p>Хүсэлт илгээх үед оноо хасагдана. Админ шалгаж, хүргэлт хийгдээгүй тохиолдолд оноог буцаана.</p>
          {#if player&&!player.linked}<a href="/app#gift">Эхлээд утсаа холбоорой</a>{/if}
          {#if pending}<p>Өмнөх хүсэлтийг шийдвэрлэсний дараа дахин хүсэлт илгээж болно.</p>{/if}
          <div class="products">
            {#each data.packs as pack}
              <div class="product"><h2>{pack.robux} Robux</h2>
                <button class="primary wide" disabled={busy||pending||!!player&&(!player.linked||player.balance<pack.cost)}
                  on:click={()=>buy('redeem',pack.id,'Хүсэлт илгээлээ.',pack.robux+' Robux авахад '+pack.cost+' оноо зарцуулах уу?')}>{pack.cost} оноо</button>
              </div>
            {/each}
          </div>
        {/if}
        {#each player?.requests||[] as r}
          <div class="between line"><b>#{r.id} · {r.robux} Robux</b>{r.status==='refunded'&&r.source==='wheel'?'Тасалбарыг буцаасан':statuses[r.status]}</div>
        {/each}
      </section>
      {#if player}
        <section class="panel"><h2>Онооны түүх</h2>
          {#each player.history as h}
            <div class="between line">
              <span>{games.find(g=>g.id===h.item)?.name || reasons[h.reason]} {styles[h.item]||vehicle(h.item)?.name||PARTS.find(p=>p.id===h.item)?.name||''}
              <small>{new Date(h.created_at).toLocaleDateString('mn-MN')}</small></span>
              <b>{h.coupon_percent?h.coupon_percent+'% купон · ':''}{h.tickets_awarded?'+'+h.tickets_awarded+' тасалбар · ':''}{h.delta>0?'+':''}{h.delta}</b>
            </div>
          {:else}<p>Одоогоор гүйлгээ алга.</p>{/each}
        </section>
      {/if}
    {:else}
      <Daily {data} {player} {busy} {login} claim={()=>run(collect)}/>
      <div class="between library">
        <h2><svg width="41" height="32" viewBox="0 0 44 33" aria-hidden="true"><path d="M12 4Q4 4 2 23Q2 36 14 25L17 22H27L30 25Q42 36 42 23Q40 4 32 4Z" fill="#5ecaff" stroke="#1d316a" stroke-width="3"/><path d="M9 14H17M13 10V18" stroke="#23386c" stroke-width="3" stroke-linecap="round"/><circle cx="29" cy="16" r="3" fill="#ffeb63"/><circle cx="35" cy="11" r="3" fill="#fb5378"/></svg> Мини тоглоомууд <span>{games.length}</span></h2>
        {#if data.gamesEnabled}<small>Өнөөдрийн ялалт · {player?.earned.filter(id=>id!=='daily').length||0} / {games.length}</small>{:else}<small>Удахгүй нээгдэнэ</small>{/if}
      </div>
      <div class="games">
        {#each games as game (game.id)}
          {@const won=player?.earned.includes(game.id)}
          <button use:parallax class={'tile '+game.id} class:coming={!data.gamesEnabled} disabled={!data.gamesEnabled} on:click={()=>launch(game)}>
            <div class="cover">
              <img src={'/img/arcade/'+game.id+'.webp'} alt=""/>
              <img class="hero" src={'/img/arcade/winter-'+game.id+'.webp'} alt=""/>
              {#if data.gamesEnabled}<span>▶</span>{:else}<span lang="en">Coming soon</span>{/if}
            </div>
            <div class="info">
              <b>{game.name}</b>
              <div class="between"><small>{game.category}{#if data.gamesEnabled} · {game.seconds}с{/if}</small>
                {#if data.gamesEnabled}<span class="reward" class:won><i class="coin"></i>{won?'✓':'+'+data.prize}</span>{/if}
              </div>
            </div>
          </button>
        {/each}
      </div>
      <Wheel wheel={data.wheel} {player} {busy} {refresh}/>
    {/if}
    <footer><a href="/">Robux цэнэглэх</a><a href="/app#gift">Код ашиглах</a><a href="/faq">Тусламж</a></footer>
  </main>
  {#if data?.gamesEnabled && active?.id==='rally'}
    <Coast game={active} {player} {refresh} {login} prize={data.prize} close={()=>{active=null;if(location.search.includes('game=rally'))history.replaceState(null,'','/arcade#games');}}/>
  {:else if data?.gamesEnabled && active}<Game game={active} {player} prize={data.prize} {refresh} close={()=>active=null}/>{/if}
</div>
<style>
  .tile.coming:disabled{opacity:1;cursor:default;background:white;color:#263563;filter:none}
  .coming .cover img{filter:saturate(.68) brightness(.82);transform:none}
  .coming .cover span{width:auto;height:auto;border-radius:9px;padding:5px 9px;background:#162752ed;font-weight:900;transform:none;font-size:clamp(11px,1vw,14px);letter-spacing:.02em}

  .coupon-choice{display:flex;flex-wrap:wrap;align-items:center;gap:10px;font-weight:900;margin:15px 0 5px;color:#96305c}
  select{border-radius:11px;background:#fff1f6;font:inherit;color:inherit;border:1px solid #f8b7d0;padding:8px 10px}
</style>
