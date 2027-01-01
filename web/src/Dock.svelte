<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { u } from './lib/base';
  import { i18n } from './lib/locale.svelte';
  import { mail } from './lib/mail.svelte';
  import { route } from './lib/route.svelte';
  import { folderPath } from './lib/format';
  import { ui } from './lib/ui.svelte';

  const t = $derived(i18n.t);
  const inbox = $derived(mail.folders.find((f) => f.special === 'inbox'));
  const inMail = $derived(!route.compose && !route.contacts && !route.settingsSection);

  async function openInbox() {
    const name = inbox?.name ?? 'INBOX';
    if (inMail) {
      mail.open(name);
      return;
    }
    if (await route.go(folderPath(name))) mail.open(name, 1, { replace: true });
  }

  function go(e: MouseEvent, run: () => void) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    run();
  }
</script>

<!-- phones only, the same four places the thumb needs as in the menu -->
<nav class="dock on-dark" aria-label={t('layout.menu')} data-testid="dock">
  <a
    href={u(folderPath(inbox?.name ?? 'INBOX'))}
    aria-current={inMail && mail.current?.special === 'inbox' ? 'page' : undefined}
    onclick={(e) => go(e, openInbox)}
    data-testid="dock-inbox"
  >
    <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 9.5 3.8 3.4a1 1 0 0 1 1-.9h6.4a1 1 0 0 1 1 .9L14 9.5V13a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 2 13Z" /><path d="M2 9.5h3.5l1 1.5h3l1-1.5H14" />
    </svg>
    {t('folder.inbox')}
  </a>
  <a href={u('/compose')} onclick={(e) => go(e, () => route.go('/compose'))} data-testid="dock-compose">
    <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 2.5 13.5 5.5 6 13H3v-3Z" /><path d="m9 4 3 3" /></svg>
    {t('compose.open')}
  </a>
  <a href={u('/contacts')} aria-current={route.contacts ? 'page' : undefined} onclick={(e) => go(e, () => route.go('/contacts'))} data-testid="dock-contacts">
    <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="5.5" r="2.5" /><path d="M3 13.5c.6-2.6 2.6-4 5-4s4.4 1.4 5 4" /></svg>
    {t('contacts.title')}
  </a>
  <button type="button" aria-expanded={ui.drawer} onclick={() => ui.toggle()} data-testid="dock-menu">
    <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4h11M2.5 8h11M2.5 12h7" /></svg>
    {t('layout.folders_menu')}
  </button>
</nav>

<style>
  .dock {
    display: none;
  }
  @media (max-width: 48rem) {
    .dock {
      position: fixed;
      z-index: 30;
      inset: auto 12px calc(12px + env(safe-area-inset-bottom));
      display: flex;
      padding: 6px;
      background: rgb(20 20 20 / 0.94);
      border-radius: 20px;
      box-shadow:
        inset 0 0 0 1px rgb(255 255 255 / 0.09),
        0 16px 40px rgb(0 0 0 / 0.45);
    }
    a,
    button {
      flex: 1;
      display: grid;
      justify-items: center;
      gap: 3px;
      min-inline-size: 0;
      padding: 7px 0;
      overflow: hidden;
      font: 500 11px/16px var(--font-sans);
      color: #b3b3b3;
      text-decoration: none;
      background: none;
      border: none;
      border-radius: 14px;
      cursor: pointer;
    }
    [aria-current='page'] {
      color: #fff;
      background: #2a2a2a;
    }
    .icon {
      inline-size: 21px;
      block-size: 21px;
      stroke-width: 1.3;
    }
    a:focus-visible,
    button:focus-visible {
      outline-offset: -2px;
    }
  }
</style>
