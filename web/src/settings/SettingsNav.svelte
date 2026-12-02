<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { u } from '../lib/base';
  import { i18n } from '../lib/locale.svelte';
  import { route } from '../lib/route.svelte';
  import { mail } from '../lib/mail.svelte';
  import { folderPath } from '../lib/format';

  const t = $derived(i18n.t);
  const groups = [
    { title: 'settings.group.preferences', items: ['general', 'mailbox', 'display', 'compose', 'special'] },
    { title: 'settings.group.account', items: ['folders', 'identities', 'responses', 'pgp'] },
    { title: 'settings.group.golub', items: ['about', 'shortcuts'] },
  ];

  const order = groups.flatMap((g) => g.items);

  function close() {
    route.go(folderPath(mail.folder));
    mail.open(mail.folder, 1, { replace: true });
  }

  function back(e: MouseEvent) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    close();
  }

  function editable(el: EventTarget | null) {
    return el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  }

  // Up and down walk the sections, Esc goes back to mail; typing in a field or an open dialog keeps the keys.
  function onKey(e: KeyboardEvent) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || editable(e.target) || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const i = order.indexOf(route.settingsSection ?? 'general');
    const next = order[(i + (e.key === 'ArrowDown' ? 1 : order.length - 1)) % order.length];
    route.go(`/settings/${next}`);
  }

  function go(e: MouseEvent, path: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    route.go(path);
  }
</script>

<svelte:window onkeydown={onKey} />

<nav aria-label={t('settings.title')}>
  <a class="back" href={u(folderPath(mail.folder))} onclick={back} data-testid="settings-back">
    <svg class="icon flip-rtl" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
    {t('settings.back')}
  </a>
  {#each groups as g (g.title)}
    <h2>{t(g.title)}</h2>
    <ul>
      {#each g.items as item (item)}
        <li>
          <a
            href={u(`/settings/${item}`)}
            aria-current={route.settingsSection === item ? 'page' : undefined}
            onclick={(e) => go(e, `/settings/${item}`)}
            data-testid="settings-nav"
            data-section={item}>{t(`settings.section.${item}`)}</a
          >
        </li>
      {/each}
    </ul>
  {/each}
</nav>

<style>
  nav {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  h2 {
    margin-block: var(--space-3) var(--space-1);
    padding-inline: var(--space-2);
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--color-text-muted);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  a {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2);
    color: var(--color-text);
    text-decoration: none;
    border-radius: var(--radius);
  }
  a:hover {
    background: var(--color-hover);
  }
  a[aria-current='page'] {
    font-weight: 600;
    background: var(--color-selected);
  }
  .back {
    color: var(--color-text-muted);
  }
</style>
