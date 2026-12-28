<script>
  import { parallax } from './parallax';
  import { onDestroy } from 'svelte';
  import { post } from './api';
  import Collectible from './Collectible.svelte';
  export let wheel, player, busy, refresh;
  const colors=['#ef4374','#6a3ddd','#176ce3','#008985','#da5319'];
  $: step=360/wheel.slots.length;
  $: chance=100/wheel.slots.length;
  $: x=208*Math.sin(step*Math.PI/360);
  $: y=-208*Math.cos(step*Math.PI/360);
  $: slice='M0 0L'+(-x)+' '+y+'A208 208 0 0 1 '+x+' '+y+'Z';
  const label = prize => prize.amount+' '+(prize.kind==='points'?'оноо':'Robux');
  let angle=0, rolling=false, nonce, result, error='', details, timer;
  $: tickets=player?.tickets||0;
  $: pending=wheel.live && player?.requests.some(r=>['pending','processing'].includes(r.status));
  $: needsPhone=wheel.live && player && !player.linked;
  let mounted=true;
  onDestroy(()=>{
    mounted=false;
    if(timer && rolling){clearTimeout(timer);refresh().catch(()=>{});}
  });

  async function spin(){
    if(rolling||busy||!tickets||pending||needsPhone)return;
    rolling=true;
    result=null;
    error='';
    try{
      nonce ||= crypto.randomUUID();
      const prize=await post('spin',{nonce});
      nonce=null;
      if(!mounted){await refresh();return;}
      const delta=(360-angle%360-prize.slot*step)%360;
      angle+=1440+delta;
      timer=setTimeout(async()=>{
        timer=null;
        result=prize;
        try{await refresh();}
        catch{error='Үлдэгдлээ шинэчлэхийн тулд хуудсаа дахин ачаална уу.';}
        finally{rolling=false;}
      },matchMedia('(prefers-reduced-motion: reduce)').matches?50:4300);
    }catch(e){
      error=e.message;
      rolling=false;
    }
  }
</script>

<section use:parallax class="wheel-panel" class:rolling class:celebrate={!!result} aria-labelledby="wheel-heading">
  <div class="wheel-title">
    <img class="host" src="/img/arcade/winter-wheel.webp" alt=""/>
    <div class="count">{wheel.slots.length} шагнал</div>
    <h2 id="wheel-heading">Азын хүрд</h2>
    <button aria-label="Шагнал ба магадлал" on:click={()=>details.showModal()}>i</button>
  </div>
  <div class="disc">
    <svg viewBox="-254 -254 508 508" role="img" aria-label={wheel.slots.length+' ижил магадлалтай шагналын хүрд'}>
      <circle r="236" cy="7" fill="#372571" stroke="#321459" stroke-width="6"/>
      <circle r="236" fill="#ffac15" stroke="#412163" stroke-width="6"/>
      <circle r="229" fill="none" stroke="#fff179" stroke-width="6"/>
      <circle r="212" fill="#412163" stroke="#f18207" stroke-width="5"/>
      {#each wheel.slots as _,i}
        <circle transform={'rotate('+i*step+')'} cy="-221" r="4.3" fill={i%2?'#fffad2':'white'}/>
      {/each}
      <g class="rotor" style:transform={'rotate('+angle+'deg)'}>
        {#each wheel.slots as prize,i}
          <g transform={'rotate('+i*step+')'}>
            <path d={slice} fill={i===0?'#41efad':colors[i%colors.length]} stroke="#331467" stroke-width="1.7"/>
            {#if prize.kind==='points'}
              <use href="#arcade-gold" transform="translate(0 -194) scale(.31)"/>
            {:else}
              <path d="M-10 -200L0 -206L10 -200V-188L0 -182L-10 -188Z" fill="#125742"/>
              <rect x="-4" y="-198" width="8" height="8" fill="white"/>
            {/if}
            <text x="154" y="6.6" transform="rotate(-90)" text-anchor="middle" fill={i===0?'#162844':'white'}>{prize.amount}</text>
          </g>
        {/each}
        <circle r="119" fill="#331467" opacity=".23"/>
        <circle r="119" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="3"/>
        {#each Array(10) as _,i}
          <use href="#arcade-star" transform={'rotate('+i*36+') translate(0 -93) scale(.37)'} fill="#fff" opacity=".85"/>
        {/each}
      </g>
      <circle r="64" fill="#ffbd12" stroke="#341861" stroke-width="7"/>
      <circle r="53" fill="#ff902e" stroke="#fff598" stroke-width="6"/>
      <use href="#arcade-star" fill="#fff295" stroke="#a45209" stroke-width="2" transform="scale(2.13)" stroke-linejoin="round"/>
      <path d="M-21 -245H21Q28 -245 25 -237L0 -201L-25 -237Q-28 -245 -21 -245Z" fill="#ff3b57" stroke="#361557" stroke-width="6" stroke-linejoin="round"/>
      <path d="M-13 -236H13" stroke="white" stroke-width="5" stroke-linecap="round"/>
    </svg>
  </div>
  <div class="wheel-copy">
    <div class="prizes">
      <b><i class="coin"></i>{wheel.live?'5–80':'5–100'} оноо</b>
      {#if wheel.live}
        <b class="robux"><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path d="M2 6L12 0L22 6V18L12 24L2 18Z" fill="#4efba8"/><rect x="8" y="8" width="8" height="8" fill="#154d56"/></svg>10 Robux</b>
      {/if}
    </div>
    <div class="ticket-balance"><i><Collectible icon="ticket"/></i>{tickets} тасалбар</div>
    <p aria-live="polite" class:win={result}>
      {#if error}{error}
      {:else if result}
        +{label(result)} {result.kind==='robux'?'· Хүсэлт #'+result.request_id:''}
      {:else if rolling}Эргэж байна…
      {:else if needsPhone}<a href="/app#gift">Утасны дугаараа холбоорой</a>
      {:else if pending}Хүсэлт шийдэгдсэний дараа эргүүлээрэй.
      {:else if !tickets}Өдрийн бэлгээс тасалбар аваарай.
      {:else}Шагнал бүрийн магадлал {chance}% байна.{/if}
    </p>
    <button class="spin" disabled={busy||rolling||!tickets||needsPhone||pending} on:click={spin}>Эргүүлэх · 1 тасалбар</button>
  </div>
</section>
<dialog bind:this={details} aria-labelledby="odds-heading">
  <div class="between"><h2 id="odds-heading">{wheel.slots.length} шагнал</h2><button class="soft" on:click={()=>details.close()} aria-label="Хаах">✕</button></div>
  <p>Өдрийн бэлгээс авсан 1 тасалбараар 1 удаа эргүүлнэ. Шагнал бүрийн магадлал {chance}%.</p>
  {#if wheel.live}<p>Robux хожвол таны хүсэлтийг админ шалгаж, хүргэлтийг баталгаажуулна.</p>{/if}
  <div class="odds">{#each wheel.slots as prize}<b>{label(prize)}</b>{/each}</div>
  {#if player?.spins?.length}
    <h3>Сүүлийн эргэлтүүд</h3>
    {#each player.spins as r}
      <div class="between line"><span>{new Date(r.created_at).toLocaleDateString('mn-MN')}</span><b>{label(r)} {r.request_id?'#'+r.request_id:''}</b></div>
    {/each}
  {/if}
</dialog>

<style>
  .wheel-panel{position:relative;isolation:isolate;display:grid;grid-template-columns:52% 48%;align-items:center;justify-items:center;margin-top:36px;padding:18px 4% 24px;border-radius:26px;background:radial-gradient(ellipse at 28% 50%,#e587ff 0,#9137ec 40%,#5721bf 92%);color:white;box-shadow:inset 0 2px 0 #ffffff47,0 5px 0 #3e1995}
  .wheel-panel::before,.wheel-panel::after{content:'';position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none}
  .wheel-panel::before{background:repeating-conic-gradient(from -8deg at 28% 50%,#ffffff1c 0 9deg,transparent 9deg 20deg);mask-image:linear-gradient(90deg,black 25%,transparent)}
  .wheel-panel::after{background:radial-gradient(#ffffff1c 1.7px,transparent 1.9px) 0 0/12px 12px;mask-image:linear-gradient(50deg,transparent 55%,black)}
  .disc{width:min(508px,100%);grid-column:1;grid-row:1/3;filter:drop-shadow(0 6px 8px #32106370)}
  .disc svg{display:block;width:100%;overflow:visible}
  .rotor{transition:transform 4.2s cubic-bezier(.12,.68,.15,1);transform-box:fill-box;transform-origin:center}
  text{font:900 19px Nunito,sans-serif;stroke:#2d115788;stroke-width:2px;paint-order:stroke}
  .wheel-title,.ticket-balance,.prizes,.prizes b{display:flex;align-items:center;justify-content:center;gap:10px}
  .wheel-title{align-self:end;flex-wrap:wrap;line-height:1.2}
  .count{flex-basis:100%;text-align:center;color:#fff187;font-size:20px;font-weight:900;text-shadow:0 2px #451586}
  .wheel-title button{color:white;background:#42157566;border:1.5px solid #fff9;padding:0;font-size:17px;width:28px;height:28px;border-radius:50%}
  .wheel-title h2{font-size:clamp(36px,4.2vw,54px);font-weight:900;letter-spacing:-1.5px;text-shadow:0 4px #361569}
  .wheel-copy{align-self:start;text-align:center;width:min(395px,100%)}
  .prizes{margin:18px 0 32px;flex-wrap:wrap}
  .prizes b{border:1px solid #ffffff40;border-radius:12px;background:#39137099;padding:7px 11px;gap:6px}
  .prizes .coin{width:20px;height:20px}
  .ticket-balance{font-weight:900;font-size:24px}
  .ticket-balance i{width:39px;height:39px}
  .wheel-copy p{margin:3px 0 17px;color:#f5eaff;min-height:28px}
  .wheel-copy p.win{font-size:19px;color:#fdff8f;font-weight:900}
  .wheel-copy a{color:white;text-decoration:underline}
  .spin{width:100%;padding:14px 4px;background:#ffdf55;box-shadow:0 5px #da8613;color:#441673;font-size:19px}
  .spin:disabled{opacity:1;background:#e6d7ff;color:#6b5399;box-shadow:0 5px #ae8bde}
  dialog{width:min(590px,94%);border:none;border-radius:22px;color:#1a2c52;padding:22px;max-height:85dvh}
  dialog::backdrop{background:#141543ab;backdrop-filter:blur(5px)}
  .odds{display:grid;grid-template-columns:repeat(auto-fit,minmax(95px,1fr));gap:6px}
  .odds b{background:#eef3ff;border-radius:10px;padding:8px;font-size:14px}
  .odds b{text-align:center}
  .odds b:first-child{background:#bdffe4}
  @media(max-width:950px){
    .wheel-panel{padding:18px 2% 24px}
    .prizes{margin:12px 0 17px;gap:6px}
    .prizes b{font-size:13px;padding:7px}
    .wheel-copy{width:94%}
    .wheel-copy p{font-size:14px;margin-bottom:10px}
    .wheel-title{gap:5px}
    .ticket-balance{font-size:19px}
    .spin{font-size:16px;padding:11px 4px}
  }
  @media(max-width:760px){
    .wheel-panel{grid-template-columns:minmax(0,1fr);gap:10px;padding:22px 6px 25px;margin-top:25px;border-radius:21px;background:radial-gradient(ellipse at 50% 40%,#e587ff 0,#9137ec 40%,#5721bf 92%)}
    .wheel-panel::before{background:repeating-conic-gradient(at 50% 40%,#ffffff18 0 9deg,transparent 9deg 20deg);mask-image:radial-gradient(ellipse,black,transparent)}
    .disc{grid-row:2;width:min(435px,100%)}
    .wheel-title h2{font-size:31px}
    .count{font-size:16px}
    .wheel-title button{width:24px;height:24px;font-size:14px}
    .wheel-copy{width:min(94%,395px)}
    .prizes{margin:0 0 10px}
    .prizes b{padding:6px 7px;font-size:clamp(11px,3.4vw,15px);gap:4px}
    .ticket-balance i{width:30px;height:30px}
    .wheel-copy p{min-height:22px}
    dialog{padding:15px}
  }
  @media(prefers-reduced-motion:reduce){.rotor{transition:none}}

  .wheel-panel{border:3px solid #c7bcff;box-shadow:0 0 0 3px #472685,0 8px #352079,inset 0 4px #ffffff30}
  .wheel-title{position:relative;width:100%;padding-top:131px}
  .host{translate:var(--shift-x,0) var(--shift-y,0);height:195px;position:absolute;top:-56px;transition:translate .2s,transform .35s cubic-bezier(.22,1.7,.4,1);filter:drop-shadow(0 3px 0 #fff) drop-shadow(0 -2px 0 #fff)}
  .count{position:relative;flex-basis:auto;background:#ffcf35;padding:5px 16px;font-size:16px;color:#501876;text-shadow:none;border:2px solid #fff6af;border-radius:10px;box-shadow:0 3px #4c147e;transform:rotate(-4deg)}
  .wheel-title h2{width:100%;text-align:center;font-size:clamp(30px,3.7vw,47px)}
  .wheel-title button{position:absolute;right:0;top:0}
  .wheel-panel:hover .host{transform:rotate(5deg) scale(1.06)}
  .rolling .host{animation:cheer .6s ease-in-out infinite alternate}
  .celebrate .host{animation:cheer .6s ease-in-out 3 alternate}
  .prizes{margin:10px 0 14px}
  .spin:enabled:active{transform:translateY(4px) scale(.98);box-shadow:0 1px #da8613}
  .win{animation:pop .4s ease-out}
  @keyframes cheer{from{transform:rotate(-5deg)}to{transform:rotate(7deg) translateY(-8px)}}
  @keyframes pop{0%{transform:scale(.75)}60%{transform:scale(1.12)}}
  @media(min-width:761px) and (max-width:1050px){
    .wheel-title{padding-top:96px}
    .host{height:143px;top:-36px}
    .prizes{margin:8px 0 10px}
  }
  @media(max-width:760px){
    .wheel-panel{margin-top:40px}
    .wheel-title{display:grid;grid-template-columns:auto auto auto;grid-template-rows:auto auto;padding:0;gap:4px 10px;justify-items:start;align-items:center}
    .wheel-title button{position:static;grid-column:3;grid-row:1/3}
    .wheel-title h2{font-size:clamp(25px,6vw,34px)}
    .host{grid-row:1/3;position:relative;top:0;height:clamp(112px,25vw,140px);margin-top:-40px;margin-bottom:-8px}
    .count{font-size:13px;padding:3px 10px}
  }
  @media(prefers-reduced-motion:reduce){.host,.win{animation:none!important;transition:none}.wheel-panel:hover .host{transform:none}}
</style>
