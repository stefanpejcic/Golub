<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { u } from './lib/base';
  import { MediaQuery } from 'svelte/reactivity';
  import '@fontsource-variable/geist';
  import { i18n } from './lib/locale.svelte';
  import { mail } from './lib/mail.svelte';
  import FolderList from './FolderList.svelte';
  import MessageList from './MessageList.svelte';
  import MessageView from './MessageView.svelte';
  import Prefs from './Prefs.svelte';
  import Toast from './Toast.svelte';
  import Dialog from './Dialog.svelte';
  import Logo from './Logo.svelte';
  import { brand } from './lib/brand.svelte';
  import { session } from './lib/session.svelte';
  import { settings } from './lib/settings.svelte';
  import { live } from './lib/live.svelte';
  import { route } from './lib/route.svelte';
  import { folderPath } from './lib/format';
  import { ui } from './lib/ui.svelte';
  import FolderSelect from './FolderSelect.svelte';
  import { folderLabel } from './lib/actions';
  import SettingsNav from './settings/SettingsNav.svelte';
  import SettingsPage from './settings/SettingsPage.svelte';
  import Contacts from './Contacts.svelte';
  import Compose from './Compose.svelte';
  import Resizer from './Resizer.svelte';
  import MailSearch from './MailSearch.svelte';
  import MailHero from './MailHero.svelte';
  import Quota from './Quota.svelte';
  import Dock from './Dock.svelte';
  import { clamp, LIMITS, loadColumns, saveColumns, type Columns } from './lib/resize';

  const t = $derived(i18n.t);

  const wide = new MediaQuery('min-width: 75rem');
  const inMail = $derived(!route.settingsSection && !route.compose && !route.contacts);

  let root: HTMLDivElement;
  let aside = $state<HTMLElement>();
  let listPane = $state<HTMLElement>();
  let columns = $state<Columns | null>(loadColumns());

  // Set through CSSOM, which the CSP allows, instead of a style attribute.
  $effect(() => {
    if (columns) root.style.setProperty('--columns', `${columns.sidebar}px ${columns.list}px minmax(0, 1fr)`);
    else root.style.removeProperty('--columns');
  });

  function current(): Columns {
    return {
      sidebar: columns?.sidebar ?? aside?.getBoundingClientRect().width ?? 256,
      list: columns?.list ?? listPane?.getBoundingClientRect().width ?? 384,
    };
  }

  function resize(which: keyof Columns, width: number, done: boolean) {
    columns = { ...current(), [which]: clamp(which, width) };
    if (done) saveColumns(columns);
  }

  const mobileTitle = $derived(
    route.settingsSection
      ? t('settings.title')
      : route.compose
        ? t('compose.title.new')
        : route.contacts
          ? t('contacts.title')
          : folderLabel(mail.folder),
  );

  // Anything that navigates closes the drawer, so it never stays over the page that was opened.
  $effect(() => {
    void route.path;
    void mail.folder;
    ui.close();
  });

  function reset() {
    columns = null;
    saveColumns(null);
  }

  $effect(() => {
    if (settings.loaded) live.watch(mail.folder);
  });
  $effect(() => () => live.stop());

  $effect(() => {
    let stop: (() => void) | undefined;
    let alive = true;
    settings.load().then(() => {
      if (alive) stop = mail.start();
    });
    return () => {
      alive = false;
      stop?.();
    };
  });
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && ui.drawer && ui.close()} />

<div bind:this={root} class="mailbox" class:drawer-open={ui.drawer} class:custom={columns !== null} class:has-message={mail.uid !== null} class:in-settings={route.settingsSection !== null}>
  <div class="bar on-dark">
    <button
      type="button"
      class="btn btn-icon drawer-btn"
      aria-label={t('layout.menu')}
      aria-expanded={ui.drawer}
      onclick={() => ui.toggle()}
      data-testid="drawer-toggle"
    >
      <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4h11M2.5 8h11M2.5 12h11" /></svg>
    </button>
    {#if inMail}
      <div class="pick"><FolderSelect /></div>
      <MailSearch />
    {:else}
      <span class="bar-title">{mobileTitle}</span>
    {/if}
    {#if wide.current}<div class="bar-end"><Quota /></div>{/if}
  </div>
  {#if ui.drawer}
    <button type="button" class="backdrop" aria-label={t('layout.close_menu')} onclick={() => ui.close()} data-testid="drawer-backdrop"></button>
  {/if}
  <aside class="on-dark" bind:this={aside} data-testid="sidebar">
    <Resizer
      label={t('layout.resize_sidebar')}
      testid="resize-sidebar"
      min={LIMITS.sidebar[0]}
      max={LIMITS.sidebar[1]}
      start={() => current().sidebar}
      onresize={(w, done) => resize('sidebar', w, done)}
      onreset={reset}
    />
    <!-- Only an admin-set logo goes here: without one the sidebar stays unbranded. -->
    {#if brand.logo}
      <div class="sidebar-logo" data-testid="sidebar-logo"><Logo size={32} /></div>
    {/if}
    <div class="account">
      <span class="initial" aria-hidden="true">{session.info?.email?.[0] ?? ''}</span>
      <span class="email" data-testid="user-email" title={session.info?.email}>{session.info?.email}</span>
      <a
        class="cog"
        href={u('/settings/general')}
        aria-label={t('settings.title')}
        title={t('settings.title')}
        aria-current={route.settingsSection ? 'page' : undefined}
        onclick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          if (route.settingsSection) {
            route.go(folderPath(mail.folder));
            mail.open(mail.folder, 1, { replace: true });
          } else {
            route.go('/settings/general');
          }
        }}
        data-testid="settings-open"
      >
        <svg class="gear" viewBox="0 0 24 24" aria-hidden="true">
          <path
            class="teeth"
            d="M19 12h2.6M16.95 16.95l1.84 1.84M12 19v2.6M7.05 16.95l-1.84 1.84M5 12H2.4M7.05 7.05 5.21 5.21M12 5V2.4M16.95 7.05l1.84-1.84"
          />
          <circle cx="12" cy="12" r="6.2" />
          <circle cx="12" cy="12" r="2.2" />
        </svg>
      </a>
    </div>
    {#if !route.settingsSection}
      <div class="compose-btn">
        <a
          class="btn btn-primary"
          href={u('/compose')}
          onclick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            route.go('/compose');
          }}
          data-testid="compose-open"
        >
          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 2.5 13.5 5.5 6 13H3v-3Z" /><path d="m9 4 3 3" /></svg>
          {t('compose.open')}
        </a>
        <a
          class="nav-link"
          href={u('/contacts')}
          aria-current={route.contacts ? 'page' : undefined}
          onclick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            ui.close();
            route.go('/contacts');
          }}
          data-testid="contacts-open"
        >
          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="5.5" r="2.5" /><path d="M3 13.5c.6-2.6 2.6-4 5-4s4.4 1.4 5 4" /></svg>
          {t('contacts.title')}
        </a>
      </div>
    {/if}
    <div class="folders">
      {#if route.settingsSection}
        <SettingsNav />
      {:else}
        <FolderList />
      {/if}
    </div>
    {#if !wide.current && mail.quota}<div class="side-quota"><Quota /></div>{/if}
    <Prefs />
  </aside>
  {#if route.settingsSection}
    <main class="settings-pane">
      <SettingsPage />
    </main>
  {:else if route.contacts}
    <main class="settings-pane">
      <Contacts />
    </main>
  {:else if route.compose}
    <main class="settings-pane">
      {#key route.search}
        <Compose params={route.compose} />
      {/key}
    </main>
  {:else}
  <main class="list-pane" bind:this={listPane}>
    <MessageList />
    <Resizer
      label={t('layout.resize_list')}
      testid="resize-list"
      min={LIMITS.list[0]}
      max={LIMITS.list[1]}
      start={() => current().list}
      onresize={(w, done) => resize('list', w, done)}
      onreset={reset}
    />
  </main>
  <section class="preview-pane">
    {#if mail.selected.length > 1 || mail.uid === null}
      <MailHero />
    {:else}
      <MessageView />
    {/if}
  </section>
  {/if}
  {#if !route.compose && mail.uid === null}<Dock />{/if}
</div>

<Toast />
<Dialog />

<style>
  /* One dark frame around the page, the content is a light panel set into it. */
  .mailbox {
    box-sizing: border-box;
    display: grid;
    grid-template-columns: var(--columns, fit-content(28rem) minmax(20rem, 27rem) minmax(0, 1fr));
    grid-template-rows: var(--bar-height) minmax(0, 1fr);
    block-size: 100vh;
    padding-block-end: var(--gap);
    padding-inline-end: var(--gap);
    background:
      var(--shell-light),
      var(--shell);
  }
  aside {
    position: relative;
    grid-row: 1 / -1;
    display: flex;
    flex-direction: column;
    min-block-size: 0;
    min-inline-size: 0;
  }
  /* The default width fits the address; once the user drags, their width wins and content shrinks. */
  .mailbox:not(.custom) aside {
    min-inline-size: var(--sidebar-width);
  }
  .bar {
    /* the filters and menus of the bar open over the panel */
    position: relative;
    z-index: 20;
    grid-row: 1;
    grid-column: 2 / -1;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding-inline: 0 var(--space-2);
  }
  .bar-title {
    padding-inline-start: var(--space-2);
    overflow: hidden;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bar-end {
    margin-inline-start: auto;
  }
  .sidebar-logo {
    display: flex;
    margin-block-start: var(--space-3);
    margin-inline: var(--space-3);
  }
  .sidebar-logo :global(.logo) {
    max-inline-size: 100%;
  }
  .account {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    block-size: var(--bar-height);
    flex: none;
    padding-inline: 0.85rem var(--space-2);
  }
  .initial {
    display: grid;
    place-items: center;
    flex: none;
    inline-size: 2.3rem;
    block-size: 2.3rem;
    font-weight: 600;
    text-transform: uppercase;
    color: var(--color-primary-text);
    background: var(--color-primary);
    border-radius: 50%;
  }
  .email {
    flex: 1;
    min-inline-size: 0;
    overflow: hidden;
    font-weight: 600;
    color: #fafafa;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .cog {
    display: grid;
    place-items: center;
    flex: none;
    inline-size: 2.5rem;
    block-size: 2.5rem;
    color: var(--color-text-muted);
    border-radius: var(--radius);
  }
  .cog:hover,
  .cog[aria-current='page'] {
    color: #fff;
    background: var(--color-selected);
  }
  .gear {
    inline-size: 1.25rem;
    block-size: 1.25rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
  }
  .gear .teeth {
    stroke-width: 2.8;
  }
  .compose-btn {
    padding: var(--space-1) 0.6rem 0.6rem;
    border-block-end: 1px solid rgb(255 255 255 / 0.06);
  }
  .nav-link {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    margin-block-start: 0.6rem;
    padding: 0.6rem;
    font-weight: 500;
    color: var(--color-text);
    text-decoration: none;
    border-radius: var(--radius);
  }
  .nav-link:hover {
    background: var(--color-hover);
  }
  .nav-link[aria-current='page'] {
    font-weight: 600;
    color: #fff;
    background: var(--color-selected);
  }
  .compose-btn .btn {
    inline-size: 100%;
    min-inline-size: 0;
    padding-block: 0.65rem;
    overflow: hidden;
    text-decoration: none;
  }
  .folders {
    flex: 1;
    min-block-size: 0;
    overflow-y: auto;
    padding: 0.6rem;
    scrollbar-color: #4a4a4a transparent;
  }
  .side-quota {
    display: grid;
    padding-inline: 0.6rem;
  }
  .list-pane,
  .preview-pane,
  .settings-pane {
    grid-row: 2;
    min-block-size: 0;
    min-inline-size: 0;
    background: var(--color-bg);
  }
  .list-pane {
    position: relative;
    border-start-start-radius: var(--radius-panel);
    border-end-start-radius: var(--radius-panel);
    border-inline-end: 1px solid var(--color-border);
  }
  .settings-pane {
    grid-column: 2 / -1;
    overflow: clip;
    border-radius: var(--radius-panel);
  }
  .preview-pane {
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    border-start-end-radius: var(--radius-panel);
    border-end-end-radius: var(--radius-panel);
  }
  /* Too narrow for three columns: show either the list or the open message. */
  @media (max-width: 64rem) {
    .mailbox {
      grid-template-columns: fit-content(28rem) minmax(0, 1fr);
    }
    .list-pane {
      border-inline-end: none;
    }
    .list-pane,
    .preview-pane {
      border-radius: var(--radius-panel);
    }
    .mailbox:not(.has-message) .preview-pane,
    .mailbox.has-message .list-pane {
      display: none;
    }
  }
  .drawer-btn,
  .pick,
  .backdrop {
    display: none;
  }
  /* Phones: the sidebar becomes a drawer and the content gets the whole width. */
  @media (max-width: 48rem) {
    .mailbox {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto minmax(0, 1fr);
      block-size: 100dvh;
      padding: 0;
    }
    .bar {
      grid-column: 1;
      flex-wrap: wrap;
      padding: var(--space-2) 12px 12px;
    }
    .drawer-btn {
      display: inline-flex;
      background: none;
      border-color: transparent;
    }
    .pick {
      display: flex;
      flex: 1;
      min-inline-size: 0;
    }
    .bar :global(.search) {
      flex: 1 0 100%;
      max-inline-size: none;
    }
    .has-message .bar :global(.search) {
      display: none;
    }
    .bar-title {
      padding-inline-start: 0;
      font-weight: 600;
    }
    aside {
      position: fixed;
      z-index: 40;
      inset-block: 0;
      inset-inline-start: 0;
      inline-size: min(85vw, 21rem);
      background:
        var(--shell-light),
        var(--shell);
      transform: translateX(-100%);
      transition: transform 0.25s var(--ease-out);
    }
    :global([dir='rtl']) aside {
      transform: translateX(100%);
    }
    .mailbox:not(.custom) aside {
      min-inline-size: 0;
    }
    .drawer-open aside {
      transform: none;
      box-shadow: var(--shadow);
    }
    .backdrop {
      display: block;
      position: fixed;
      z-index: 35;
      inset: 0;
      padding: 0;
      background: rgb(0 0 0 / 0.6);
      border: none;
    }
    .list-pane,
    .preview-pane,
    .settings-pane {
      grid-column: 1;
      border-radius: var(--radius-panel) var(--radius-panel) 0 0;
    }
  }
  @media (max-width: 48rem) and (prefers-reduced-motion: reduce) {
    aside {
      transition: none;
    }
  }
</style>
