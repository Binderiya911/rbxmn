<script>
  export let day = 1;
  export let tickets = 0;
  export let icon = '';
</script>

<svg aria-hidden="true" class="loot" viewBox={icon?'0 0 80 80':'0 0 120 100'} fill="none" stroke-linejoin="round" stroke-linecap="round">
  {#if icon==='fire'}
    <path d="M28 5Q62 12 56 40Q66 38 65 22C86 54 63 76 40 76C7 76 4 43 20 30Q19 41 27 42Q40 27 28 5Z" fill="#ff6832" stroke="#61134e" stroke-width="5"/>
    <path d="M37 20Q55 36 49 51L61 42C70 78 15 85 21 48L30 55Q42 39 37 20Z" fill="#ffbf22"/>
    <path d="M41 46Q60 67 40 71Q23 69 41 46" fill="#fff69f"/>
    <path d="M40 14Q50 21 49 28" stroke="white" stroke-width="4"/>
  {:else if icon==='coupon'}
    <g transform="translate(40 40) rotate(-18) scale(.88)"><use href="#arcade-coupon"/></g>
  {:else if icon==='ticket'}
    <use href="#arcade-pass" transform="translate(40 40) rotate(-24) scale(.9)"/>
  {:else}
    <ellipse cx="60" cy="87" rx="43" ry="6" fill="#15124d" opacity=".21"/>
    <g class="glints" fill="white">
      <path d="M16 12L19 22L28 25L19 28L16 38L13 28L4 25L13 22Z"/>
      <path d="M99 5L102 12L109 15L102 17L99 25L96 17L89 15L96 12Z"/>
      <path d="M110 55L112 61L118 63L112 65L110 71L108 65L102 63L108 61Z"/>
    </g>
    {#if day===7}
      <g stroke="#421743" stroke-width="4">
        <path d="M15 61V31Q15 16 33 14L78 9Q100 8 103 25L106 52Z" fill="#ffe15d"/>
        <path d="M23 45V29Q23 23 34 22L78 17Q93 16 95 27V44Z" fill="#98402c"/>
        <use href="#arcade-pass" transform="translate(71 36) rotate(18) scale(.75)"/>
        <use href="#arcade-pass" transform="translate(48 34) rotate(-22) scale(.7)"/>
        <use href="#arcade-gold" transform="translate(80 54) scale(.53)"/>
        <path d="M13 48H107L101 86L22 90Z" fill="#ffac24"/>
        <path d="M22 56H99L95 78L27 82Z" fill="#b346ec"/>
        <path d="M24 60L96 56L96 65L25 70Z" fill="#ed8fff" stroke="none"/>
        <rect x="45" y="50" width="27" height="25" rx="6" fill="#ffda33"/>
        <path d="M59 57V67" stroke-width="6"/>
      </g>
    {:else}
      {#if day>=2}
        <use href="#arcade-stack" transform={'translate('+(day>3?35:49)+' 76) scale(.9)'}/>
      {/if}
      {#if day>=4}
        <use href="#arcade-stack" transform="translate(77 70) scale(1.06)"/>
        <use href="#arcade-stack" transform="translate(77 44) scale(1.06)"/>
      {/if}
      {#if day===6}
        <use href="#arcade-stack" transform="translate(35 49) scale(.9)"/>
        <use href="#arcade-gold" transform="translate(86 71) rotate(23) scale(.62)"/>
      {/if}
      {#if day===4}
        <use href="#arcade-coupon" transform="translate(59 36) rotate(-17) scale(1.03)"/>
      {/if}
      {#if tickets}
        <use href="#arcade-pass" transform={'translate('+(day===1?53:57)+' 40) rotate(-23) scale(1.03)'}/>
      {/if}
      <use href="#arcade-gold" transform={'translate('+(day===1?75:day<4?79:48)+' '+(day===2?58:65)+') rotate(13) scale('+(day===2?1:.84)+')'}/>
    {/if}
  {/if}
</svg>
<style>
  svg{width:100%;height:100%;display:block;overflow:visible;filter:drop-shadow(0 3px 0 #21135432)}
  .glints{animation:flash 2.3s ease-in-out infinite alternate;transform-origin:center}
  @keyframes flash{from{opacity:.4;transform:scale(.91)}to{opacity:1;transform:scale(1.04)}}
  @media(prefers-reduced-motion:reduce){.glints{animation:none}}
</style>
