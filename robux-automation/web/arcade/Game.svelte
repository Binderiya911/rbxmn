<script>
  import {onMount,onDestroy} from 'svelte';
  import {games,round,HZ,prices} from '../../src/services/arcade.mjs';
  import {post} from './api';
  export let game, player, prize, refresh, close;
  let dialog,canvas,view,engine,s,phase='loading',token,err='',earned=0,muted=false;
  let moves,frameRequest,began,alive=true,audio,keys=0,taps=0,ax=0,ay=0,pressed=0;
  const pointers=new Map();
  const index=games.indexOf(game);
  const id=game.id;
  $: practice=!player||player.earned.includes(id);
  $: seconds=game.seconds-Math.floor((s?.frame||0)/HZ);
  $: costs=s&&id==='factory'?prices(s):[];
  function clear(){
    keys=pressed=taps=0;
    pointers.clear();
  }
  function cue(event){
    if(!audio||muted||!event)return;
    const freq={shot:420,pop:825,build:630,mine:300,block:220,hit:105,boost:120,win:880}[event];
    const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
    osc.type=event==='hit'?'triangle':'sine';
    osc.frequency.setValueAtTime(freq,t);
    osc.frequency.exponentialRampToValueAtTime(event==='boost'?580:freq*.35,t+.16);
    gain.gain.setValueAtTime(.065,t);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.2);
    osc.connect(gain).connect(audio.destination);osc.start(t);osc.stop(t+.21);
  }
  onMount(()=>{
    dialog.showModal();
    import('./world.js').then(({world})=>{
      if(!alive)return;
      view=world(canvas,id);
      const sample=round(id,124);
      if(id==='factory')sample.state.level=[3,2,1];
      for(let j=0;j<[90,145,8][index];j++)sample.tick();
      s=sample.state;view.draw(s);phase='intro';
    }).catch(()=>{phase='error';err='3D дүрслэл ачаалсангүй. WebGL 2 дэмждэг хөтөч ашиглана уу.';});
  });
  onDestroy(()=>{
    alive=false;
    cancelAnimationFrame(frameRequest);
    view?.dispose();audio?.close();
  });
  async function start(){
    phase='loading';err='';earned=0;
    try{
      if(!audio && window.AudioContext)audio=new AudioContext();
      audio?.resume();
      const result=practice?{seed:crypto.getRandomValues(new Uint32Array(1))[0]}:await post('start',{game:id});
      if(!alive)return;
      token=result.token;
      engine=round(id,result.seed);
      s=engine.state;
      moves=[];clear();ax=ay=0;
      phase='play';canvas.focus();
      began=performance.now();
      frameRequest=requestAnimationFrame(loop);
    }catch(e){err=e.message;phase='result';}
  }
  function loop(time){
    if(!alive||phase!=='play')return;
    const until=Math.floor((time-began)*HZ/1000);
    while(s.frame<until&&!s.won&&!s.lost){
      const mask=pressed|taps;
      const prior=moves.at(-1);
      const x=mask&8?ax:0, y=mask&8?ay:0;
      if(!prior||mask!==prior[1]||x!==prior[2]||y!==prior[3])moves.push([s.frame+1,mask,x,y]);
      engine.tick(mask,x,y);
      taps=0;
      cue(s.fx);
    }
    s=engine.state;
    view.draw(s);
    if(s.won||s.lost)finish();
    else frameRequest=requestAnimationFrame(loop);
  }
  async function finish(){
    clear();
    phase='result';
    if(!s.won)return;
    cue('win');
    if(id==='factory'){
      phase='launch';
      const launchStart=performance.now();
      await new Promise(done=>{
        function launch(){
          if(!alive)return done();
          s.flight=Math.min(1,(performance.now()-launchStart)/1400);
          view.draw(s);
          if(s.flight===1)done();
          else requestAnimationFrame(launch);
        }
        launch();
      });
      phase='result';
    }
    if(!token)return;
    phase='saving';
    try{
      const result=await post('finish',{token,moves});
      earned=result.prize;
      await refresh();
    }catch(e){err=e.message;}
    phase='result';
  }
  function sync(){
    pressed=keys;
    pointers.forEach(mask=>pressed|=mask);
  }
  function key(e,down){
    if(phase!=='play')return;
    const name=({ArrowLeft:'A',ArrowRight:'D',ArrowUp:'W',ArrowDown:'S'})[e.code]||e.code.replace(/^Key|^Digit/,'');
    const i=game.keys.indexOf(name);
    if(i<0)return;
    e.preventDefault();
    if(down){
      if(!e.repeat)taps|=1<<i;
      keys|=1<<i;
    }else keys&=~(1<<i);
    sync();
  }
  function press(e,mask){
    if(phase!=='play')return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,mask);
    taps|=mask;
    sync();
  }
  function release(e){pointers.delete(e.pointerId);sync();}
  function aim(e,shoot=false){
    if(phase!=='play'||id!=='blaster')return;
    [ax,ay]=view.aim(e);
    if(shoot)press(e,8);
  }
  function blocked(i,costs,cash,levels){
    return id==='factory' && i>0 && (!costs[i]||costs[i]>cash||(i===4&&levels.some(n=>n<2)));
  }
</script>

<svelte:window on:keydown={e=>key(e,true)} on:keyup={e=>key(e,false)} on:blur={clear}/>
<dialog class={id} bind:this={dialog} on:close={close} aria-labelledby="game-name">
  <div class="between title">
    <h2 id="game-name"><img src={'/img/arcade/winter-'+id+'.webp'} alt=""/>{game.name}</h2>
    <div class="row">
      <button aria-label="Дуу" aria-pressed={!muted} on:click={()=>muted=!muted}>{muted?'Дуугүй':'Дуутай'}</button>
      <button on:click={()=>dialog.close()} aria-label="Хаах">✕</button>
    </div>
  </div>
  <div class="stage" class:hurt={!!s?.hurt}>
    <canvas bind:this={canvas} tabindex="-1" aria-label={game.name} class:shoot={id==='blaster'}
      on:pointerdown={e=>aim(e,true)} on:pointermove={e=>aim(e)} on:pointerup={release} on:pointercancel={release}
      on:contextmenu|preventDefault={()=>{}}></canvas>
    {#if phase==='play'}
      <div class="hud">
        {#if id==='blaster'}
          <span>♥ {s.hp} · {s.kills}/15</span><span>{s.reload?'Цэнэглэж байна':s.ammo+' / 10'}</span>
        {:else if id==='factory'}
          <span class:gold={s.collect}>🪙 {s.cash}</span>
          <span>⚙ {s.level.join(' · ')}</span>
        {:else if id==='duel'}
          <span>♥ {s.hp}<progress max="100" value={s.energy}></progress></span>
          <span>{s.stage} / 2 · Эсрэг тал ♥ {s.foe}</span>
        {/if}
        <span class:urgent={seconds<=10}>{seconds} с</span>
      </div>
      {#if id==='blaster' && s.warning && Math.abs(s.x-s.warning.x)<1.25}<strong class="alert">Зайлсхий!</strong>{/if}
      {#if id==='duel' && s.intermission}<strong class="alert">Эхний ялалт!</strong>{/if}

    {:else if phase!=='intro' && phase!=='launch'}
      <div class="overlay" role="status">
        {#if phase==='result'}<img class="winner" src={'/img/arcade/winter-'+id+'.webp'} alt=""/>{/if}
        <h2>{phase==='loading'?'Ачаалж байна…':phase==='saving'?'Шалгаж байна…':err|| (s?.won?'Та хожлоо!':'Дахиад оролдоорой!')}</h2>
        {#if earned}<strong>+{earned} оноо</strong>{/if}
        {#if phase==='result' && s?.won && !err}
          <b>{(s.frame/HZ).toFixed(1)} секунд</b>
        {/if}
      </div>
    {/if}
  </div>
  {#if phase==='play'}
    <div class="pad">
      {#each game.controls as label,i}
        <button class:pushed={pressed&(1<<i)} disabled={blocked(i,costs,s.cash,s.level)} on:pointerdown={e=>press(e,1<<i)}
          on:pointerup={release} on:pointercancel={release} on:lostpointercapture={release}
          on:click={e=>{if(e.detail===0)taps|=1<<i;}}>
          <small>{game.keys[i]}</small>{label}
          {#if id==='factory' && i>0}<b>{costs[i]?'$'+costs[i]:'MAX'}</b>{/if}
        </button>
      {/each}
    </div>
    <p class="tip">{id==='factory'?'Зорилго · Төхөөрөмж бүрийг 2-р түвшинд хүргэж, 1,200 зоосоор пуужин хөөргө.':game.tip}</p>
  {:else if phase==='result'||phase==='intro'}
    <div class="brief">
      <div>
        <b>{!player?'Дасгал · Оноо авахын тулд нэвтэрнэ үү.':practice?'Өнөөдрийн оноогоо авсан · Дасгал':game.seconds+' секунд · Хожвол +'+prize+' оноо'}</b>
        <p>{game.help} {game.tip}</p>
      </div>
      <button class="primary" on:click={start}>{phase==='intro'?'Эхлэх':'Дахин тоглох'}</button>
    </div>
  {/if}
</dialog>
<style>
  dialog{width:min(96vw,1000px);max-width:none;max-height:98dvh;padding:0;border:none;border-radius:24px;color:inherit;margin:auto;overscroll-behavior:contain}
  dialog::backdrop{background:#0c1a39b8;backdrop-filter:blur(5px)}
  .title,.brief,.pad{padding:12px 20px}
  .title button{color:#28467d;padding:8px 12px;background:#eaf1ff}
  .stage{height:min(54vw,55dvh);min-height:185px;position:relative;background:#122347;overflow:hidden}
  canvas{display:block;width:100%;height:100%;outline:none;touch-action:none}
  .shoot{cursor:crosshair}
  .hurt:after{content:'';position:absolute;inset:0;box-shadow:inset 0 0 45px 10px #ff254ba8;pointer-events:none}
  .hud,.alert{position:absolute;display:flex;gap:6px;top:10px;left:10px;right:10px;pointer-events:none;color:white;font-size:clamp(12px,2vw,18px);font-weight:900}
  .hud span,.alert{background:#101f43d9;border-radius:12px;padding:7px 12px}
  .hud span:last-child{margin-left:auto}
  progress{display:block;height:7px;width:100%;max-width:90px;accent-color:#36beff}
  .alert{top:22%;margin:auto;width:fit-content;color:#ffdb56}
  .overlay{display:grid;align-content:center;justify-items:center;gap:10px;position:absolute;inset:0;text-align:center;padding:16px;color:white;background:#0f2048a6}
  .overlay strong,.gold{font-size:26px;color:#ffdc60}
  .pad,.brief{display:flex;align-items:center;gap:12px}
  .brief p,.tip{font-size:14px;margin:6px 0}
  .brief button{min-width:160px}
  .pad{align-items:stretch;justify-content:center;touch-action:none;user-select:none}
  .pad button{flex:1;flex-direction:column;gap:1px;font-size:15px;border:1px solid #ccdcfe;box-shadow:0 3px #c0d3ff;background:#edf4ff;touch-action:none;padding:7px 3px;color:#223965;min-height:54px}
  .pad button.pushed{transform:translateY(3px);background:#bbd5ff;box-shadow:none}
  .tip{text-align:center;padding:0 10px 8px}
  dialog{border:3px solid #1a2852;box-shadow:0 5px #101932}
  .title{background:linear-gradient(115deg,var(--game),#1c245e);border-bottom:3px solid var(--rim);overflow:hidden;color:white;padding-block:9px}
  .title h2{position:relative;padding-left:73px;text-shadow:0 2px #172346}
  .title img{width:61px;position:absolute;left:0;top:-13px;filter:drop-shadow(1px 0 white) drop-shadow(-1px 0 white)}
  .title button,.brief button{box-shadow:0 3px #131939}
  .title button[aria-label="Хаах"]{background:#ff5470;color:white}
  .brief button{background:var(--game)}
  .brief button:enabled:active,.title button:enabled:active{transform:translateY(2px)}
  .brief b{color:var(--game)}
  .hud span,.alert{border:2px solid var(--rim);box-shadow:0 3px #10192f88}
  .hud .urgent{background:#c92446;border-color:#ffb546;animation:tick 1s infinite}
  .winner{height:min(24dvh,21vw);filter:drop-shadow(2px 2px 0 white);animation:jump .45s ease-out}
  .overlay h2{text-shadow:0 3px #17244b}
  .pad button.pushed{background:var(--game);border-color:var(--rim);color:white}
  .pad button.pushed small{color:white}
  .pad button small{font-weight:900;color:var(--game)}
  @keyframes jump{0%{transform:translateY(20px);opacity:0}65%{transform:translateY(-5px)}}
  @keyframes tick{50%{transform:scale(1.07)}}
  @media(prefers-reduced-motion:reduce){.hud .urgent,.winner{animation:none}}
  @media(max-width:650px){
    .title h2{padding-left:49px}
    .title img{width:44px;top:-9px}
    .title button{font-size:13px;padding:7px 9px}
    .title .row{gap:5px}
    .overlay h2{font-size:18px}
    .pad,.title{padding:10px 7px;gap:5px}
    .title h2{font-size:19px}
    .brief{flex-wrap:wrap;padding:14px}
    .brief button{width:100%}
    .stage{height:34dvh;max-height:85vw}
    .pad button{font-size:clamp(9px,2.6vw,14px)}
    .pad small{display:none}
    .hud span{padding:5px 7px}
  }
  @media(max-height:520px) and (orientation:landscape){
    .title{background:none;border:0;position:absolute;z-index:2;top:0;right:0;padding:4px}
    .title h2,.title button:first-child,.tip{display:none}
    .hud{right:52px}
    .stage{height:65dvh}
    .brief{flex-wrap:nowrap;padding:8px}
    .brief p{font-size:12px}
    .pad{padding:5px}
  }
</style>
