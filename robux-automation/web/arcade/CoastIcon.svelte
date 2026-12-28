<script>
  export let icon;
</script>
<svg aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
  {#if icon==='race'}
    <path d="M6 44 14 6M13 8h31l-5 24H8"/>
    <path fill="currentColor" stroke="none" d="M13 8h8l-2 8h-8zm14 8 2-8h8l-2 8zm-8 0h8l-2 8h-8zm16 0h8l-2 8h-8zM9 24h8l-2 8H7zm16 0h8l-2 8h-8z"/>
  {:else if icon==='fleet'}
    <path d="M6 34V23l6-12h24l6 12v11H6zm0-11h36M10 34v5m28-5v5M12 28h5m14 0h5"/>
  {:else if icon==='camera'}
    <path d="M4 14h10l4-6h12l4 6h10v24H4z"/><circle cx="24" cy="26" r="8"/>
  {:else if icon==='tuning'}
    <path d="m30 5-1 10 5 4 9-3a12 12 0 0 1-15 12L13 43a6 6 0 0 1-8-8l15-15A12 12 0 0 1 30 5Z"/><circle cx="10" cy="38" r="1"/>
  {:else if icon==='paint'}
    <path d="M12 38 22 7l18 6-10 30zM20 13l18 6M15 31l18 6M28 8l1-5 7 2-1 6M6 6h10M9 12l5-2"/>
    <path fill="currentColor" stroke="none" d="m26 18-7 9 6 1-2 5 8-9-6-2z"/>
  {:else if icon==='guide'}
    <circle cx="24" cy="24" r="19"/><path d="M6 21h36M24 43V30l-7-9m7 9 7-9"/>
  {:else if icon==='Lights'}
    <path d="M5 35h38M10 30h28M14 30v5m20-5v5"/>
    {#each [10,24,38] as x}
      <circle cx={x} cy="22" r="6"/><path d={'M'+x+' 8v3'}/>
    {/each}
  {:else if icon==='Wing'}
    <path d="M7 14 42 6v8l-35 8zm6 7 3 10m13-14 3 11m-21 9 25-6 6 5-27 6zM4 10l3 17M39 5l5 13"/>
  {:else if icon==='Turbo'}
    <path d="M40 26A17 17 0 1 1 23 8h21v9H29"/><circle cx="22" cy="25" r="10"/>
    <path d="M22 25q5-2 3-9m-3 9q1 6 9 4m-9-4q-6-1-9 4m9-4q-1-5-7-6m7 6q-5 5-1 9m1-9 8-5"/>
  {:else if icon==='Tires'}
    <circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="13"/>
    {#each [0,72,144,216,288] as a}<path transform={'rotate('+a+' 24 24)'} d="M24 24v-12"/>{/each}
  {:else if icon==='sound'||icon==='muted'}
    <path fill="currentColor" d="M5 19h9l11-9v28L14 29H5z"/>
    {#if icon==='sound'}<path d="M32 16q7 8 0 16m6-22q12 14 0 28"/>{:else}<path d="m32 19 10 10m-10 0 10-10"/>{/if}
  {:else if icon==='turn'}
    <path d="M37 14C18 2-9 23 12 32q15 6 28-3m-1 9 3-11-12-1"/><path d="M24 16v9"/>
  {:else if icon==='left'||icon==='right'}
    <path stroke-width="6" d={icon==='left'?'M35 24H10l13 12M10 24l13-12':'M13 24h25L25 36M38 24 25 12'}/>
  {:else if icon==='drift'}
    <g transform="rotate(15 28 18)"><path d="M12 26V16l4-8h22l4 8v10H12zm0-10h30m-23 5h1m14 0h1"/></g>
    <path d="M10 28q15 4 4 8t-2 7m14-10q10 1 2 5t1 5"/>
  {:else if icon==='nitro'}
    <path fill="currentColor" stroke="none" d="M22 3h15L26 19h14L12 46l8-20H8Z"/>
  {:else if icon==='close'}
    <path d="m11 11 26 26M11 37l26-26" stroke-width="5"/>
  {/if}
</svg>
<style>svg{height:1.25em;width:1.25em;flex:none;vertical-align:middle}</style>
