<script>
  import { parallax } from './parallax';
  import { onMount } from 'svelte';
  import TiltedCard from '../lib/svelte-bits/TiltedCard.svelte';
  import ClickSpark from '../lib/svelte-bits/ClickSpark.svelte';
  import Collectible from './Collectible.svelte';

  export let data, player, busy, claim, login;
  let prompt, now=Date.now(), reduced=false;
  $: calendar=player?.calendar||data.calendar;
  $: ({day,claimed,completed:weeks}=calendar);
  $: time=now+data.clockOffset;
  $: weekly=Math.max(0,Math.ceil((calendar.weekEndsAt-time)/1000));
  $: daily=Math.max(0,Math.ceil((calendar.nextAt-time)/1000));
  $: finalDate=calendar.nextAt===calendar.weekEndsAt;
  $: bonus=data.schedule[0].points-10;

  function clock(seconds){
    return [Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60]
      .map(x=>String(x).padStart(2,'0')).join(':');
  }
  function collect(){
    if(!player)prompt.showModal();
    else claim();
  }
  onMount(()=>{
    reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer=setInterval(()=>now=Date.now(),1000);
    return ()=>clearInterval(timer);
  });
</script>

<div class="rewards">
  <section use:parallax class="streak" aria-labelledby="daily-title">
    <div class="heading">
      <div class="title"><img class="giver" src="/img/arcade/winter-gift.webp" alt=""/><h1 id="daily-title">Өдрийн бэлэг</h1></div>
      <div class="clock" title="Долоо хоногийн бэлэг Улаанбаатарын цагаар 00:00-д шинэчлэгдэнэ">
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 5v5l3 2"/></svg>
        <span>Шинэчлэгдэхэд</span>
        <b>{Math.floor(weekly/86400)} өдөр {clock(weekly)}</b>
      </div>
    </div>
    <p class="intro">
      {#if weeks}<strong>{weeks} долоо хоног · Өдөр бүр +{bonus} оноо</strong>{/if}
      {#if weeks>=8}Хамгийн өндөр урамшуулал идэвхтэй.
      {:else if claimed&&day===7}Бүх бэлгээ авлаа! Маргаашаас өдөр бүр +{bonus+5} нэмэлт оноо.
      {:else}7 өдөр дараалан бэлгээ аваад дараагийн долоо хоногт өдөр бүр 5 оноо нэмж аваарай.{/if}
    </p>
    <ol>
      {#each data.schedule as entry,i}
        {@const completed=i+1<day||(i+1===day&&claimed)}
        {@const current=i+1===day&&!claimed}
        {@const jackpot=i===6}
        {@const locked=!current&&!completed}
        {@const next=i===day&&!finalDate}
        <li class:current class:completed class:jackpot class:locked class:next aria-current={i+1===day?'date':undefined}>
          <div class="card">
            <TiltedCard containerHeight="100%" imageHeight="100%" imageWidth="100%" radius={16}
              gyroscope={false} intro={false} glare={current ? .28 : .08} shadow={0} scaleOnHover={current&&!reduced?1.025:1}
              rotateAmplitude={current&&!reduced?(jackpot?3:8):0} showTooltip={false}>
              <div class="collectible">
                <b class="day">{i+1}-р өдөр</b>
                {#if jackpot}
                  <strong class="grand">Гол шагнал</strong>
                  <div class="treasure" aria-hidden="true">
                    <img src="/img/avatars/antlers.webp" alt=""/>
                    <div class="chest"><Collectible day={7} tickets={entry.tickets}/></div>
                    <img src="/img/arcade/winter-gift.webp" alt=""/>
                  </div>
                {:else}
                  <div class="item" style:animation-delay={(-i*.43)+'s'}><Collectible day={i+1} tickets={entry.tickets}/></div>
                {/if}
                <div class="amount">
                  <strong>{entry.points} оноо</strong>
                  {#if entry.tickets}<span>{#if jackpot}<i><Collectible icon="ticket"/></i>{/if}+{entry.tickets} тасалбар</span>{/if}
                  {#if entry.coupon}<span class="coupon">{#if jackpot}<i><Collectible icon="coupon"/></i>{/if}{entry.coupon}% купон</span>{/if}
                </div>
                {#if completed}<span class="check" aria-hidden="true">✓</span>{/if}
                {#if current}
                  <div class="hit">
                    <ClickSpark shape="star" sparkColor={['#ffde47','#fff','#bcff3c']} sparkRadius={55} sparkSize={13} sparkCount={12} disabled={reduced}>
                      <button class="take" aria-label={(i+1)+'-р өдрийн бэлгийг авах'} disabled={busy} on:click={collect}></button>
                    </ClickSpark>
                  </div>
                {/if}
              </div>
            </TiltedCard>
            {#if locked}
              <svg class="lock" role="img" aria-label="Түгжээтэй" viewBox="0 0 32 36" fill="none">
                <path d="M8 16v-5a8 8 0 1 1 16 0v5" stroke="#18223e" stroke-width="7"/>
                <path d="M8 16v-5a8 8 0 1 1 16 0v5" stroke="#e2ebff" stroke-width="3"/>
                <rect x="2" y="13" width="28" height="21" rx="6" fill="#9fafc9" stroke="#18223e" stroke-width="3"/>
                <rect x="4" y="15" width="24" height="14" rx="4" fill="#edf3ff"/>
                <circle cx="16" cy="21" r="3.5" fill="#26324f"/>
                <path d="M16 21v6" stroke="#26324f" stroke-width="4" stroke-linecap="round"/>
              </svg>
            {/if}
          </div>
          {#if completed||current||next}
            <div class="status">
              {#if completed}
                <b class="done">✓ Авсан</b>
              {:else if current}
                <b class="hint">Бэлгээ авахын тулд карт дээр дарна уу</b>
              {:else}
                <div class="timer"><b>{clock(daily)}</b>Маргааш</div>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ol>
  </section>
</div>
<dialog bind:this={prompt} aria-labelledby="sign-title">
  <button class="close" aria-label="Хаах" on:click={()=>prompt.close()}>✕</button>
  <div class="gift"><img src="/img/arcade/winter-gift.webp" alt=""/></div>
  <h2 id="sign-title">Бэлгээ авахын тулд нэвтэрнэ үү</h2>
  <p>Нэвтэрсний дараа өнөөдрийн бэлэг таны дансанд автоматаар орно.</p>
  <button class="primary wide" disabled={busy} on:click={()=>{prompt.close();login(true);}}>
    Roblox-оор нэвтрэх
  </button>
</dialog>

<style>
  @media(min-width:1101px){
    .streak .item{max-width:124px;height:81px}
    .streak .card{height:172px}
    .streak .jackpot .card{height:216px}
    .streak .status{font-size:14px}
  }
  .streak{position:relative;isolation:isolate;padding:20px 24px 23px;color:white;border-radius:26px;
    background:linear-gradient(122deg,#1c54df,#3631bd 64%,#562ebe);box-shadow:0 5px 0 #25258d,inset 0 2px #ffffff4a}
  .streak:before,.streak:after{content:'';position:absolute;inset:0;z-index:-1;border-radius:inherit}
  .streak:before{background:repeating-conic-gradient(from 5deg at 7% 33%,#48aeff35 0 8deg,transparent 8deg 18deg);mask-image:linear-gradient(90deg,black,transparent 75%)}
  .streak:after{background:radial-gradient(#ffffff21 1.6px,transparent 1.7px) 0 0/11px 11px;mask-image:linear-gradient(45deg,transparent 45%,black)}
  .heading,.title,.clock{display:flex;align-items:center;gap:9px}
  .heading{justify-content:space-between}
  .title{padding-left:110px}
  .giver{position:absolute;left:23px;top:-18px;width:82px;filter:drop-shadow(1px 1px 0 white) drop-shadow(-1px -1px 0 white);transition:translate .24s}
  .intro{padding-left:110px}
  .streak:has(.take:hover) .giver{translate:0 -5px}
  .streak{border:3px solid #a9e6ff;outline:3px solid #243277}
  .streak:after{background:radial-gradient(#fff6 1.4px,transparent 2px) 0 0/54px 52px,radial-gradient(#fff4 1px,transparent 1.5px) 0 0/29px 35px;animation:snow 18s linear infinite}
  @keyframes snow{to{background-position:54px 104px,29px 105px}}
  h1{font-size:clamp(28px,3vw,38px);letter-spacing:-1.2px;text-shadow:0 3px #152067}
  .clock{font-size:15px;background:#15247596;border:1px solid #ffffff3b;border-radius:22px;line-height:1;padding:10px 14px;font-variant-numeric:tabular-nums}
  .clock span{font-size:12px;color:#d3e3ff}
  .intro{color:#e8edff;margin:3px 0 20px;font-size:14px}
  .intro strong{color:#fff280;margin-right:6px}
  ol{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:14px 12px}
  li{position:relative;min-width:0}
  .card{position:relative;height:162px;border-radius:16px;box-shadow:0 4px #171262a8}
  .collectible{display:flex;flex-direction:column;position:relative;align-items:center;justify-content:space-between;width:100%;height:100%;border-radius:16px;padding:9px 2px;
    background:radial-gradient(ellipse at 50% 40%,#62eaff 0%,#2393ff 51%,#0b5edb 85%);border:2px solid #77dfff;box-shadow:inset 0 3px #d7faff8f,inset 0 -5px #06369b55;isolation:isolate}
  .collectible:before{content:'';position:absolute;inset:0;border-radius:inherit;z-index:-1;background:linear-gradient(122deg,#fff2 15%,transparent 15% 22%,#fff2 22% 24%,transparent 24% 80%,#fff1 80%)}
  .item{height:75px;width:100%;max-width:110px;animation:floating 3.3s ease-in-out infinite}
  .day{font-size:14px;text-shadow:0 2px 0 #13297877}
  .amount{display:flex;align-items:center;justify-content:center;flex-direction:column;height:43px;gap:3px;font-size:clamp(15px,1.35vw,18px);text-shadow:0 2px #152f82;line-height:1.16}
  .amount span{display:flex;align-items:center;gap:3px;border-radius:7px;padding:2px 6px;background:#103a9e;color:#c5fbff;font-size:12px;font-weight:900;text-shadow:none}
  .amount .coupon{background:#9d1c61;color:white}
  .locked .collectible{filter:grayscale(1) brightness(.88)}
  .locked .card{background:#26365b}
  .locked .card :global(.tilted-card){opacity:.88}
  .lock{position:absolute;top:-8px;right:-3px;z-index:3;width:28px;pointer-events:none;filter:drop-shadow(0 2px 1px #09103570)}
  .jackpot .lock{width:36px;right:8px}
  .completed .collectible{filter:saturate(.62) brightness(.93)}
  .next .collectible{border-color:#c7e6ff}
  .completed .collectible{opacity:.79}
  .completed .item{opacity:.48;animation:none}
  .check{display:grid;place-items:center;position:absolute;top:34%;color:#0e522c;background:#85ff87;border:3px solid white;width:40px;aspect-ratio:1;border-radius:50%;font-size:24px;font-weight:900;box-shadow:0 3px #107255}
  .current .card{box-shadow:0 0 12px 1px #ffe04e;animation:glow 2s ease-in-out infinite;position:relative;z-index:1}
  .current:not(.jackpot) .collectible{background:radial-gradient(ellipse at 50% 38%,#fffbd2,#ffda45 49%,#ff9b0b);border:3px solid #fff9ac;box-shadow:inset 0 2px white,inset 0 -4px #f6901e}
  .current:not(.jackpot) .day,.current:not(.jackpot) .amount{color:#562901;text-shadow:0 1px #fff49e}
  .current:not(.jackpot) .amount span{background:#fff1b8;color:#783604}
  .hit,.take{position:absolute;inset:0;width:100%;height:100%;padding:0;background:transparent}
  .take:focus-visible{outline:3px solid #2c1758;outline-offset:-5px}
  .take:enabled:hover{transform:none}
  .status{display:flex;align-items:center;justify-content:center;text-align:center;margin-top:9px;font-size:12px;min-height:44px;line-height:1.2;color:#d2dafa;text-wrap:balance}
  .hint{color:#fff6b1;animation:breathe 2s ease-in-out infinite}
  .done{color:#aeffca;font-size:14px}
  .timer{display:grid;gap:1px;font-weight:800}
  .timer b{color:white;font-size:17px;font-variant-numeric:tabular-nums}
  .next:not(.jackpot) .status{margin-top:0;position:relative}
  .next:not(.jackpot) .timer{margin-top:-3px}
  .next:not(.jackpot) .timer b{background:#182677;padding:3px 9px;border-radius:0 0 10px 10px;box-shadow:0 2px #688aff;margin-bottom:4px;letter-spacing:.2px}
  .jackpot{grid-column:1/-1}
  .jackpot .card{height:196px}
  .jackpot .collectible{align-items:flex-start;justify-content:center;padding:0 0 30px 4%;background:radial-gradient(ellipse at 77% 55%,#ffb456 0%,#f85ace 29%,#b328e6 53%,#7217d1 98%);border:2px solid #ffc0fd;box-shadow:inset 0 3px #fffffc4f,inset 0 -5px #46039355}
  .jackpot.locked:not(.next) .collectible{padding-bottom:0}
  .jackpot.current .collectible{padding-bottom:0;border:3px solid #fff89a}
  .jackpot .collectible:before{background:repeating-conic-gradient(at 76% 60%,#ffe89632 0deg 8deg,transparent 8deg 18deg);mask-image:linear-gradient(90deg,transparent,#000 70%)}
  .treasure{display:flex;isolation:isolate;position:absolute;right:2%;bottom:0;width:45%;height:100%;align-items:end;justify-content:center;z-index:-1}
  .treasure img{width:42%;height:99%;object-fit:contain;object-position:center bottom;transition:translate .2s;translate:var(--shift-x,0) 0}
  .chest{width:38%;height:80%;margin-inline:-12%;position:relative;z-index:1;translate:0 var(--shift-y,0);transition:translate .25s}
  .current .chest{animation:floating 2s ease-in-out infinite}
  .gift img{height:100%}
  .card:has(.take:active){transform:scale(.97)}
  .take:active{background:#fff2}
  .jackpot .day{background:#ffdf49;color:#632583;text-shadow:none;border-radius:7px;padding:2px 12px;transform:rotate(-4deg);box-shadow:0 3px #632583}
  .grand{font-size:clamp(34px,3.5vw,48px);letter-spacing:-1px;text-shadow:0 4px #4b1981;line-height:1.3}
  .jackpot .amount{height:auto;flex-direction:row;gap:9px;font-size:22px;color:#ffed78;text-shadow:0 2px #55227e}
  .jackpot .amount span{padding:2px 9px 2px 4px;background:#48117aa1;color:white;font-size:14px;border:1px solid #ffffff45}
  .jackpot .amount i{width:26px;height:26px;animation:floating 3.5s ease-in-out infinite}
  .jackpot .amount .coupon i{animation-delay:-1.6s}
  .jackpot .check{left:75%}
  .jackpot:not(.current) .status{position:absolute;left:4.3%;bottom:15px;color:white;min-height:18px;font-size:13px}
  .jackpot .timer{display:flex;align-items:center;gap:6px}
  .jackpot.current .status{min-height:23px;font-size:15px}
  @keyframes floating{0%,100%{transform:translateY(1px) rotate(-2deg)}50%{transform:translateY(-4px) rotate(3deg)}}
  @keyframes glow{0%,100%{box-shadow:0 3px #e89408,0 0 8px 2px #ffde4ea3}50%{box-shadow:0 0 0 2px #fffcc2,0 0 16px 5px #ffdd3f,0 0 26px 6px #ff842277}}
  @keyframes breathe{0%,100%{opacity:.68;transform:scale(.96)}50%{opacity:1;transform:scale(1.05);text-shadow:0 0 7px #ffe5378c}}
  dialog{position:fixed;inset:0;margin:auto;width:min(394px,92vw);padding:22px 26px 28px;color:#1b2a4a;border:none;border-radius:26px;text-align:center}
  dialog::backdrop{background:#141543ac;backdrop-filter:blur(6px)}
  .close{position:absolute;right:14px;top:14px;padding:8px 12px;background:#eef3ff}
  .gift{width:132px;height:156px;margin:0 auto 10px}
  @media(max-width:1150px){
    .streak{padding:18px 16px}
    ol{column-gap:9px}
    .lock{width:23px;top:-6px}
    .jackpot .lock{width:29px}
    .status{font-size:11px}
    .jackpot .amount{font-size:19px;gap:5px}
    .jackpot .amount span{font-size:13px;padding-inline:4px}
    .title,.intro{padding-left:94px}
    .giver{left:14px;width:72px;top:-14px}
  }
  @media(max-width:760px){
    .streak{padding:16px 14px 18px;border-radius:20px}
    ol{grid-template-columns:repeat(3,minmax(0,1fr));gap:18px 9px}
    .card{height:136px}
    .item{height:59px}
    .day{font-size:12px}
    .collectible{padding:8px 1px}
    .intro{font-size:13px;margin:8px 0 16px}
    .title{gap:5px}
    .title{padding-left:58px}
    .giver{left:12px;width:46px;top:-8px}
    .intro{padding-left:0}
    h1{font-size:24px}
    .clock{padding:7px 10px;font-size:13px;gap:2px;flex-direction:column;border-radius:12px}
    .clock span{font-size:11px}
    .clock svg{display:none}
    .amount{font-size:15px;gap:2px;height:37px}
    .amount span{font-size:11px}
    .check{top:30%;width:32px;font-size:19px}
    .status{min-height:40px;margin-top:8px}
    .jackpot .card{height:174px}
    .jackpot .amount{display:grid;grid-template-columns:auto auto;gap:5px}
    .jackpot .amount strong{grid-column:1/-1}
    .jackpot .amount span{font-size:11px}
    .jackpot .amount i{width:19px;height:19px}
    .jackpot:not(.current) .status{bottom:10px;font-size:12px}
    .grand{font-size:31px}
    .treasure{right:0;width:49%}
  }
  @media(max-width:490px){
    .jackpot .card{height:185px}
    .jackpot .amount{display:flex;flex-direction:column;gap:3px;align-items:flex-start;font-size:17px}
    .jackpot .amount span{padding:1px 6px 1px 2px;font-size:12px}
    .treasure{width:54%;height:78%;bottom:9%}
    .treasure img:first-child{display:none}
    .treasure img{width:65%}
    .chest{width:58%;margin-left:0;margin-right:-25%;height:64%}
    .grand{font-size:clamp(21px,6.1vw,29px);margin:3px 0}
    .jackpot:not(.current) .status{left:0;width:100%;padding-inline:5px}
    .clock{font-size:12px}
  }
  @media(max-width:390px){
    .title{gap:2px}
    .title{padding-left:40px}
    .giver{width:39px;left:5px;top:-4px}
    .streak{padding-inline:10px}
    .title h1{font-size:clamp(16px,5.2vw,20px);letter-spacing:-.7px}
    .clock{padding:7px;font-size:11px}
    .amount span{font-size:10px;padding-inline:3px}
    .amount{font-size:14px}
    .lock{width:20px}
    .status{font-size:10.5px}
    .timer b{font-size:14px}
    .jackpot .day{padding:2px 8px}
    .jackpot .amount span{font-size:11px}
  }
  @media(prefers-reduced-motion:reduce){
    .streak:after,.chest,.item,.current .card,.hint,.jackpot .amount i{animation:none}
  }
</style>
