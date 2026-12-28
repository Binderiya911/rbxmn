<script>
  import {onMount} from 'svelte';
  import {round,HZ} from '../../src/services/arcade.mjs';
  import {FLEET,STARTER,vehicle,setup,performanceBars,PAINTS as colors,PAINT_NAMES as finishes} from '../../src/services/coast-fleet.mjs';
  import {LAP,FINISH,CIRCUIT,rank,road,nextTurn} from '../../src/services/coast.mjs';
  import {post} from './api';
  export let player,prize,refresh,close,login,game;
  let dialog,canvas,view,frame,audio,motor,volume,filter;
  let phase='loading',mode='normal',paint='#ff6116',angle=.68,selected=null,busy=false,err='',muted=false;
  let sim=round('rally',1),s=sim.state,pressed=0,keys=0,taps=0;
  let startTime,token,trace=[],count=3,earned=0,alive=true,confirming=false;
  let pointer=null,previous=null,noise,tickLight=0;
  let browse=null,commit=false,far=false,sceneTime=0,endTime=0,settled=false,gamepad=false;
  let bestTime=null,bestNow=false;
  $: equipped=player?.coast.vehicle||STARTER;
  $: active=browse||equipped;
  $: model=vehicle(active);
  $: myCars=player?.coast.vehicles||[STARTER];
  $: mine=myCars.includes(active);
  $: kit=player?.coast.kits?.[active]||0;
  $: preview=selected?kit|selected.bit:kit;
  $: stats=performanceBars(setup(active,preview));
  $: base=performanceBars(setup(active,kit));
  $: trial=active!==equipped||preview!==kit;
  $: paintKey=active===STARTER?'coast-paint':'coast-paint:'+active;
  $: paint=savedPaint(paintKey,model.color);
  function savedPaint(key,index){
    try{
      const c=localStorage.getItem(key);
      if(colors.includes(c))return c;
    }catch{}
    return colors[index];
  }
  function choose(id){
    browse=id;selected=null;commit=false;err='';angle=.68;
    dialog.querySelector('[data-model="'+id+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  async function switchCar(){
    if(busy)return;
    if(!player){login();return}
    if(!mine&&!commit){commit=true;return}
    busy=true;err='';
    try{
      await post('vehicles',{item:active,action:mine?'equip':'buy'});
      await refresh();
      commit=false;
    }catch(e){err=e.message}finally{busy=false}
  }
  function repaint(color){
    paint=color;
    try{localStorage.setItem(paintKey,color)}catch{/* Private storage may be disabled. */}
  }
  const pads=new Map();
  import '@fontsource-variable/roboto-condensed/wght.css';
  import Mark from './CoastIcon.svelte';
  import {tick as nextDOM} from 'svelte';
  let panel='home',choice=0,focusIndex=0;
  const pages=[['race','Уралдах'],['fleet','Гараж'],['tuning','Тохиргоо'],['paint','Өнгө'],['guide','Удирдлага']];
  const modes=[['normal','Дасгал'],['hard','Хүнд'],['ranked','Үнэлгээтэй']];
  const controls=[[1,'left','Зүүн'],[2,'right','Баруун'],[32,'drift','Дрифт'],[16,'nitro','Нитро']];
  $: section=pages.find(([id])=>id===panel)?.[1];
  function moveFocus(){
    const group=dialog?.querySelectorAll('[data-nav]:enabled');
    if(group?.length)group[focusIndex%group.length]?.focus({preventScroll:true});
  }
  function inspect(part){
    selected=part;
    confirming=false;
    err='';
    angle=part.bit===1?.84:part.bit===8?.25:part.bit===4?.65:-.68;
  }
  async function openPanel(next,retain=false){
    if(busy)return;
    panel=next;err='';confirming=false;focusIndex=0;
    commit=false;
    if(next==='home')browse=null;
    if(next==='tuning')inspect(selected||model.parts[0]);
    else if(!retain)selected=null;
    if(next==='race'&&trial)mode='normal';
    if(next==='home'){angle=.68;focusIndex=choice}
    if(next==='race')focusIndex=modes.findIndex(m=>m[0]===mode);
    if(next==='paint')focusIndex=colors.indexOf(paint);
    if(next==='fleet')focusIndex=FLEET.indexOf(model);
    await nextDOM();
    moveFocus();
    if(next==='fleet')choose(active);
  }
  function back(){
    if(garage&&panel==='tuning')openPanel('fleet');
    else if(garage&&panel!=='home')openPanel('home');
    else if(phase==='intro')countdown();
    else if(phase==='credits')phase='result';
    else if(phase==='finish')showResults();
    else if(phase==='result')reset();
    else exit();
  }
  function nav(e){
    if(garage&&panel==='race'&&e.code==='Enter'&&!e.repeat&&e.target?.hasAttribute('data-nav')){
      e.preventDefault();race();return;
    }
    if(!garage||busy||!['ArrowDown','ArrowLeft','ArrowRight','ArrowUp'].includes(e.code))return;
    const items=[...dialog.querySelectorAll('[data-nav]:enabled')];
    if(!items.length)return;
    e.preventDefault();
    const current=items.indexOf(document.activeElement);
    focusIndex=(Math.max(0,current)+(e.code==='ArrowLeft'||e.code==='ArrowUp'?-1:1)+items.length)%items.length;
    moveFocus();
    if(panel==='race'||panel==='fleet'||panel==='tuning'||panel==='paint')items[focusIndex].click();
  }

  const route=CIRCUIT.filter((_,i)=>i%4===0).map(([x,y])=>x+','+(-y)).join(' ');
  const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
  const time=t=>Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0');
  $: me=s.cars[0];
  $: turn=nextTurn(me.d,me.v);
  $: owned=!!selected&&player?.coast.owned.includes(selected.id);

  $: rated=mode==='ranked';
  $: garage=phase==='garage';
  $: seconds=game.seconds-Math.floor(s.frame/HZ);
  $: hasDaily=player?.earned.includes('rally');
  $: if(garage){me.kit=preview;me.model=active}
  const directions={KeyA:1,ArrowLeft:1,KeyD:2,ArrowRight:2,KeyW:4,ArrowUp:4,KeyS:8,ArrowDown:8,Space:16,ShiftLeft:32,ShiftRight:32};
  function sync(){
    pressed=keys;
    pads.forEach(m=>pressed|=m);
  }
  function clear(){keys=pressed=taps=0;pads.clear();pointer=null}
  function key(e,down){
    if(garage&&down){nav(e);return}
    if(down&&!e.repeat&&['Enter','Space'].includes(e.code)&&['intro','finish'].includes(phase)){
      e.preventDefault();if(phase==='intro')countdown();else showResults();return
    }
    if(!['play','count'].includes(phase))return;
    if(down&&!e.repeat&&e.code==='KeyV'){far=!far;return}
    const m=directions[e.code];
    if(!m)return;
    e.preventDefault();
    if(down){keys|=m;if(!e.repeat)taps|=m}
    else keys&=~m;
    sync();
  }
  function press(e,m){
    e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
    pads.set(e.pointerId,m);taps|=m;sync();
  }
  function release(e){pads.delete(e.pointerId);sync()}
  function rotate(e){
    if(!garage)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointer={id:e.pointerId,x:e.clientX,angle};
  }
  function sound(){
    if(audio||!window.AudioContext)return;
    audio=new AudioContext();
    motor=audio.createOscillator();motor.type='sawtooth';
    filter=audio.createBiquadFilter();filter.type='lowpass';
    volume=audio.createGain();volume.gain.value=0;
    motor.connect(filter).connect(volume).connect(audio.destination);motor.start();
  }
  function noiseBurst(length,loudness,frequency){
    if(!audio||muted)return;
    const voice=audio.createBufferSource(), low=audio.createBiquadFilter(), level=audio.createGain();
    if(!noise){
      noise=audio.createBuffer(1,audio.sampleRate,audio.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    }
    voice.buffer=noise;
    low.type='bandpass';low.frequency.value=frequency;
    voice.connect(low).connect(level).connect(audio.destination);
    level.gain.setValueAtTime(loudness,audio.currentTime);
    level.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+length);
    voice.start();voice.stop(audio.currentTime+length);
  }
  function draw(t){
    if(!alive)return;
    if(phase==='intro'&&t-sceneTime>=4000)countdown();
    if(phase==='finish'&&t-endTime>=3500&&settled)showResults();
    if(phase==='count'){
      count=Math.min(3,Math.ceil((startTime-t)/1000));
      if(count!==tickLight){tickLight=count;noiseBurst(count>0?.16:.63,.22,count>0?1900:460)}
      if(t>=startTime)phase='play';
    }
    if(phase==='play'){
      let stick=0,buttons=0;
      const pad=navigator.getGamepads?.()?.[0];
      if(pad?.mapping==='standard'){
        const axis=pad.axes[0]||0;
        if(Math.abs(axis)>.13)stick=Math.sign(axis)*Math.round((Math.abs(axis)-.13)/.87*20)*5;
        buttons=(pad.buttons[0]?.pressed?16:0)|(pad.buttons[1]?.pressed?32:0)|(pad.buttons[6]?.pressed?8:0);
        if(stick||buttons)gamepad=true;
      }
      const until=Math.floor((t-startTime)*HZ/1000);
      while(s.frame<until&&!s.won&&!s.lost){
        const mask=pressed|taps|buttons|4;
        if(trace.at(-1)?.[1]!==mask||trace.at(-1)?.[2]!==stick)trace.push([s.frame+1,mask,stick,0]);
        for(const [i,car] of s.cars.entries())Object.assign(previous[i],car);
        const sliding=s.cars[0].drift;
        sim.tick(mask,stick); taps=0;
        if(s.fx==='boost')noiseBurst(.86,.19,910);
        if(s.fx==='hit')noiseBurst(.47,.45,180);
        if(!sliding&&s.cars[0].drift)noiseBurst(.65,.09,2700);
      }
      s=sim.state;
      if(s.won||s.lost)finish();
    }
    if(audio){
      const car=s.cars[0];
      const rev=(36+car.v*1.5+car.v%12*3)*(4.75/car.spec.length);
      const level=phase==='play'?.043:phase==='intro'?.021:phase==='count'?.03:phase==='finish'?.036*Math.max(0,1-(t-endTime)/2800):0;
      volume.gain.setTargetAtTime(muted?0:level,audio.currentTime,.095);
      motor.frequency.setTargetAtTime(phase==='count'?56+Math.sin(t*.018)*19:phase==='finish'?Math.max(35,rev-(t-endTime)*.04):rev,audio.currentTime,.06);
      filter.frequency.setTargetAtTime(car.boost?1100:car.drift?850:260+car.v*4,audio.currentTime,.06);
    }
    if(view){
      const fraction=phase==='play'?(t-startTime)*HZ/1000-s.frame:1;
      view.draw(s,paint,garage,angle,t/1000,previous,fraction,panel,{phase,far,elapsed:Math.max(0,(t-(['finish','result','credits'].includes(phase)?endTime:sceneTime))/1000)});
    }
    frame=requestAnimationFrame(draw);
  }
  onMount(()=>{
    dialog.showModal();
    import('./coast-view').then(({buildCoast})=>buildCoast(canvas)).then(scene=>{
      if(!alive){scene.dispose();return}
      view=scene;
      phase='garage';
      nextDOM().then(moveFocus);
      frame=requestAnimationFrame(draw);
    }).catch(error=>{console.error(error);phase='error';err='Зам ачаалсангүй. WebGL 2 дэмждэг хөтөч ашиглана уу.'});
    return ()=>{
      alive=false;cancelAnimationFrame(frame);view?.dispose();audio?.close();
      if(token)refresh().catch(()=>{});
    };
  });
  async function update(part){
    if(!player){login();return}
    if(busy)return;
    if(!owned&&!confirming){confirming=true;return}
    const action=owned?(kit&part.bit?'remove':'equip'):'buy';
    busy=true;err='';
    try{
      await post('parts',{item:part.id,action});
      await refresh();confirming=false;
      if(action==='remove')selected=null;
    }catch(e){err=e.message}finally{busy=false}
  }
  async function race(){
    if(busy)return;
    if(rated&&!player){login();return}
    if(rated&&trial){err='Үнэлгээтэй уралдаанд зөвхөн суурилуулсан сэлбэг ашиглана.';return}
    busy=true;err='';earned=0;
    try{
      sound();audio?.resume().catch(()=>{});
      const r=rated?await post('start',{game:'rally',loadout:{vehicle:active,kit}}):{seed:seed(),kit:preview,vehicle:active};
      token=r.token;
      if(!alive)return;
      sim=round('rally',r.seed,r.kit,mode==='normal',r.vehicle);
      s=sim.state;
      previous=s.cars.map(car=>({...car}));
      clear();trace=[];count=3;
      phase='intro';sceneTime=performance.now();canvas.focus();settled=false;
      bestNow=false;bestTime=null;
      try{bestTime=Number(localStorage.getItem('coast-best:'+active+':'+mode))||null}catch{}
    }catch(e){err=e.message}finally{busy=false}
  }
  function countdown(){
    clear();tickLight=0;phase='count';startTime=performance.now()+3000;canvas.focus();
  }
  function showResults(){
    if(settled)phase='result';
  }
  async function finish(){
    clear();noiseBurst(.94,.19,740);phase='finish';endTime=performance.now();
    const arrival=s.cars[0].arrival;
    if(arrival!==null&&(!bestTime||arrival<bestTime)){
      bestNow=true;bestTime=arrival;
      try{localStorage.setItem('coast-best:'+active+':'+mode,String(bestTime))}catch{}
    }
    if(token){
      try{
        if(s.won)earned=(await post('finish',{token,moves:trace})).prize;
      }catch(e){err=e.message}finally{token=null}
      try{await refresh()}catch(e){err=e.message}
    }
    settled=true;
  }
  function reset(toFleet=false){
    sim=round('rally',seed());s=sim.state;err='';phase='garage';confirming=false;
    openPanel(toFleet===true?'fleet':'race',toFleet!==true);
  }
  function exit(){
    if(busy||phase==='finish'&&!settled)return;
    if(token&&phase!=='result'&&!confirm('Гарвал үнэлгээ 5-аар буурна. Гарах уу?'))return;
    dialog.close();
  }
</script>
<svelte:window on:keydown={e=>key(e,true)} on:keyup={e=>key(e,false)} on:blur={clear}/>
<dialog bind:this={dialog} on:close={close} on:cancel|preventDefault={back} aria-label="Turbo Coast" class:garage class:racing={phase==='play'||phase==='count'}>
  <div class="screen" class:tuning={panel==='tuning'||panel==='paint'} class:fleet={garage&&panel==='fleet'}>
    <canvas bind:this={canvas} tabindex="-1" aria-label="Breakwater · Turbo Coast" on:pointerdown={rotate}
      on:pointermove={e=>{if(pointer?.id===e.pointerId)angle=pointer.angle+(e.clientX-pointer.x)*.012}}
      on:lostpointercapture={()=>pointer=null}></canvas>
    <div class="menu">
      {#if garage}
        <span class="cash"><em>TC</em> {player?.balance??0} оноо</span>
        <span class="elo">★ {player?.coast.rating??'—'}</span>
      {/if}
      {#if phase==='play'||phase==='count'}<button aria-label="Камер" class="cam" aria-pressed={far} on:click={()=>far=!far}><Mark icon="camera"/></button>{/if}
      <button aria-label="Дуу" aria-pressed={!muted} on:click={()=>muted=!muted}><Mark icon={muted?'muted':'sound'}/></button>
      <button aria-label="Хаах" disabled={busy||(phase==='finish'&&!settled)} on:click={exit}><Mark icon="close"/></button>
    </div>
    {#if garage}
      <div class="mast">
        {#if panel==='home'}
          <div class="wordmark" aria-label="Turbo Coast"><span>TURBO</span><em>COAST</em></div>
          <div class="club">BREAKWATER <i></i> RALLY CLUB</div>
        {:else}
          <button class="back" on:click={back}><Mark icon="left"/> Буцах</button>
          <h2>{section}</h2>
        {/if}
      </div>
      {#key panel}
        {#if panel==='home'}
          <div class="stack home">
            {#each pages as [id,title],i}
              <button data-nav class:active={choice===i} on:focus={()=>choice=i} on:pointerenter={()=>choice=i} on:click={()=>openPanel(id)}>
                <Mark icon={id}/>{title}
              </button>
            {/each}
          </div>
        {:else if panel==='race'}
          <div class="stack modes">
            {#each modes as [value,label],i}
              <button data-nav class:active={mode===value} disabled={busy||(trial&&value==='ranked')} on:click={()=>{mode=value;err=''}}>
                <small>0{i+1}</small>{label}
              </button>
            {/each}
          </div>
          <div class="deck">
            <div class="rules">
              <strong>BREAKWATER <i> / </i> {(2*LAP/1000).toFixed(2)} КМ <i> / </i> 2 ТОЙРОГ</strong>
              {#if rated}
                <p>Хүнд • Түрүүлбэл +15, ялагдвал эсвэл гарвал −5 үнэлгээ. {hasDaily?'Өнөөдрийн оноог авсан.':'Өдрийн эхний ялалт +'+prize+' оноо.'}</p>
              {:else}
                <p>{mode==='hard'?'3 хүчтэй өрсөлдөгч.':'Автомат хурд, эргэлтийн туслах.'} Дрифтээр нитрогоо цэнэглэнэ. Үнэлгээ өөрчлөгдөхгүй.</p>
                {#if trial}<small>Туршилт • {selected?.name||model.name}</small>{/if}
              {/if}
            </div>
            <button class="launch" disabled={busy} on:click={race}>{rated&&!player?'Нэвтрэх':busy?'Түр хүлээнэ үү…':'Эхлэх'} <Mark icon="right"/></button>
          </div>
        {:else if panel==='fleet'}
          <div class="spec">
            <small>{model.category} • {model.style}</small>
            <strong>{model.name}</strong>
            <div class="numbers">
              {#each stats as [label,val,unit,max]}
                <div><span>{label}</span><b>{val} {unit}</b>
                  <div class="meter"><span style:width={val/max*100+'%'}></span></div>
                </div>
              {/each}
            </div>
          </div>
          <div class="showcase">
            <div class="carActions">
              <span>{FLEET.indexOf(model)+1} / {FLEET.length}</span>
              {#if active===equipped}
                <button class="tune" on:click={()=>openPanel('tuning')}><Mark icon="tuning"/>Тохиргоо</button>
              {:else}
                <button class="purchase" disabled={busy||!!player&&!mine&&player.balance<model.price} on:click={switchCar}>
                  {!player?'Нэвтрэх':mine?'Сонгох':player.balance<model.price?'Оноо хүрэхгүй':commit?'Батлах · '+model.price:'Авах · '+model.price}
                </button>
              {/if}
              <button class="launch" disabled={busy} on:click={()=>openPanel('race',true)}>{equipped===active?'Уралдах':'Турших'} <Mark icon="right"/></button>
            </div>
            <div class="cars">
              {#each FLEET as c}
                <button data-nav data-model={c.id} aria-pressed={active===c.id} disabled={busy} class:current={active===c.id} on:click={()=>choose(c.id)}>
                  <span>{c.name}</span>
                  <img src={'/coast/cars/'+c.id+'.webp'} alt=""/>
                  <small>{c.id===equipped?'✓ Сонгосон':myCars.includes(c.id)?'Авсан':c.price+' оноо'}</small>
                </button>
              {/each}
            </div>
          </div>
        {:else if panel==='tuning'}
          <div class="stats">
            {#each stats.filter(([label,val],i)=>base[i][1]!==val||[0,2].includes(i)).slice(0,3) as [name,value,unit,max]}
              <div>{name}<b>{value} {unit}</b></div>
              <div class="meter"><span style:width={value/max*100+'%'} class:enhanced={base.find(([n])=>n===name)?.[1]!==value}></span></div>
            {/each}
          </div>
          <div class="rack">
            <div class="inspect">
              {#if selected}
                <span><strong>{selected.name}</strong> {selected.detail}</span>
                <button disabled={busy||!!player&&!owned&&player.balance<selected.price} on:click={()=>update(selected)}>
                  {!player?'Нэвтрэх':owned?(kit&selected.bit?'Салгах':'Суурилуулах'):player.balance<selected.price?'Оноо хүрэхгүй':confirming?'Батлах · '+selected.price:'Авах · '+selected.price}
                </button>
              {:else}
                <span>Сэлбэг сонгож туршаарай</span>
              {/if}
            </div>
            <div class="parts">
              {#each model.parts as part}
                <button data-nav class:active={selected===part} disabled={busy} on:click={()=>inspect(part)}>
                  <Mark icon={part.icon}/>
                  <span>{part.name}</span>
                  <b>{kit&part.bit?'✓ Суурилсан':player?.coast.owned.includes(part.id)?'Авсан':part.price+' оноо'}</b>
                </button>
              {/each}
              <button class="launch" disabled={busy} on:click={()=>openPanel('race',true)}>{trial?'Турших':'Уралдах'} <Mark icon="right"/></button>
            </div>
          </div>
        {:else if panel==='paint'}
          <div class="rack spray">
            <strong>{model.name} <i> / </i> {finishes[colors.indexOf(paint)]}</strong>
            <div>
              {#each colors as c,i}
                <button data-nav aria-label={finishes[i]} aria-pressed={paint===c} class:chosen={paint===c} style:background={c} on:click={()=>repaint(c)}></button>
              {/each}
              <button class="launch" on:click={()=>openPanel('race')}>Уралдах <Mark icon="right"/></button>
            </div>
          </div>
        {:else}
          <div class="guide">
            <p><kbd>A / D</kbd> Чиглүүлэх</p>
            <p><kbd>S</kbd> Тоормослох</p>
            <p><kbd>SHIFT + A / D</kbd> Гар тоормос • Дрифт</p>
            <p><kbd>V</kbd> Камер солих</p>
            <p><kbd>SPACE</kbd> Нитро · 40%</p>
            <p><kbd>GAMEPAD</kbd> LS • A / B • LT</p>
            <p>Машин автоматаар хурдална. Эргэхдээ тоормослож эсвэл өрсөлдөгчийн араас ойрхон дагаж нитрогоо цэнэглээрэй.</p>
            <button data-nav class="launch" on:click={()=>openPanel('race')}>Уралдах <Mark icon="right"/></button>
          </div>
        {/if}
      {/key}
      {#if panel==='home'}
        <div class="track"><Mark icon="race"/><span>BREAKWATER<small>2 ТОЙРОГ • {(2*LAP/1000).toFixed(2)} КМ</small></span></div>
      {/if}
      {#if panel!=='guide'}
        <button class="turn" aria-label="Машин эргүүлэх" on:click={()=>angle+=Math.PI/2}>
          <Mark icon="turn"/>{#if panel==='home'}<span>{model.name}</span>{/if}
        </button>
      {/if}
      {#if err}<span role="alert">{err}</span>{/if}
    {:else if phase==='intro'}
      <div class="cine gridIntro">
        <div class="chapter"><small>BREAKWATER • 02 ТОЙРОГ</small><strong>{model.name}</strong>
          <span>ДРИФТ + НИТРО • 3 ХОСЛОЛ ХИЙ</span>
        </div>
        <div class="lineup">
          {#each [s.cars[2],s.cars[1],s.cars[0],s.cars[3]] as rival,i}
            <div class:mine={rival===me}><b>0{i+1} &nbsp; {rival.name}</b><span>{rival.spec.name}</span></div>
          {/each}
        </div>
        <button on:click={countdown}>Алгасах <Mark icon="right"/></button>
      </div>
    {:else if phase==='play'||phase==='count'}
      <div class="position">
        <strong>{rank(s)}<i>/4</i></strong>
        <div><b>{Math.min(2,1+Math.floor(me.d/LAP))}/2 ТОЙРОГ</b><span>{time(s.frame/HZ)}{gamepad?' • PAD':''}</span></div>
      </div>
      <svg class="map" viewBox="-197 -185 420 380" aria-hidden="true">
        <polygon points={route} fill="none" stroke="#111725" stroke-width="33"/>
        <polygon points={route} fill="none" stroke="#f1f5fa" stroke-width="15"/>
        {#each [...s.cars].reverse() as car}
          {@const loc=road(car.d)}
          <circle cx={loc.x} cy={loc.z} r={car===me?25:17} fill={car===me?'#ffdb32':'#ff3950'} stroke="#121828" stroke-width="6"/>
        {/each}
      </svg>
      <div class="pace">
        <div><strong>{Math.round(me.v*3.6)}</strong> КМ/Ц</div>
        <div class="tank"><div style:width={me.nitro+'%'}></div></div>
        <small><Mark icon="nitro"/> НИТРО {Math.floor(me.nitro)}%</small>
      </div>
      {#if phase==='count'}
        <div class="count"><div class="lights">{#each [3,2,1] as n}<i class:on={count<=n}></i>{/each}</div>{count}<small>A / D · Эргэх &nbsp; Shift · Дрифт &nbsp; Space · Нитро</small></div>
      {:else}
        {#if turn}<strong class="hint" aria-label={turn===1?'Баруун эргэлт':'Зүүн эргэлт'}>{turn===1?'❯❯❯':'❮❮❮'}</strong>{/if}
        {#if s.record.split&&s.frame-s.record.split<70}
          <strong class="split">2 / 2 • {time(s.record.split/HZ)}</strong>
        {:else if s.record.combo>=2}
          <strong class="split">×{s.record.combo} ХОСЛОЛ</strong>
        {/if}
        <strong class="event">{me.hit?'МӨРГӨЛТ':me.drift?'ДРИФТ +':me.boost?'НИТРО':me.draft?'САЛХИНЫ СҮҮДЭР':s.frame<25?'GO!':seconds<=10?seconds+' с':''}</strong>
      {/if}
      <div class="pad">
        {#each controls as [m,icon,label]}
          <button class:down={pressed&m} class:ready={m===16&&me.nitro>=40} aria-label={label} on:pointerdown={e=>press(e,m)} on:lostpointercapture={release} on:pointercancel={release} on:pointerup={release} on:contextmenu|preventDefault={()=>{}}>
            <Mark {icon}/>{#if m>=8}<small>{label}</small>{/if}
          </button>
        {/each}
      </div>
    {:else if phase==='finish'}
      <div class="cine winShot">
        <div class="chapter"><small>{model.name} • BREAKWATER</small><strong>{s.won?'ТҮРҮҮЛЛЭЭ!':seconds<=0?'ХУГАЦАА ДУУСЛАА':rank(s)+'-Р БАЙР'}</strong>
          <span>{time((me.arrival??s.frame)/HZ)}</span>
        </div>
        <button disabled={!settled} on:click={showResults}>{settled?'Үр дүн':'Шалгаж байна…'} <Mark icon="right"/></button>
      </div>
    {:else if phase==='result'}
      <div class="end recap">
        <small>BREAKWATER • {model.name}</small>
        <h2>{s.won?'Түрүүллээ!':seconds<=0?'Хугацаа дууслаа':rank(s)+'-р байр'}</h2>
        <b class="payout">{rated?'Үнэлгээ '+(err?'—':s.won?'+15':'−5'):'Дасгал'} {earned?' · +'+earned+' оноо':''}</b>
        <ol class="standings">
          {#each [...s.cars].sort((a,b)=>(a.arrival??Infinity)-(b.arrival??Infinity)||b.d-a.d) as car,i}
            <li class:mine={car===me}><span>{i+1}. {car.name} <small>{car.spec.name}</small></span>
              <span>{car.arrival===null?Math.ceil(FINISH-car.d)+' м үлдсэн':time(car.arrival/HZ)}</span></li>
          {/each}
        </ol>
        <div class="raceStats">
          <span>01 <b>{s.record.split?time(s.record.split/HZ):'—'}</b></span>
          <span>02 <b>{me.arrival?time((me.arrival-s.record.split)/HZ):'—'}</b></span>
          <span>Хурд <b>{Math.round(s.record.top*3.6)} км/ц</b></span>
          <span>Дрифт <b>{(s.record.drift/HZ).toFixed(1)} с</b></span>
          <span>Нитро <b>×{s.record.bursts}</b></span>
          <span>Хослол <b>{s.record.best>=3?'✓':''} ×{s.record.best}</b></span>
        </div>
        {#if bestTime}<span class="pb">{bestNow?'Шинэ рекорд':'Шилдэг хугацаа'} • {time(bestTime/HZ)}</span>{/if}
        {#if err}<span>{err}</span>{/if}
        <div class="postActions">
          <button class="launch" on:click={()=>reset()}>Дахин</button>
          <button on:click={()=>reset(true)}>Гараж</button>
          <button on:click={()=>phase='credits'}>Бүтээгчид</button>
        </div>
      </div>
    {:else if phase==='credits'}
      <div class="end recap credits">
        <div class="wordmark"><span>TURBO</span><em>COAST</em></div>
        <div class="roll">
          <b>RBX MN • BREAKWATER</b>
          <small>3D ЗАГВАР • ЗАМ</small><b>Blender • Turbo Coast</b>
          <small>ТОГЛООМЫН ХӨДӨЛГҮҮР</small><b>Three.js • WebGL</b>
          <small>ИНТЕРФЭЙС • ҮСГИЙН ХЭВ</small><b>Svelte • Roboto Condensed</b>
          <small>ЖОЛООЧ</small><b>{player?.username||'Зочин'} • {model.name}</b>
          <strong>Тоглосонд баярлалаа!</strong>
        </div>
        <button class="launch" on:click={()=>phase='result'}>Буцах</button>
      </div>
    {:else}
      <div class="end">
        <div class="wordmark"><span>TURBO</span><em>COAST</em></div>
        {err||'Зам ачаалж байна…'}
      </div>
    {/if}
  </div>
</dialog>
<style>
  dialog{--sun:#ffda26;--cyan:#51eaff;--edge:clamp(20px,5vw,110px);--ink:#0b1120;--top:clamp(21px,5dvh,70px);
    font:700 16px/1.12 'Roboto Condensed Variable',sans-serif;letter-spacing:.01em;color:#fff;background:var(--ink);padding:0;margin:0;
    inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;border:0;overflow:hidden;overscroll-behavior:contain;font-variant-numeric:tabular-nums}
  dialog::backdrop{background:#080b15}
  .screen{position:relative;height:100%;width:100%;overflow:hidden;isolation:isolate;user-select:none;touch-action:none}
  .screen::before{content:'';inset:0;position:absolute;pointer-events:none;z-index:-1;background:linear-gradient(180deg,#040a1caf,transparent 25%,transparent 73%,#060c1aa8)}
  .garage .screen::before{background:linear-gradient(96deg,#040816ed 0%,#030611b3 18%,transparent 53%),linear-gradient(0deg,#010715db,transparent 32%,transparent 76%,#070b1799)}
  canvas{position:absolute;inset:0;width:100%;height:100%;z-index:-2;outline:0;touch-action:none}
  .garage canvas{cursor:grab}
  .garage canvas:active{cursor:grabbing}
  button{border:0;border-radius:0;font:inherit;text-transform:uppercase;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:.4em;padding:0;color:#fff;background:none;transition:color .13s,background .13s,translate .15s;touch-action:manipulation}
  button:hover:enabled{color:var(--sun)}
  button:active:enabled{translate:0 3px}
  button:disabled{opacity:.6;cursor:default}
  button:focus-visible{outline:3px solid var(--cyan);outline-offset:4px}
  p,small{color:inherit;margin:0}
  .rules p{margin-top:.24em}
  strong,h2,b,em{font-weight:950}
  i,em{color:var(--sun);font-style:inherit}
  small{display:block;font-size:.65em;font-style:normal;letter-spacing:.06em}
  .menu,.mast,.turn,.track,.stack,.guide,.rack,.deck,.stats,.position,.map,.pace,.pad,.event,.hint{position:absolute}
  .menu{right:var(--edge);top:var(--top);z-index:4;display:flex;gap:6px;align-items:stretch;transform:skewX(-9deg);font-size:clamp(15px,1.34vw,23px)}
  .menu button,.menu span{background:#0c1020dd;min-width:2.25em;height:2.25em;display:flex;align-items:center;justify-content:center;font-weight:900}
  .menu span{padding:0 .65em}
  .menu .cash em{background:var(--sun);font-weight:950;color:#111827;padding:.1em .27em;margin-right:.35em;font-size:.8em}
  .menu .elo{color:var(--sun)}
  .menu button:hover{background:var(--sun);color:var(--ink)}
  .mast{left:var(--edge);top:var(--top)}
  .wordmark{position:relative;isolation:isolate;text-align:left;width:max-content;font-size:clamp(43px,min(7.25vw,11.6dvh),150px);line-height:.76;font-weight:1000;letter-spacing:-.068em;transform:skew(-13deg) rotate(-3deg);text-shadow:.04em .055em #090c14,-.018em -.012em #090c14;-webkit-text-stroke:.018em}
  .wordmark span,.wordmark em{display:block}
  .wordmark em{padding-left:.19em}
  .wordmark::before{content:'';position:absolute;inset:44% -10% -7% -2%;background:#e6302c;z-index:-1;clip-path:polygon(8% 14%,99% 0%,96% 19%,100% 12%,88% 91%,0% 100%,6% 77%,2% 80%)}
  .wordmark::after{content:'';position:absolute;top:3%;width:.51em;height:.69em;right:-.4em;background:repeating-linear-gradient(90deg,#fff 0 19%,transparent 19% 38%)}
  .club{font-weight:900;font-size:clamp(10px,1vw,17px);letter-spacing:.19em;margin-top:1.6em}
  .club i{background:var(--sun);width:.9em;height:.86em;transform:skew(-15deg);display:inline-block}
  .back{font-size:clamp(14px,1.3vw,20px);letter-spacing:.1em;min-height:35px}
  h2{font-size:clamp(38px,min(6vw,9dvh),108px);text-transform:uppercase;letter-spacing:-.035em;font-style:italic;line-height:.98;margin:.22em 0;text-shadow:2px 3px #050917}
  .stack{display:flex;flex-direction:column;align-items:flex-start;gap:5px;left:var(--edge);top:52%;transform:translateY(-45%);animation:enter .26s ease-out}
  .stack button{font-size:clamp(25px,min(3.45vw,6.55dvh),82px);font-weight:950;line-height:1.07;background:#080b14e6;padding:.09em .48em .12em .23em;gap:.36em;letter-spacing:-.028em;transform:skewX(-9deg)}
  .stack :global(svg){font-size:.65em}
  .stack small{font-size:.51em;padding:0 .25em;color:var(--sun)}
  .stack button.active,.launch,.inspect button,.parts button.active,.stack button:hover:enabled{background:var(--sun);color:var(--ink)}
  .stack button.active{translate:.20em 0;box-shadow:.16em 0 var(--ink),.25em 0 var(--sun),.31em 0 var(--ink),.4em 0 var(--sun)}
  .stack button.active small,.stack button:hover:enabled small{color:inherit}
  .stack button.active:focus-visible{outline:none}
  .stack button.active:focus-visible{color:#080d17}
  .turn,.track{bottom:var(--top);display:flex;align-items:center;gap:.6em}
  .track{left:var(--edge);font-size:clamp(18px,1.7vw,32px);font-style:italic;font-weight:950}
  .track :global(svg){color:var(--sun);width:1.75em;height:1.75em}
  .track small{color:#c3cedc;letter-spacing:.1em}
  .turn{right:var(--edge);font-weight:950;font-style:italic;font-size:clamp(24px,3.3vw,64px);letter-spacing:-.02em;text-shadow:2px 3px #060a16}
  .turn :global(svg){background:#050918ac;padding:6px;width:46px;height:46px;border:1px solid #fff6}
  .stack~.deck~.turn,.tuning .turn{bottom:32%}
  .modes{top:44%}
  .deck,.rack{bottom:var(--top);left:var(--edge);right:var(--edge);animation:enter .27s ease-out}
  .deck,.inspect,.parts,.spray>div{display:flex;gap:clamp(8px,1.2vw,22px);align-items:center;justify-content:space-between}
  .rules{max-width:54vw;font-size:clamp(16px,1.55vw,24px);text-shadow:0 2px 4px #040817;line-height:1.32}
  .rules strong,.rack strong{font-size:1.3em;letter-spacing:.02em;font-style:italic;text-transform:uppercase}
  .rules small{color:var(--sun);font-size:.8em}
  .launch,.inspect button{font-weight:950;transform:skew(-9deg);font-size:clamp(21px,2.25vw,45px);padding:.36em 1em;min-height:45px;box-shadow:0 4px #b87305;white-space:nowrap}
  button.launch:hover:enabled,.inspect button:hover:enabled,.parts button.active:hover:enabled{background:white;color:var(--ink)}
  .inspect{justify-content:flex-start;line-height:1.23;margin-bottom:14px;font-size:clamp(15px,1.35vw,25px);text-shadow:0 1px 4px #000}
  .inspect strong{display:block}
  .inspect button{font-size:1em}
  .stats{top:38%;left:var(--edge);width:20vw;max-width:440px;transform:skew(-6deg)}
  .stats>div{display:flex;justify-content:space-between;text-transform:uppercase;font-size:clamp(15px,1.27vw,24px)}
  .meter,.tank{background:#d4dcf149;height:9px;margin:.35em 0 1.12em}
  .meter span,.tank div{background:white;height:100%;transition:width .22s}
  .meter span.enhanced,.tank div{background:var(--cyan)}
  .parts,.spray>div{gap:9px;align-items:stretch}
  .parts button:not(.launch){flex:1;display:grid;grid-template-columns:auto 1fr;text-align:left;column-gap:.75em;row-gap:.1em;font-size:clamp(13px,1.16vw,23px);padding:.94em .81em;transform:skewX(-7deg);font-weight:900}
  .parts button:not(.active,.launch){background:#080d19db;border-top:2px solid #778397}
  .parts button :global(svg){grid-row:span 2;font-size:2em}
  .parts button b{font-size:.9em;opacity:.83}
  .spray>div{margin-top:1em}
  .spray button:not(.launch){min-height:50px;flex:1;transform:skewX(-9deg);border:2px solid #080c19}
  .spray .chosen{outline:3px solid white;outline-offset:1px;translate:0 -6px}
  .guide{top:28%;left:var(--edge);background:#070b16e6;padding:1.2em;max-width:min(40vw,470px);font-size:clamp(15px,1.32vw,22px);line-height:1.3}
  .guide p{margin-bottom:.73em}
  kbd{display:inline-block;min-width:6em;color:var(--sun);font:900 1em 'Roboto Condensed Variable'}
  [role=alert]{position:absolute;top:20%;left:50%;translate:-50%;background:#a62928;padding:10px 16px}
  @keyframes enter{from{opacity:0;translate:-22px 0}}

  .position,.pace,.event,.hint{font-style:italic;font-weight:950;text-shadow:1px 3px 3px #0608189c}
  .position,.pace{display:flex;gap:14px;align-items:center}
  .position{left:4%;top:4%;line-height:1}
  .position strong,.pace strong{font-size:clamp(44px,5.7vw,116px);letter-spacing:-.068em}
  .position strong i{font-size:.44em;letter-spacing:0}
  .position div{display:grid;gap:.25em;font-size:clamp(16px,1.64vw,32px)}
  .position span{font-size:.83em;letter-spacing:.04em}
  .map{top:calc(5% + clamp(46px,6vw,120px));left:4%;width:clamp(90px,14vw,270px);filter:drop-shadow(0 3px 2px #07112a55)}
  .racing .menu{top:4%;right:4%}
  .pace{right:4.4%;bottom:6%;display:block;text-align:right;font-size:clamp(15px,1.65vw,31px);width:clamp(164px,18vw,388px);line-height:1}
  .pace small{color:var(--cyan);letter-spacing:.06em;font-size:.78em}
  .tank{height:clamp(10px,1.12vw,19px);transform:skewX(-16deg);margin:.3em 0;mask-image:repeating-linear-gradient(90deg,black 0 5.32%,transparent 5.32% 6.25%)}
  .tank div{transition:width .075s linear}
  .event,.hint{left:50%;transform:translateX(-50%);font-size:clamp(18px,2.1vw,50px);color:var(--sun)}
  .hint{background:#040917ba;padding:.02em .45em;top:6%;font-style:normal}
  .event{top:16%;text-align:center}
  .pad{display:none;bottom:max(22px,env(safe-area-inset-bottom));left:4%;right:4%;gap:10px;pointer-events:none}
  .pad button{font-size:clamp(29px,5vw,54px);width:clamp(64px,10vw,116px);aspect-ratio:1.15;background:#070d23a8;border:2px solid #ffffffa8;border-radius:30%;touch-action:none;pointer-events:auto;flex-direction:column;gap:0}
  .pad small{font-size:11px}
  .pad .ready{background:#1ca7cfb8}
  .pad button.down{color:var(--ink);background:var(--sun)}
  .pad button:nth-child(3){margin-left:auto}
  .count,.end{position:absolute;inset:0;display:grid;gap:12px;place-content:center;text-align:center;background:#040917a6;text-shadow:0 3px 5px #020817}
  .count{font-size:clamp(72px,16vh,200px);pointer-events:none;line-height:1;font-style:italic;font-weight:950;background:#0306122b}
  .count small{font-size:clamp(13px,1.55vw,23px)}
  .end .wordmark{margin:0 auto .35em}
  .standings{display:grid;list-style:none;gap:4px;margin:0;padding:0;width:min(380px,80vw);font-size:clamp(16px,1.55vw,26px)}
  .standings li{background:#0c1326e6;padding:.61em 1em;display:flex;justify-content:space-between;transform:skew(-6deg)}
  .standings li.mine{background:#ffd426;color:#101725;text-shadow:none}
  @media (any-pointer:coarse),(max-width:900px){
    .pad{display:flex}
    .pace{bottom:calc(max(24px,env(safe-area-inset-bottom)) + clamp(64px,10vw,116px))}
    .count small{display:none}
  }
  @media(max-width:1000px){
    dialog{--edge:4vw}
    .parts button:not(.launch){grid-template-columns:1fr;justify-items:center;padding:.41em .18em}
    .parts button :global(svg){font-size:1.62em}
    .stats{width:24vw}
  }
  @media(min-aspect-ratio:21/20) and (max-height:590px){
    dialog{--top:4dvh}
    .wordmark{font-size:10dvh}
    .club{font-size:8px;margin-top:1.2em}
    .stack{gap:3px;top:53%}
    .stack button{font-size:clamp(18px,6.12dvh,32px);min-height:32px}
    .modes{top:43%}
    .menu button,.menu span{font-size:14px}
    .launch{min-height:36px;padding:.28em .66em;font-size:19px}
    .rules{font-size:13px;max-width:65vw}
    .rules strong{font-size:1.18em}
    .turn,.track{font-size:17px}
    .back{min-height:25px;font-size:12px}
    h2{font-size:7dvh}
    .turn :global(svg){width:36px;height:36px}
    .guide{top:23%;font-size:13px;max-width:52vw;padding:.7em}
    .guide p{margin-bottom:.4em}
    .stats{top:26%}
    .stats>div,.inspect,.parts button:not(.launch){font-size:12px}
    .meter{margin:.18em 0 .55em;height:6px}
    .inspect{margin-bottom:7px}
    .inspect button{min-height:33px}
    .parts button:not(.launch){padding:.27em .22em}
    .parts button :global(svg){font-size:1.33em}
    .spray button:not(.launch){min-height:36px}
    .pace{bottom:auto;top:max(53px,16%);width:132px;font-size:13px}
    .position strong,.pace strong{font-size:34px}
    .position div{font-size:15px}
    .map{width:75px}
    .event{top:20%}
    .end{gap:6px}
    .standings li{padding:.32em .75em}
    .hint{top:4%}
    .pad{bottom:12px}
  }
  @media(max-aspect-ratio:21/20){
    dialog{--top:max(20px,env(safe-area-inset-top));--edge:5vw}
    .garage .screen::before{background:linear-gradient(0deg,#040716ed 0%,#020616aa 31%,transparent 57%,transparent 68%,#050818b3)}
    .wordmark{font-size:clamp(30px,8.9vw,62px)}
    .club{font-size:8px;letter-spacing:.12em}
    .menu{font-size:clamp(11px,2.8vw,16px);gap:3px}
    .menu button{min-width:33px;height:33px}
    .menu span{height:33px;padding:0 .44em}
    .menu .cash em{display:none}
    .back{min-height:33px;font-size:13px}
    h2{font-size:clamp(29px,7.7vw,65px);margin-top:.4em}
    .turn{bottom:auto;top:46%;font-size:19px}
    .turn :global(svg){width:36px;height:36px}
    .stack~.deck~.turn,.tuning .turn{bottom:auto}
    .stack{top:auto;bottom:13%;gap:5px;transform:none}
    .stack button{font-size:clamp(21px,min(7.5vw,4.1dvh),42px);min-height:clamp(36px,5.5dvh,61px);padding:0 .52em 0 .3em}
    .modes{bottom:27%;gap:3px}
    .modes button{font-size:clamp(20px,3.4dvh,34px)}
    .deck,.rack{bottom:max(4%,env(safe-area-inset-bottom))}
    .deck{display:grid;gap:13px}
    .track{bottom:4%;font-size:17px}
    .rules{max-width:none;font-size:clamp(13px,1.9dvh,23px)}
    .rules strong{font-size:1.12em}
    .guide{top:auto;bottom:4%;right:var(--edge);font-size:clamp(13px,1.95dvh,23px);max-width:none;padding:.85em}
    .guide .launch{width:100%}
    .stats{top:53%;width:89vw;display:grid;grid-template-rows:auto auto;grid-auto-flow:column;grid-auto-columns:1fr;column-gap:11px}
    .stats>div{font-size:clamp(11px,2.7vw,19px)}
    .meter{margin:.26em 0 0;height:6px}
    .parts,.spray>div{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
    .spray button:not(.launch){margin-bottom:8px}
    .parts .launch,.spray .launch{grid-column:1/-1;margin-top:9px}
    .parts button:not(.launch){font-size:clamp(11px,2.75vw,18px);grid-template-columns:1fr;justify-items:center;text-align:center;transform:none;display:flex;flex-direction:column;align-items:center;padding:.5em .18em;min-height:71px}
    .parts button :global(svg){font-size:2em}
    .inspect{font-size:clamp(13px,3vw,18px);justify-content:space-between;margin-bottom:15px}
    .inspect strong{font-size:1.1em}
    .inspect button{padding:.5em;min-height:40px}
    .position{gap:7px}
    .position strong,.pace strong{font-size:clamp(39px,9vw,69px)}
    .position div{font-size:clamp(14px,3vw,22px)}
    .pace{top:calc(4% + 46px);bottom:auto;width:32%;font-size:13px}
    .map{width:24%;top:calc(4% + 53px)}
    .hint{top:15%}
    .event{top:24%;font-size:16px}
    .pad button{width:20.5%;aspect-ratio:1}
    .pad{bottom:max(4%,env(safe-area-inset-bottom));gap:6px}
    @media(max-height:680px){
      .parts button:not(.launch){min-height:54px;font-size:10px}
      .parts button :global(svg){font-size:1.65em}
      .launch{min-height:36px;padding:5px 15px;font-size:18px}
      .rules{font-size:12px}
      .modes{bottom:25%}
      .inspect{margin-bottom:6px}
      .inspect button{min-height:30px}
      .guide p{margin-bottom:4px}
    }
  }
  @media(prefers-reduced-motion:reduce){
    .stack,.deck,.rack{animation:none}
    button,.meter span,.tank div{transition:none}
  }
  .garage .home{top:55%}
  .home button{font-size:clamp(23px,min(3vw,5.8dvh),78px)}
  .spec,.showcase,.chapter,.lineup,.cine button,.split{position:absolute}
  .spec{left:var(--edge);top:26%;width:24%;transform:skew(-5deg);text-shadow:1px 2px 3px #020915}
  .spec small,.recap>small,.chapter small{font-size:clamp(12px,1.2vw,23px);color:var(--sun);text-transform:uppercase}
  .spec strong{display:block;font-size:clamp(24px,min(3.4vw,6vh),70px);text-transform:uppercase;letter-spacing:-.035em;margin-bottom:.24em}
  .numbers{display:grid;gap:clamp(5px,1.25dvh,15px)}
  .numbers>div{font-size:clamp(13px,1.16vw,23px);display:flex;justify-content:space-between;flex-wrap:wrap;text-transform:uppercase}
  .numbers .meter{width:100%;margin:.18em 0 0;height:5px;display:flex}
  .numbers .meter span{background:var(--cyan)}
  .showcase{bottom:max(2.7%,env(safe-area-inset-bottom));left:var(--edge);right:var(--edge)}
  .carActions,.cars,.postActions,.raceStats span,.lineup>div{display:flex;align-items:center;gap:8px}
  .carActions{justify-content:flex-end;margin-bottom:.82em}
  .carActions>span{margin-right:auto;font-style:italic;font-size:1.25em}
  .carActions button,.postActions button,.cine button{font-size:clamp(15px,1.4vw,25px);transform:skew(-7deg);padding:.65em 1.1em;font-weight:950;min-height:38px}
  .carActions button:not(.launch),.postActions button:not(.launch),.cine button{background:#121829e8;border:1px solid #ffffff5c}
  .cars{overflow-x:auto;touch-action:pan-x;align-items:stretch;scroll-snap-type:x proximity;scrollbar-width:thin;scrollbar-color:#ffda26 #091021;overscroll-behavior-x:contain}
  .cars button{position:relative;display:grid;grid-template-rows:auto 1fr auto;text-align:left;align-items:center;justify-content:stretch;gap:0;background:linear-gradient(145deg,#34445bee,#060c1be8);border:2px solid transparent;flex:1 0 max(112px,calc((100% - 56px)/8));scroll-snap-align:center;overflow:hidden;font-size:clamp(12px,1.04vw,26px);font-style:italic;font-weight:900}
  .cars button.current{border-color:var(--sun);background:linear-gradient(145deg,#a27a0c,#503710)}
  .cars button.current span{color:var(--sun)}
  .cars span,.cars small{padding:.31em .45em;white-space:nowrap}
  .cars small{background:#070e1c99;font-size:.8em}
  .cars img{width:100%;height:clamp(46px,8vh,144px);object-fit:contain}
  .cars button:hover:enabled{background-color:#495364;transform:none;filter:brightness(1.19)}
  .fleet .turn{bottom:auto;top:16%}
  .cam[aria-pressed=true]{color:var(--sun)}
  .cine{position:absolute;inset:0;border-block:6.5vh solid #050b13;pointer-events:none;background:linear-gradient(0deg,#040916bb,transparent 44%,transparent 67%,#080f2177)}
  .chapter{left:var(--edge);bottom:7%;font-style:italic;font-size:clamp(14px,1.36vw,28px);text-shadow:2px 2px 6px black;animation:enter .32s ease-out}
  .chapter strong{display:block;font-size:clamp(34px,5vw,108px);text-transform:uppercase;letter-spacing:-.03em}
  .cine button{bottom:7%;right:var(--edge);pointer-events:auto}
  .lineup{left:var(--edge);top:9%;display:grid;gap:3px;font-size:clamp(14px,1.27vw,30px);min-width:22%;transform:skew(-6deg)}
  .lineup>div{background:#090d18d4;padding:.5em .75em;justify-content:space-between;gap:2.2em;animation:enter .42s ease-out backwards}
  .lineup>div:nth-child(2){animation-delay:.14s}
  .lineup>div:nth-child(3){animation-delay:.28s}
  .lineup>div:nth-child(4){animation-delay:.42s}
  .lineup>div.mine{background:var(--sun);color:var(--ink)}
  .lights{display:flex;gap:.072em;justify-content:center}
  .lights i{background:#121624;border-radius:50%;width:.26em;height:.26em;border:3px solid #080915}
  .lights i.on{background:#ff2639;box-shadow:0 0 24px #ff3525}
  .split{top:22%;left:50%;translate:-50%;padding:.3em .65em;color:var(--cyan);background:#060a18c9;font-size:clamp(15px,1.27vw,29px);font-style:italic}
  .end.recap{padding:5dvh var(--edge);gap:clamp(6px,1.4dvh,24px);overflow:auto;place-content:safe center start;text-align:left;background:linear-gradient(90deg,#050b19f5,#0a1125ad 41%,transparent 73%)}
  .recap h2{margin:0;font-size:clamp(34px,min(5vw,8vh),90px)}
  .recap .payout,.pb{color:var(--sun);font-weight:900;font-size:clamp(16px,1.46vw,27px)}
  .recap .standings{width:min(45vw,612px);font-size:clamp(15px,1.36vw,28px)}
  .recap .standings small{display:inline;margin-left:.6em}
  .raceStats{display:grid;grid-template-columns:1fr 1fr;gap:4px;font-size:clamp(14px,1.17vw,24px)}
  .raceStats span{background:#0a1224d0;justify-content:space-between;padding:.48em}
  .raceStats b{color:var(--cyan)}
  .postActions{margin-top:.5em}
  .postActions button{flex:1;white-space:nowrap;padding:.58em}
  .credits{text-align:center!important}
  .roll{display:grid;gap:.42em;font-size:clamp(16px,2.1vw,34px);animation:credits 2.5s ease-out}
  .roll small{color:var(--sun)}
  @keyframes credits{from{opacity:0;translate:0 50px}}
  @media(max-height:590px) and (min-aspect-ratio:21/20){
    .home button{font-size:clamp(17px,5.4vh,30px);min-height:29px}
    .spec{top:24%;width:30%}
    .spec strong{font-size:21px}
    .spec small,.numbers>div{font-size:10px}
    .numbers{grid-template-columns:1fr 1fr;gap:7px}
    .numbers>div{display:block}
    .numbers b{display:block}
    .numbers .meter{height:3px}
    .cars button{flex-basis:104px;font-size:11px}
    .cars span,.cars small{padding:.11em .31em}
    .cars img{height:38px}
    .carActions button,.postActions button{font-size:14px;min-height:30px;padding:.4em .7em}
    .carActions{margin-bottom:.33em}
    .spray>div{gap:5px}
    .lineup>div{padding:.32em}
    .end.recap{gap:5px;padding-block:3vh}
    .raceStats{grid-template-columns:repeat(3,1fr)}
    .raceStats span{display:block;font-size:12px;padding:.25em}
    .raceStats b{display:block}
    .recap .standings li{padding:.24em .62em}
    .recap .standings{width:48vw}
    .postActions{margin-top:.13em}
    .roll{font-size:14px;gap:.15em}
    .guide{font-size:12px;line-height:1.08;top:20%}
    .split{top:29%}
  }
  @media(max-aspect-ratio:21/20){
    .garage .home{top:auto;bottom:11%}
    .home button{font-size:clamp(18px,3.46vh,36px);min-height:clamp(30px,5.05vh,57px)}
    .fleet .turn{top:14%}
    .fleet .mast h2{display:none}
    .spec{top:9%;width:90%;transform:none}
    .spec strong{font-size:clamp(20px,4vh,42px)}
    .numbers{position:absolute;top:39dvh;left:0;right:0;grid-template-columns:repeat(3,1fr);gap:12px}
    .numbers>div{display:block;font-size:clamp(11px,2.68vw,20px)}
    .numbers b{display:block;font-size:1.2em}
    .numbers .meter{height:5px}
    .cars button{flex-basis:31%;font-size:clamp(12px,2.9vw,20px)}
    .carActions button,.postActions button{font-size:15px;padding:.52em .8em}
    .spray>div{grid-template-columns:repeat(6,1fr)}
    .spray button:not(.launch){min-height:34px}
    .cine button{bottom:3%}
    .chapter{bottom:13%}
    .lineup{top:7%;width:74%}
    .split{top:29%;font-size:13px}
    .end.recap{place-content:safe center center;background:#040a1cc4}
    .recap .standings{width:88vw}
    .recap .standings small{display:block;margin:0}
    .postActions button{padding:.51em .15em}
    .raceStats{font-size:13px}
    .track{bottom:2%}
    .guide{max-height:51vh;overflow-y:auto}
  }
  @media(prefers-reduced-motion:reduce){.chapter,.lineup>div,.roll{animation:none}}
</style>
