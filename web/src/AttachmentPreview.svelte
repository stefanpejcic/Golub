<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { i18n } from './lib/locale.svelte';
  import type { PreviewItem } from './lib/preview';

  let {
    items,
    index = $bindable(0),
    onclose,
  }: { items: PreviewItem[]; index?: number; onclose: () => void } = $props();

  const t = $derived(i18n.t);
  const item = $derived(items[index]);
  const url = $derived(item.url);
  const filename = $derived(item.filename);
  const kind = $derived(item.kind);
  let el = $state<HTMLDialogElement>();
  let text = $state<string | null>(null);
  let failed = $state(false);

  function go(step: number) {
    const next = index + step;
    if (next < 0 || next >= items.length) return;
    index = next;
    // The button for this direction hides at the end of the list; keep focus
    // in the dialog so the arrow keys go on working.
    if ((next === 0 || next === items.length - 1) && (document.activeElement as HTMLElement)?.classList.contains('nav')) el?.focus();
  }

  // Keys typed in the preview stay here, so the mailbox's own shortcuts
  // (arrows to change message, Delete, a, s) do not act behind the modal.
  function onKey(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const forward = e.key === 'ArrowRight' ? 1 : -1;
    go(document.dir === 'rtl' ? -forward : forward);
  }

  $effect(() => {
    el?.showModal();
  });

  $effect(() => {
    text = null;
    failed = false;
    if (kind !== 'text') return;
    const ctl = new AbortController();
    fetch(`${url}&inline=1`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((body) => (text = body))
      .catch(() => !ctl.signal.aborted && (failed = true));
    return () => ctl.abort();
  });
</script>

<dialog
  bind:this={el}
  class="modal preview"
  aria-labelledby="preview-title"
  oncancel={(e) => (e.preventDefault(), onclose())}
  onclick={(e) => e.target === el && onclose()}
  onkeydown={onKey}
  tabindex="-1"
  data-testid="attachment-preview"
>
  <header>
    <h2 id="preview-title">{filename}</h2>
    {#if items.length > 1}
      <span class="position" data-testid="preview-position">
        {t('message.preview_position', { current: index + 1, total: items.length })}
      </span>
    {/if}
    <a class="btn" href={url} download={filename} data-testid="preview-download">{t('message.download')}</a>
    <button type="button" class="btn btn-icon" aria-label={t('common.close')} onclick={onclose} data-testid="preview-close">
      <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
    </button>
  </header>
  <div class="body">
    {#if items.length > 1}
      <button
        type="button"
        class="btn btn-icon nav prev"
        disabled={index === 0}
        aria-label={t('message.preview_prev')}
        onclick={() => go(-1)}
        data-testid="preview-prev"
      >
        <svg class="icon flip-rtl" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
      </button>
      <button
        type="button"
        class="btn btn-icon nav next"
        disabled={index === items.length - 1}
        aria-label={t('message.preview_next')}
        onclick={() => go(1)}
        data-testid="preview-next"
      >
        <svg class="icon flip-rtl" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>
      </button>
    {/if}
    {#key url}
    {#if kind === 'image'}
      <img src={`${url}&inline=1`} alt={filename} data-testid="preview-image" />
    {:else if kind === 'pdf'}
      <iframe src={`${url}&inline=1`} title={filename} data-testid="preview-pdf"></iframe>
    {:else if failed}
      <p class="muted">{t('errors.unknown')}</p>
    {:else if text === null}
      <p class="muted">{t('common.loading')}</p>
    {:else}
      <pre data-testid="preview-text">{text}</pre>
    {/if}
    {/key}
  </div>
</dialog>

<style>
  .preview {
    display: flex;
    flex-direction: column;
    inline-size: min(100% - 2rem, 64rem);
    block-size: min(100% - 2rem, 52rem);
    padding: 0;
  }
  .preview:not([open]) {
    display: none;
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border-block-end: 1px solid var(--color-border);
  }
  h2 {
    flex: 1;
    min-inline-size: 0;
    margin: 0;
    overflow: hidden;
    font-size: 1rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .position {
    flex: none;
    color: var(--color-text-muted);
    font-size: 0.85rem;
    font-variant-numeric: tabular-nums;
  }
  .body {
    position: relative;
    display: flex;
    flex: 1;
    min-block-size: 0;
    overflow: hidden;
    background: var(--color-surface);
  }
  .nav {
    position: absolute;
    inset-block-start: 50%;
    z-index: 1;
    translate: 0 -50%;
    background: var(--color-bg);
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.2);
  }
  .nav:disabled {
    display: none;
  }
  .prev {
    inset-inline-start: var(--space-2);
  }
  .next {
    inset-inline-end: var(--space-2);
  }
  img {
    max-inline-size: 100%;
    max-block-size: 100%;
    margin: auto;
    object-fit: contain;
  }
  iframe {
    flex: 1;
    border: none;
  }
  pre {
    flex: 1;
    margin: 0;
    overflow: auto;
    padding: var(--space-4);
    font-size: 0.85rem;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .muted {
    margin: auto;
    color: var(--color-text-muted);
  }
</style>
