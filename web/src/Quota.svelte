<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { u } from './lib/base';
  import { i18n } from './lib/locale.svelte';
  import { mail } from './lib/mail.svelte';
  import { route } from './lib/route.svelte';
  import { formatSize } from './lib/format';

  const t = $derived(i18n.t);
  const pct = $derived(mail.quota ? Math.min(100, Math.round((mail.quota.used / mail.quota.limit) * 100)) : 0);
  const level = $derived(pct >= 95 ? 'full' : pct >= 80 ? 'warn' : '');
</script>

{#if mail.quota}
  <!-- Storage per folder, with emptying and deleting, is one click away. -->
  <a
    class="quota"
    href={u('/settings/folders')}
    data-testid="quota"
    title={t('quota.title', { percent: pct })}
    onclick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      route.go('/settings/folders');
    }}
  >
    <svg
      class="ring {level}"
      viewBox="0 0 36 36"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={t('quota.label')}
    >
      <circle cx="18" cy="18" r="15.9155" class="track" />
      <circle cx="18" cy="18" r="15.9155" class="fill" stroke-dasharray="{pct} 100" />
    </svg>
    <span>
      {t('quota.usage', {
        used: formatSize(i18n.locale, mail.quota.used),
        limit: formatSize(i18n.locale, mail.quota.limit),
      })}
    </span>
  </a>
{/if}

<style>
  .quota {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.6rem;
    block-size: 2.75rem;
    padding-inline: 0.85rem 1rem;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    color: var(--color-text);
    white-space: nowrap;
    text-decoration: none;
    background: rgb(255 255 255 / 0.07);
    border-radius: 11px;
  }
  .quota:hover {
    background: rgb(255 255 255 / 0.11);
  }
  .ring {
    inline-size: 1.25rem;
    block-size: 1.25rem;
    fill: none;
    stroke-width: 5;
    transform: rotate(-90deg);
  }
  .track {
    stroke: rgb(255 255 255 / 0.16);
  }
  .fill {
    stroke: var(--color-accent);
  }
  .warn .fill {
    stroke: #fbbf24;
  }
  .full .fill {
    stroke: #f87171;
  }
</style>
