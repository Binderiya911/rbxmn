<svg class="symbols" aria-hidden="true" width="0" height="0">
  <defs>
    <g id="arcade-coupon" stroke-linejoin="round" stroke-linecap="round" stroke="#491738" stroke-width="4">
      <path d="M-36 -23H36V-7C27 -7 27 7 36 7V23H-36V7C-27 7 -27 -7 -36 -7Z" fill="#ff4277"/>
      <path d="M-31 -17H31L-30 5Z" fill="#ff96b5" stroke="none"/>
      <path d="M-22 -18V18M22 -18V18" stroke="#ffd184" stroke-width="3" stroke-dasharray="4 6"/>
      <g stroke="white" stroke-width="5" fill="none">
        <path d="M-9 13L9 -13"/><circle cx="-9" cy="-8" r="4"/><circle cx="9" cy="8" r="4"/>
      </g>
    </g>
    <path id="arcade-star" d="M0 -17L5 -6L17 -5L8 4L11 16L0 10L-11 16L-8 4L-17 -5L-5 -6Z"/>
    <g id="arcade-gold" stroke="#692e18" stroke-width="4" stroke-linejoin="round">
      <circle cy="3" r="29" fill="#ef791c"/>
      <circle cy="-2" r="29" fill="#ffda29"/>
      <circle cy="-2" r="21" fill="#ffa514" stroke="#ed7811" stroke-width="2.5"/>
      <use href="#arcade-star" fill="#fff69d" stroke="#ce6718" stroke-width="2" transform="translate(0 -3)"/>
      <path d="M-22 -12Q-18 -23 -6 -25" stroke="white" stroke-width="4.5" fill="none"/>
    </g>
    <g id="arcade-stack" stroke="#773319" stroke-width="3.6">
      {#each [0,-9,-18] as y}
        <g transform={'translate(0 '+y+')'}>
          <path d="M-25 -6H25V3C24 17 -25 17 -25 3Z" fill="#ff9517"/>
          <path d="M-14 3V9M-9 4V10" stroke="#ffe879" stroke-width="3"/>
          <ellipse cy="-6" rx="25" ry="9" fill="#ffe743"/>
          <ellipse cy="-6" rx="15" ry="5" fill="#ffab13" stroke="#f29100" stroke-width="1.6"/>
        </g>
      {/each}
    </g>
    <g id="arcade-pass" stroke="#271953" stroke-width="4">
      <path d="M-35 -24H35Q41 -24 41 -18V-9A9 9 0 0 0 41 9V18Q41 24 35 24H-35Q-41 24 -41 18V9A9 9 0 0 0 -41 -9V-18Q-41 -24 -35 -24Z" fill="#1cb5ee"/>
      <path d="M-37 -18H37V-11Q31 -8 30 -2L-30 12Q-28 0 -37 -11Z" fill="#74ffff" stroke="none"/>
      <path d="M-24 -16H24V16H-24Z" fill="#45e5ff" stroke="#207dd4" stroke-width="2"/>
      <path d="M-28 -19V20M28 -19V20" stroke-dasharray="5 5" stroke-width="2.3"/>
      <use href="#arcade-star" fill="#ffdd3b" stroke-width="3"/>
      <path d="M-32 -19H-13" stroke="white" stroke-width="3"/>
    </g>
  </defs>
</svg>
<style>.symbols{position:absolute;pointer-events:none}</style>
