<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  // A mail sorting box seen from above, each lit pigeonhole is an unread message.
  let { lit = 0, on = true }: { lit?: number; on?: boolean } = $props();

  const uid = $props.id();
  const TOP = '0.866 0.5 -0.866 0.5 0';

  interface Block {
    x: number;
    y: number;
    w: number;
    d: number;
    from: number;
    to: number;
    kind?: string;
  }

  // the three visible sides of a block standing on the board
  function sides(b: Block) {
    const at = (x: number, y: number) => `${((x - y) * 0.866).toFixed(2)} ${((x + y) * 0.5 - b.to).toFixed(2)}`;
    return {
      top: `matrix(${TOP} ${-b.to})`,
      front: `matrix(0.866 0.5 0 1 ${at(b.x, b.y + b.d)})`,
      side: `matrix(0.866 -0.5 0 1 ${at(b.x + b.w, b.y + b.d)})`,
    };
  }

  const parcels: Block[] = [
    { x: 26, y: 26, w: 62, d: 56, from: 40, to: 74 },
    { x: 30, y: 112, w: 50, d: 62, from: 40, to: 60 },
  ];
  const sheets: Block[] = [
    { x: 122, y: 60, w: 126, d: 96, from: 40, to: 45 },
    { x: 116, y: 54, w: 126, d: 96, from: 47, to: 52 },
  ];
  const envelope: Block = { x: 112, y: 48, w: 136, d: 104, from: 54, to: 62 };
  const letters: Block[] = [0, 1, 2, 3, 4, 5].map((i) => ({
    x: 272 + i * 12,
    y: 40 + (i % 3) * 8,
    w: 3,
    d: 124 - (i % 3) * 14,
    from: 40,
    to: 66 + ((i * 5) % 3) * 5,
  }));
  const vents = Array.from({ length: 26 }, (_, i) => 24 + i * 12.4);
  const grille = Array.from({ length: 9 }, (_, i) => 190 + i * 10);
  const holes = Array.from({ length: 8 }, (_, i) => 12 + i * 32);
</script>

{#snippet block(b: Block, kind: string)}
  {@const s = sides(b)}
  <g class={kind}>
    <g transform={s.front}><rect width={b.w} height={b.to - b.from} class="f2" /></g>
    <g transform={s.side}><rect width={b.d} height={b.to - b.from} class="f3" /></g>
    <g transform={s.top}><rect x={b.x} y={b.y} width={b.w} height={b.d} class="f1" /></g>
  </g>
{/snippet}

<svg class="art" class:on viewBox="-275 -78 602 480" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id="{uid}-tp" x2="1" y2="1"><stop stop-color="#3a3a3a" /><stop offset="1" stop-color="#1c1c1c" /></linearGradient>
    <linearGradient id="{uid}-fr" x2="0" y2="1"><stop stop-color="#2a2a2a" /><stop offset="1" stop-color="#141414" /></linearGradient>
    <linearGradient id="{uid}-sd"><stop stop-color="#101010" /><stop offset="1" stop-color="#1b1b1b" /></linearGradient>
    <radialGradient id="{uid}-gl"><stop class="gl" stop-opacity=".5" /><stop class="gl" offset="1" stop-opacity="0" /></radialGradient>
    <radialGradient id="{uid}-sh"><stop stop-color="#000" stop-opacity=".9" /><stop offset="1" stop-color="#000" stop-opacity="0" /></radialGradient>
    <clipPath id="{uid}-in"><path transform="matrix({TOP} -66)" d="M12 12h336v196h-336z" /></clipPath>
    <!-- what stands in the box may rise over the far edges, never over the near ones -->
    <clipPath id="{uid}-over"><path d="M-169.74 44 121.24 212 290.98 114V34L0-134-169.74-36Z" /></clipPath>
  </defs>
  <ellipse cx="26" cy="306" rx="330" ry="120" fill="url(#{uid}-sh)" />

  <g transform="matrix(0.866 -0.5 0 1 51.96 264)">
    <rect width="300" height="66" fill="url(#{uid}-sd)" /><path d="M0 .5H300" class="edge" />
    {#each grille as x (x)}<path d="M{x} 22v26" class="slot" />{/each}
    <path d="M16 52h120" class="slot" />
  </g>

  <g transform="matrix({TOP} -66)">
    <rect width="360" height="300" rx="5" fill="url(#{uid}-tp)" />
    <rect x=".5" y=".5" width="359" height="299" rx="5" class="edge" />
  </g>

  <g clip-path="url(#{uid}-in)">
    <g transform="matrix({TOP} -66)"><rect x="12" y="12" width="336" height="196" class="pit" /></g>
    <g transform="matrix(0.866 0.5 0 1 0 -54)"><rect width="336" height="26" class="wall1" /></g>
    <g transform="matrix(0.866 -0.5 0 1 -169.74 44)"><rect width="196" height="26" class="wall2" /></g>
    <g transform="matrix({TOP} -40)">
      <rect x="12" y="12" width="336" height="196" class="board" />
      <path class="tr" d="M96 40h16M96 60h12M88 142h20v-20M180 158v50M196 158v50M212 158v50M150 12v36M176 12v36M202 12v36M252 84h16M252 100h16M252 116h16" />
      <circle cx="180" cy="104" r="130" fill="url(#{uid}-gl)" class="glow" />
    </g>
  </g>
  <g clip-path="url(#{uid}-over)">
  {#each parcels as p (p.x)}
    {@render block(p, 'parcel')}
    <g transform="matrix({TOP} {-p.to})">
      <path class="tape" d="M{p.x + p.w / 2} {p.y}v{p.d}M{p.x} {p.y + p.d / 2}h{p.w}" />
    </g>
  {/each}
  {#each sheets as s (s.x)}{@render block(s, 'sheet')}{/each}
  {@render block(envelope, 'envelope')}
  <g transform="matrix({TOP} {-envelope.to}) translate({envelope.x} {envelope.y})">
    <path class="fold" d="M6 {envelope.d - 6} 50 54M{envelope.w - 6} {envelope.d - 6} {envelope.w - 50} 54" />
    <path class="flap" d="M5 5 {envelope.w / 2} 62 {envelope.w - 5} 5" />
  </g>
  {#each letters as l, i (l.x)}
    {@render block(l, i < lit || (on && i % 2 === 0) ? 'letter is-on' : 'letter')}
  {/each}
  </g>

  <g transform="matrix({TOP} -66)">
    <path d="M12 12h336v196h-336z" class="rim" />
    {#each vents as x (x)}<path d="M{x} 226v52" class="slot" />{/each}
    <path d="M0 299.5H360" class="edge2" />
  </g>

  <g transform="matrix(0.866 0.5 0 1 -259.8 84)">
    <rect width="360" height="66" fill="url(#{uid}-fr)" /><path d="M0 .5H360M359.5 0V66" class="edge2" />
    {#each holes as x, i (x)}
      <g transform="translate({x} 8)" class="hole" class:is-on={i < lit}>
        <rect width="28" height="50" rx="3" class="bay" /><rect x="4" y="12" width="20" height="34" rx="1.5" class="well" />
        <g class="post"><rect x="6" y="28" width="16" height="16" rx="1" /><path d="m6.5 29 7.5 7 7.5-7" /></g>
        <circle cx="6.5" cy="6.5" r="1.7" class="led" /><path d="M12 6.5h11" class="grip" />
      </g>
    {/each}
    <path d="M276 30h42" class="mouth" /><path d="M276 42h42M276 48h42" class="grip" />
    <circle cx="336" cy="20" r="9" class="halo" /><circle cx="336" cy="20" r="4.5" class="state" />
    <path d="M330 40h12M330 46h12M330 52h12" class="grip" />
  </g>
</svg>

<style>
  .art {
    display: block;
    overflow: visible;
  }
  .gl {
    stop-color: var(--color-accent);
  }
  .edge {
    stroke: rgb(255 255 255 / 0.14);
  }
  .edge2 {
    stroke: rgb(255 255 255 / 0.32);
  }
  .rim {
    stroke: rgb(255 255 255 / 0.16);
  }
  .slot {
    stroke: #050505;
    stroke-width: 3;
    stroke-linecap: round;
  }
  .mouth {
    stroke: #050505;
    stroke-width: 6;
    stroke-linecap: round;
  }
  .pit {
    fill: #060606;
  }
  .wall1 {
    fill: #1f1f1f;
  }
  .wall2 {
    fill: #151515;
  }
  .board {
    fill: #0b0e0d;
  }
  .tr {
    stroke: #2f4a41;
    stroke-width: 1.2;
  }
  .f1 {
    fill: #2b2b2b;
    stroke: rgb(255 255 255 / 0.12);
    stroke-width: 0.7;
  }
  .f2 {
    fill: #1c1c1c;
  }
  .f3 {
    fill: #121212;
  }
  .parcel .f1 {
    fill: #262626;
  }
  .tape {
    stroke: #444;
    stroke-width: 5;
  }
  .sheet .f1 {
    fill: #333;
  }
  .sheet .f2,
  .envelope .f2 {
    fill: #262626;
  }
  .envelope .f1 {
    fill: #17201c;
    stroke: rgb(255 255 255 / 0.34);
    stroke-width: 1;
  }
  .fold {
    stroke: rgb(255 255 255 / 0.18);
    stroke-width: 1.4;
  }
  .flap {
    stroke: #4a4a4a;
    stroke-width: 4;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: stroke 0.5s;
  }
  .glow {
    opacity: 0;
    transition: opacity 0.8s;
  }
  .letter .f1 {
    fill: #4a4a4a;
    stroke: none;
  }
  .letter .f2 {
    fill: #303030;
  }
  .letter .f3 {
    fill: #1b1b1b;
  }
  .bay {
    fill: #1b1b1b;
    stroke: rgb(255 255 255 / 0.1);
  }
  .well {
    fill: #090909;
  }
  .post {
    opacity: 0;
    transition: opacity 0.5s;
  }
  .post rect {
    fill: var(--color-accent);
  }
  .post path {
    stroke: #0b2018;
    stroke-width: 1.5;
  }
  .led {
    fill: #333;
  }
  .grip {
    stroke: #444;
    stroke-width: 1.4;
    stroke-linecap: round;
  }
  .state,
  .halo {
    fill: #4a4a4a;
    transition: fill 0.4s;
  }
  .halo {
    opacity: 0.25;
  }
  .on .state,
  .on .halo,
  .hole.is-on .led {
    fill: var(--color-accent);
  }
  .on .flap {
    stroke: var(--color-accent);
  }
  .on .glow,
  .hole.is-on .post {
    opacity: 1;
  }
  .on .letter.is-on .f1 {
    fill: var(--color-accent);
  }
  @media (prefers-reduced-motion: no-preference) {
    .on .halo {
      animation: breathe 3.2s ease-in-out infinite;
    }
  }
  @keyframes breathe {
    50% {
      opacity: 0.08;
    }
  }
</style>
