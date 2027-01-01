<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { u } from './lib/base';
  import { brand } from './lib/brand.svelte';

  let { size = 32, variant = 'mark' }: { size?: number; variant?: 'mark' | 'mascot' } = $props();
</script>

{#if brand.logo}
  <img class="logo brand" class:plate={!brand.logoDark} class:on-light={brand.logoDark} src={u('/brand/logo')} height={size} alt="" aria-hidden="true" draggable="false" />
  {#if brand.logoDark}
    <img class="logo brand on-dark-only" src={u('/brand/logo-dark')} height={size} alt="" aria-hidden="true" draggable="false" />
  {/if}
{:else if variant === 'mark'}
  <svg class="logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="18" class="tile" />
    <path class="head" d="M12 64c0-13 5-20 12-24-4-6-4-15 2-21 9-8 23-5 26 5l8 5-9 3c-1 4-3 7-5 9 6 5 9 13 9 23Z" />
    <circle cx="40" cy="25" r="3" class="tile" />
    <path class="band" d="M21 44c8 6 18 6 27-1" />
  </svg>
{:else}
  <img class="logo" src={u('/golub.svg')} width={size} height={size} alt="" aria-hidden="true" draggable="false" />
{/if}

<style>
  .logo {
    flex: none;
    display: block;
  }
  .tile {
    fill: var(--color-logo);
  }
  .head {
    fill: var(--color-bg);
  }
  .band {
    fill: none;
    stroke: var(--color-accent);
    stroke-width: 5;
    stroke-linecap: round;
  }
  .brand {
    inline-size: auto;
    max-inline-size: 16rem;
    object-fit: contain;
  }
  /* without a dark version the logo gets a light plate on dark surfaces, so dark lettering stays readable */
  .plate {
    box-sizing: content-box;
    padding: var(--logo-plate-pad);
    background: var(--logo-plate);
    border-radius: 8px;
  }
  .on-light {
    display: var(--logo-on-light);
  }
  .on-dark-only {
    display: var(--logo-on-dark);
  }
</style>
