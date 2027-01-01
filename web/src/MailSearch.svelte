<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { i18n } from './lib/locale.svelte';
  import { mail } from './lib/mail.svelte';
  import SearchFilters from './SearchFilters.svelte';

  const t = $derived(i18n.t);
  const hint = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let searchInput: HTMLInputElement;

  function onSearch(value: string, now = false) {
    clearTimeout(searchTimer);
    if (now) mail.search(value);
    else searchTimer = setTimeout(() => mail.search(value), 350);
  }

  function onKey(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k' || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    searchInput.focus();
    searchInput.select();
  }
</script>

<svelte:window onkeydown={onKey} />

<form
  class="search"
  role="search"
  onsubmit={(e) => {
    e.preventDefault();
    onSearch(searchInput.value, true);
  }}
>
  <div class="field">
    <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3 3" /></svg>
    <input
      bind:this={searchInput}
      class="input"
      type="search"
      value={mail.query}
      placeholder={t('search.placeholder')}
      aria-label={t('search.label')}
      aria-keyshortcuts="Control+K Meta+K"
      oninput={(e) => onSearch(e.currentTarget.value)}
      onkeydown={(e) => {
        if (e.key === 'Escape') {
          e.currentTarget.value = '';
          onSearch('', true);
        }
      }}
      dir="auto"
      data-testid="search"
    />
    <kbd aria-hidden="true">{hint}</kbd>
  </div>
  <SearchFilters />
</form>

<style>
  .search {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--space-1);
    min-inline-size: 0;
    max-inline-size: 38rem;
  }
  .field {
    position: relative;
    flex: 1;
    min-inline-size: 0;
  }
  .field .icon {
    position: absolute;
    inset-block-start: 50%;
    inset-inline-start: 0.85rem;
    transform: translateY(-50%);
    color: var(--color-text-muted);
    pointer-events: none;
  }
  .input {
    block-size: 2.75rem;
    padding-inline: 2.5rem 4.25rem;
    border-radius: 11px;
  }
  /* the field follows the language of what is typed, so its sides are set by hand */
  :global([dir='rtl']) .input {
    padding-inline: 0;
    padding-right: 2.5rem;
    padding-left: 4.25rem;
    text-align: right;
  }
  kbd {
    position: absolute;
    inset-block-start: 50%;
    inset-inline-end: 0.6rem;
    transform: translateY(-50%);
    padding: 0.15rem 0.45rem;
    font: 500 0.8rem var(--font-sans);
    color: var(--color-text-muted);
    background: rgb(255 255 255 / 0.08);
    border-radius: 6px;
    pointer-events: none;
  }
  .input:focus ~ kbd,
  .input:not(:placeholder-shown) ~ kbd {
    display: none;
  }
  /* the filters open towards the field, at the end of the bar there is no room for them */
  .search :global(.panel) {
    inset-inline: auto 0;
  }
  @media (max-width: 48rem), (pointer: coarse) {
    kbd {
      display: none;
    }
    .input {
      padding-inline-end: 0.85rem;
    }
  }
</style>
