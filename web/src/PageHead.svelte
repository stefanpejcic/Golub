<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import MailArt from './MailArt.svelte';

  let { title, testid, children }: { title: string; testid?: string; children?: Snippet } = $props();
</script>

<header class="head on-dark">
  <div class="drawing"><MailArt lit={3} /></div>
  <h1 data-testid={testid}>{title}</h1>
  {#if children}<div class="tools">{@render children()}</div>{/if}
</header>

<style>
  .head {
    position: relative;
    isolation: isolate;
    display: flex;
    flex: none;
    flex-direction: column;
    justify-content: flex-end;
    gap: 1rem;
    min-block-size: 11.5rem;
    margin: 12px 12px 8px;
    padding: 1.75rem 2rem;
    overflow: hidden;
    background: var(--stage);
    border-radius: var(--radius-lg);
    box-shadow:
      inset 0 0 0 1px rgb(255 255 255 / 0.06),
      0 24px 48px -30px rgb(0 0 0 / 0.55);
  }
  .drawing {
    position: absolute;
    z-index: -1;
    inset-block: -1rem;
    inset-inline-end: 1rem;
    inline-size: 20rem;
  }
  .drawing :global(.art) {
    inline-size: 100%;
    block-size: 100%;
  }
  h1 {
    margin: 0;
    max-inline-size: calc(100% - 20rem);
    font-size: 2.75rem;
    line-height: 1.1;
    font-weight: 600;
    letter-spacing: -0.045em;
    color: #fafafa;
  }
  :global([dir='rtl']) h1 {
    letter-spacing: 0;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  @media (max-width: 48rem), (max-height: 42rem) {
    .head {
      min-block-size: 0;
      padding: 1.5rem;
    }
    .drawing {
      inset-inline-end: -3rem;
      inline-size: 14rem;
      mask: linear-gradient(to left, #000 40%, transparent);
    }
    h1 {
      max-inline-size: calc(100% - 7rem);
      font-size: 2.1rem;
    }
  }
</style>
