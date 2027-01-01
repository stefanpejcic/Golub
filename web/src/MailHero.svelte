<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { i18n } from './lib/locale.svelte';
  import { mail } from './lib/mail.svelte';
  import { folderLabel } from './lib/actions';
  import MailArt from './MailArt.svelte';

  const t = $derived(i18n.t);
  const numbers = $derived(new Intl.NumberFormat(i18n.locale));
  const picked = $derived(mail.selected.length > 1 ? mail.selected.length : 0);
  const unread = $derived(mail.current?.unread ?? 0);
  const title = $derived(
    picked ? t('list.selected', { count: picked }) : unread ? t('folders.unread', { count: unread }) : t('message.all_read'),
  );
  const stats = $derived(mail.folders.filter((f) => f.special && ['inbox', 'drafts', 'sent', 'archive'].includes(f.special)));
</script>

<div class="hero on-dark" data-testid={picked ? 'multi-selected' : 'no-message'}>
  <div class="drawing"><MailArt lit={picked || unread} /></div>
  <div class="words">
    <p class="where" dir="auto">{folderLabel(mail.folder)}</p>
    <p class="say">{title}<span aria-hidden="true">.</span></p>
    {#if !picked}<p class="hint">{t('message.none_selected')}</p>{/if}
  </div>
  <dl>
    {#each stats as f (f.name)}
      <div>
        <dt>{folderLabel(f.name)}</dt>
        <dd>{numbers.format(f.total)}</dd>
      </div>
    {/each}
  </dl>
</div>

<style>
  .hero {
    container: hero / size;
    position: relative;
    isolation: isolate;
    flex: 1;
    display: flex;
    flex-direction: column;
    min-block-size: 0;
    margin: 12px;
    overflow: hidden;
    background: var(--stage);
    border-radius: var(--radius-lg);
    box-shadow:
      inset 0 0 0 1px rgb(255 255 255 / 0.06),
      0 30px 60px -30px rgb(0 0 0 / 0.55);
  }
  .drawing {
    flex: 1;
    display: grid;
    place-items: center;
    min-block-size: 0;
    padding: 2rem 2rem 0;
  }
  .drawing :global(.art) {
    inline-size: min(100%, 46rem);
    block-size: 100%;
  }
  .words {
    padding: 1rem clamp(1.5rem, 5cqi, 3rem) 2rem;
  }
  p {
    margin: 0;
    color: #b3b3b3;
  }
  .where {
    font-weight: 500;
  }
  .say {
    margin-block: 0.6rem 0.9rem;
    font-size: clamp(2.5rem, 9cqi, 5.25rem);
    line-height: 1;
    font-weight: 600;
    letter-spacing: -0.05em;
    color: #fafafa;
    text-wrap: balance;
  }
  :global([dir='rtl']) .say {
    letter-spacing: 0;
  }
  .say span {
    color: var(--color-accent);
  }
  .hint {
    font-size: 1.1rem;
  }
  dl {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 3rem;
    margin: 0;
    padding: 1.1rem clamp(1.5rem, 5cqi, 3rem) 1.2rem;
    background: rgb(255 255 255 / 0.035);
  }
  dt {
    font-size: 0.9rem;
    color: #a3a3a3;
  }
  dd {
    margin: 0;
    font-size: 1.3rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: #fafafa;
  }
  /* a low window keeps the words and drops the drawing */
  @container hero (max-height: 26rem) {
    .drawing {
      visibility: hidden;
    }
  }
</style>
