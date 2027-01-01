<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { u } from './lib/base';
  import { i18n } from './lib/locale.svelte';
  import { mail } from './lib/mail.svelte';
  import { formatFullDate, formatSize, type Address } from './lib/format';
  import { errorMessage } from './lib/errors';
  import { settings } from './lib/settings.svelte';
  import { route } from './lib/route.svelte';
  import { api, ApiError } from './lib/api';
  import { theme } from './lib/theme.svelte';
  import { toast } from './lib/toast.svelte';
  import { dialog } from './lib/dialog.svelte';
  import { previewKind, type PreviewItem } from './lib/preview';
  import AttachmentPreview from './AttachmentPreview.svelte';
  import PgpMessage from './PgpMessage.svelte';
  import { keys } from './lib/keys.svelte';
  import * as pgpLib from './lib/pgp';
  import { archiveMessages, copyMessages, flagMessages, folderLabel, moveMessages, removeMessages } from './lib/actions';
  import Menu from './Menu.svelte';

  let { standalone = false, onloaded }: { standalone?: boolean; onloaded?: () => void } = $props();
  const t = $derived(i18n.t);
  let headers = $state('');
  let picker = $state<'' | 'move' | 'copy'>('');
  let showHeaders = $state(false);
  const m = $derived(mail.message);

  let showImages = $state(false);
  // null follows the setting and the theme, a click on the toggle picks for this message
  let darkChoice = $state<boolean | null>(null);
  const darkView = $derived(darkChoice ?? (theme.dark && settings.value.darkMessages));
  let plain = $state(false);
  $effect(() => {
    void mail.uid;
    showImages = settings.value.remoteImages === 'always';
    plain = settings.value.preferPlain;
    darkChoice = null;
    showHeaders = false;
    headers = '';
  });

  async function unsubscribe() {
    if (!m) return;
    const u = m.unsubscribe;
    if (u.oneClick) {
      if (!(await dialog.confirm({ title: t('message.unsubscribe_confirm'), confirm: t('message.unsubscribe') }))) return;
      try {
        await api('POST', '/api/message/unsubscribe', { folder: m.folder, uid: m.uid });
        toast.show(t('message.unsubscribed'));
      } catch (e) {
        toast.show(errorMessage(t, e instanceof ApiError ? e.code : 'unknown'), true);
      }
    } else if (u.mailto) {
      const target = new URL(u.mailto);
      const params = new URLSearchParams({ to: decodeURIComponent(target.pathname), subject: target.searchParams.get('subject') ?? 'unsubscribe' });
      route.go(`/compose?${params}`);
    } else if (u.url) {
      window.open(u.url, '_blank', 'noopener,noreferrer');
    }
  }

  let previewIndex = $state<number | null>(null);

  // Every attachment of the open message that can be shown in the preview,
  // in the order the list shows them, so the preview can step through them.
  const previews = $derived.by((): PreviewItem[] => {
    if (!m) return [];
    return m.attachments.flatMap((a) => {
      const kind = previewKind(a.contentType, a.size);
      return kind ? [{ url: partUrl(a.id), filename: a.filename, kind }] : [];
    });
  });

  function openAttachment(e: MouseEvent, url: string) {
    const i = previews.findIndex((p) => p.url === url);
    if (i < 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    previewIndex = i;
  }

  async function importKey(url: string) {
    try {
      const res = await fetch(url, { credentials: 'same-origin' });
      const { keys: found } = await pgpLib.inspect(await res.text());
      const pub = found.filter((k) => !k.private);
      if (!pub.length) throw new Error('none');
      await keys.load();
      await keys.add(pub);
      toast.show(t('pgp.imported', { count: pub.length }));
    } catch {
      toast.show(t('pgp.not_a_key'), true);
    }
  }

  let receiptBusy = $state(false);
  async function answerReceipt(send: boolean) {
    if (!m) return;
    receiptBusy = true;
    try {
      await api('POST', '/api/message/receipt', { folder: m.folder, uid: m.uid, send });
      m.receiptTo = undefined;
      if (send) toast.show(t('message.receipt_sent'));
    } catch (e) {
      toast.show(errorMessage(t, e instanceof ApiError ? e.code : 'unknown'), true);
    } finally {
      receiptBusy = false;
    }
  }

  async function toggleHeaders() {
    showHeaders = !showHeaders;
    if (showHeaders && !headers && m) {
      const res = await fetch(u(`/api/message/raw?${query}&headers=1`), { credentials: 'same-origin' });
      headers = res.ok ? await res.text() : '';
    }
  }

  function openWindow(path: string) {
    window.open(u(path), '_blank', 'noopener');
  }
  const initial = $derived((m?.from[0]?.name || m?.from[0]?.address || '?').replace(/[^\p{L}\p{N}]/gu, '')[0] ?? '?');
  const asHtml = $derived(!!m?.html && !(plain && m.text.trim() !== ''));

  const query = $derived(m ? `folder=${encodeURIComponent(m.folder)}&uid=${m.uid}` : '');
  const partUrl = (id: string) => u(`/api/message/part?${query}&part=${encodeURIComponent(id)}`);

  // A preview belongs to the message it was opened from.
  $effect(() => {
    void query;
    previewIndex = null;
  });
  const bodyUrl = $derived(u(`/api/message/body?${query}${showImages ? '&images=1' : ''}${darkView ? '&dark=1' : ''}`));

  // the demo's service worker never sees a sandboxed frame's request, so the page fetches the body and hands it over
  const demo = import.meta.env.MODE === 'demo';
  let demoDoc = $state('');
  $effect(() => {
    if (!demo || !asHtml) return;
    const url = bodyUrl;
    fetch(url)
      .then((r) => r.text())
      .then((doc) => {
        if (url === bodyUrl) demoDoc = doc;
      });
  });

  const targets = $derived(
    mail.folders.filter((f) => f.selectable && f.name !== mail.folder),
  );

  const inDrafts = $derived(mail.current?.special === 'drafts');

  function compose(mode: string) {
    if (!m) return;
    const draft = mode === 'edit' && inDrafts ? '&draft=1' : '';
    route.go(`/compose?mode=${mode}&folder=${encodeURIComponent(m.folder)}&uid=${m.uid}${draft}`);
  }

  function remove() {
    if (m) removeMessages([m.uid]);
  }

  function move(to: string) {
    if (m && to) moveMessages([m.uid], to);
  }

  function onKey(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (e.key === 'Delete' && m && mail.selected.length <= 1 && !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
      remove();
    }
  }

  function people(list: Address[]): string {
    const full = settings.value.showAddresses;
    return list.map((a) => (a.name ? (full ? `${a.name} <${a.address}>` : a.name) : a.address)).join(', ');
  }
</script>

<svelte:window onkeydown={onKey} />

<article class="message" aria-busy={mail.messageLoading} data-testid="message-view">
  <div class="page-header">
    {#if m}
      <div class="actions" role="toolbar" aria-label={t('actions.label')}>
        {#if inDrafts}
          <button type="button" class="btn btn-primary" onclick={() => compose('edit')} data-testid="action-edit-draft">
            <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 2.5 13.5 5.5 6 13H3v-3Z" /></svg>
            <span>{t('actions.edit_draft')}</span>
          </button>
        {:else}
          <button type="button" class="btn reply" onclick={() => compose('reply')} data-testid="action-reply">
            <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 4 2.5 8l4 4M2.5 8h7a4 4 0 0 1 4 4v1" /></svg>
            <span>{t('actions.reply')}</span>
          </button>
          <button type="button" class="btn reply" onclick={() => compose('replyAll')} data-testid="action-reply-all">
            <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 4 4 8l4 4M4.5 4.5 1 8l3.5 3.5M4 8h6a4 4 0 0 1 4 4v1" /></svg>
            <span>{t('actions.reply_all')}</span>
          </button>
          <button type="button" class="btn reply" onclick={() => compose('forward')} data-testid="action-forward">
            <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 4l4 4-4 4M13.5 8h-7a4 4 0 0 0-4 4v1" /></svg>
            <span>{t('actions.forward')}</span>
          </button>
        {/if}
        <button type="button" class="btn" onclick={remove} data-testid="action-delete">
          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.5 6.5v4.5M9.5 6.5v4.5" />
          </svg>
          <span>{t('actions.delete')}</span>
        </button>
        <button type="button" class="btn" onclick={() => archiveMessages([m!.uid])} data-testid="action-archive">
          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="2" y="2.5" width="12" height="3" rx=".5" /><path d="M3 5.5V13h10V5.5M6.5 8.5h3" />
          </svg>
          <span>{t('actions.archive')}</span>
        </button>
        <button
          type="button"
          class="btn"
          onclick={() => flagMessages([m!.uid], 'seen', !m!.seen)}
          data-testid="action-seen"
        >
          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
            {#if m.seen}
              <rect x="2" y="3.5" width="12" height="9" rx="1" /><path d="m2.5 4.5 5.5 4 5.5-4" /><circle
                cx="13"
                cy="4"
                r="2"
                fill="currentColor"
              />
            {:else}
              <path d="M2 7 8 3l6 4v6H2Z" /><path d="m2.5 7.5 5.5 3.5 5.5-3.5" />
            {/if}
          </svg>
          <span>{m.seen ? t('actions.mark_unread') : t('actions.mark_read')}</span>
        </button>
        <button
          type="button"
          class="btn"
          aria-pressed={m.flagged}
          onclick={() => flagMessages([m!.uid], 'flagged', !m!.flagged)}
          data-testid="action-flag"
        >
          <svg class="icon" class:flagged={m.flagged} viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 14V2h8l-2 3 2 3H4" />
          </svg>
          <span>{m.flagged ? t('actions.unflag') : t('actions.flag')}</span>
        </button>
        <Menu testid="action-more">
          {#snippet label()}<svg class="icon kebab" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="3.5" r="1.1" fill="currentColor" /><circle cx="8" cy="8" r="1.1" fill="currentColor" /><circle cx="8" cy="12.5" r="1.1" fill="currentColor" /></svg><span class="more-text">{t('actions.more')}</span>{/snippet}
          {#snippet children(close)}
            <button class="item" role="menuitem" onclick={() => (openWindow(`/message?${query}&print=1`), close())} data-testid="more-print">
              {t('actions.print')}
            </button>
            <a class="item" role="menuitem" href={u(`/api/message/raw?${query}&download=1`)} download onclick={close} data-testid="more-download">
              {t('actions.download')}
            </a>
            <button class="item" role="menuitem" onclick={() => (openWindow(`/api/message/raw?${query}`), close())} data-testid="more-source">
              {t('actions.source')}
            </button>
            <button class="item" role="menuitem" onclick={() => (compose('edit'), close())} data-testid="more-edit">
              {t('actions.edit_as_new')}
            </button>
            <button class="item" role="menuitem" onclick={() => (openWindow(`/message?${query}`), close())} data-testid="more-window">
              {t('actions.new_window')}
            </button>
            <div class="sep"></div>
            <button
              class="item"
              role="menuitem"
              aria-expanded={picker === 'move'}
              onclick={() => (picker = picker === 'move' ? '' : 'move')}
              data-testid="action-move"
            >
              {t('actions.move_to')}
            </button>
            {#if picker === 'move'}
              <div class="folders" role="group" aria-label={t('actions.move_to')}>
                {#each targets as f (f.name)}
                  <button class="item sub" role="menuitem" onclick={() => (move(f.name), (picker = ''), close())} data-folder={f.name}>
                    {folderLabel(f.name)}
                  </button>
                {/each}
              </div>
            {/if}
            <button
              class="item"
              role="menuitem"
              aria-expanded={picker === 'copy'}
              onclick={() => (picker = picker === 'copy' ? '' : 'copy')}
              data-testid="action-copy"
            >
              {t('actions.copy_to')}
            </button>
            {#if picker === 'copy'}
              <div class="folders" role="group" aria-label={t('actions.copy_to')}>
                {#each targets as f (f.name)}
                  <button
                    class="item sub"
                    role="menuitem"
                    onclick={() => {
                      if (m) copyMessages([m.uid], f.name);
                      picker = '';
                      close();
                    }}
                    data-folder={f.name}
                  >
                    {folderLabel(f.name)}
                  </button>
                {/each}
              </div>
            {/if}
          {/snippet}
        </Menu>
      </div>
    {/if}
    {#if !standalone}
    <button
      type="button"
      class="btn back"
      onclick={() => mail.closeMessage()}
      aria-label={t('message.back')}
      title={t('message.back')}
      data-testid="back"
    >
      <svg class="icon narrow flip-rtl" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
      <span class="narrow">{t('message.back')}</span>
      <svg class="icon wide" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg>
    </button>
    {/if}
  </div>

  {#if mail.messageError}
    <p class="state error" role="alert">{errorMessage(t, mail.messageError)}</p>
  {:else if m}
    <header>
      <div class="head-icons">
        {#if m.html && m.text.trim()}
          <button
            type="button"
            class="btn btn-icon"
            aria-pressed={!asHtml}
            title={asHtml ? t('message.view_plain') : t('message.view_html')}
            aria-label={asHtml ? t('message.view_plain') : t('message.view_html')}
            onclick={() => (plain = asHtml)}
            data-testid="toggle-plain"
          >
            <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
              {#if asHtml}<path d="M3 4h10M3 8h10M3 12h6" />{:else}<path d="M5.5 4 2 8l3.5 4M10.5 4 14 8l-3.5 4" />{/if}
            </svg>
          </button>
        {/if}
        {#if asHtml}
          <button
            type="button"
            class="btn btn-icon"
            aria-pressed={darkView}
            title={darkView ? t('message.view_light') : t('message.view_dark')}
            aria-label={darkView ? t('message.view_light') : t('message.view_dark')}
            onclick={() => (darkChoice = !darkView)}
            data-testid="toggle-dark"
          >
            <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
              {#if darkView}<circle cx="8" cy="8" r="3" /><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />{:else}<path d="M13 9.5A5.5 5.5 0 1 1 6.5 3a4.5 4.5 0 0 0 6.5 6.5Z" />{/if}
            </svg>
          </button>
        {/if}
        <button
          type="button"
          class="btn btn-icon"
          aria-pressed={showHeaders}
          title={t('message.all_headers')}
          aria-label={t('message.all_headers')}
          onclick={toggleHeaders}
          data-testid="toggle-headers"
        >
          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="1.5" /><path d="M5 6h6M5 8.5h6M5 11h3" /></svg>
        </button>
      </div>
      {#if m.priority === 1}<span class="prio-badge" data-testid="priority-high">{t('message.priority_high')}</span>{/if}
      <h1 dir="auto" data-testid="message-subject">{m.subject || t('list.no_subject')}</h1>
      <div class="people">
      <span class="initial" aria-hidden="true">{initial}</span>
      <dl>
        <dt>{t('message.from')}</dt>
        <dd dir="auto" data-testid="message-from">{people(m.from)}</dd>
        {#if m.to.length}
          <dt>{t('message.to')}</dt>
          <dd>{people(m.to)}</dd>
        {/if}
        {#if m.cc.length}
          <dt>{t('message.cc')}</dt>
          <dd>{people(m.cc)}</dd>
        {/if}
        <dt>{t('message.date')}</dt>
        <dd><time datetime={m.date}>{formatFullDate(i18n.locale, m.date)}</time></dd>
      </dl>
      </div>
      {#if m.unsubscribe.mailto || m.unsubscribe.url}
        <button type="button" class="link-btn" onclick={unsubscribe} data-testid="unsubscribe">{t('message.unsubscribe')}</button>
      {/if}
      {#if m.trackers > 0}
        <p class="trackers" data-testid="trackers">
          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 2.5 3.5v4c0 3.3 2.3 5.9 5.5 7 3.2-1.1 5.5-3.7 5.5-7v-4Z" /><path d="m5.5 8 2 2 3-3.5" /></svg>
          {t('message.trackers_blocked', { count: m.trackers })}
        </p>
      {/if}
      {#if showHeaders}
        <pre class="raw-headers" data-testid="raw-headers">{headers}</pre>
      {/if}
    </header>

    {#if m.receiptTo}
      <div class="notice" data-testid="receipt-request">
        <span>{t('message.receipt_request', { address: m.receiptTo })}</span>
        <span class="notice-buttons">
          <button type="button" class="btn" disabled={receiptBusy} onclick={() => answerReceipt(false)} data-testid="receipt-ignore">{t('message.receipt_ignore')}</button>
          <button type="button" class="btn btn-primary" disabled={receiptBusy} onclick={() => answerReceipt(true)} data-testid="receipt-send">{t('message.receipt_send')}</button>
        </span>
      </div>
    {/if}
    {#if asHtml && m.blockedImages > 0 && !showImages}
      <div class="notice" data-testid="images-blocked">
        <span>{t('message.images_blocked', { count: m.blockedImages })}</span>
        <button type="button" class="btn" onclick={() => (showImages = true)} data-testid="show-images">
          {t('message.show_images')}
        </button>
      </div>
    {/if}

    {#if m.attachments.length}
      <section class="attachments" aria-label={t('message.attachments', { count: m.attachments.length })}>
        <ul>
          {#each m.attachments as a (a.id)}
            {@const url = partUrl(a.id)}
            <li>
              <a
                href={url}
                download={a.filename}
                onclick={(e) => openAttachment(e, url)}
                data-preview={previewKind(a.contentType, a.size) ?? undefined}
                data-testid="attachment"
              >
                <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M11 5 6 10a1.5 1.5 0 0 0 2 2l5-5a3 3 0 0 0-4-4L4 8a4.5 4.5 0 0 0 6 6l4-4" />
                </svg>
                <span class="name">{a.filename}</span>
                <span class="size">{formatSize(i18n.locale, a.size)}</span>
              </a>
              {#if /\.(asc|key)$/i.test(a.filename) || a.contentType === 'application/pgp-keys'}
                <button type="button" class="btn import-key" onclick={() => importKey(url)} data-testid="pgp-import-attachment">{t('pgp.import_key')}</button>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if previewIndex !== null && previews[previewIndex]}
      <AttachmentPreview items={previews} bind:index={previewIndex} onclose={() => (previewIndex = null)} />
    {/if}

    {#if m.pgp}
      <PgpMessage folder={m.folder} uid={m.uid} kind={m.pgp} text={m.text} />
    {/if}

    {#if m.pgp === 'encrypted' || m.pgp === 'inline-encrypted'}
      <!-- the decrypted text shows in the PGP panel above, the encrypted block itself is not worth showing -->
    {:else if asHtml}
      <iframe
        onload={() => onloaded?.()}
        title={t('message.body')}
        src={demo ? undefined : bodyUrl}
        srcdoc={demo ? demoDoc : undefined}
        sandbox="allow-popups allow-popups-to-escape-sandbox"
        referrerpolicy="no-referrer"
        data-testid="message-body"
      ></iframe>
    {:else}
      <div class="text" dir="auto" data-testid="message-text">{m.text}</div>
    {/if}
    {#if !inDrafts}
      <!-- on phones reply and forward sit at the bottom, under the thumb, like in the Gmail app -->
      <div class="reply-bar" role="toolbar" aria-label={t('actions.label')} data-testid="reply-bar">
        <button type="button" class="btn" onclick={() => compose('reply')} data-testid="reply-bar-reply">
          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 4 2.5 8l4 4M2.5 8h7a4 4 0 0 1 4 4v1" /></svg>
          <span>{t('actions.reply')}</span>
        </button>
        {#if m.to.length + m.cc.length > 1}
          <button type="button" class="btn" onclick={() => compose('replyAll')} data-testid="reply-bar-reply-all">
            <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 4 4 8l4 4M4.5 4.5 1 8l3.5 3.5M4 8h6a4 4 0 0 1 4 4v1" /></svg>
            <span>{t('actions.reply_all')}</span>
          </button>
        {/if}
        <button type="button" class="btn" onclick={() => compose('forward')} data-testid="reply-bar-forward">
          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 4l4 4-4 4M13.5 8h-7a4 4 0 0 0-4 4v1" /></svg>
          <span>{t('actions.forward')}</span>
        </button>
      </div>
    {/if}
  {/if}
</article>

<style>
  .page-header {
    justify-content: space-between;
    min-block-size: 4.5rem;
    padding-inline: 1.35rem var(--space-3);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }
  .flagged {
    color: var(--color-danger);
    fill: currentColor;
  }
  @media (max-width: 90rem) {
    .actions .btn span {
      display: none;
    }
  }
  .back .narrow {
    display: none;
  }
  @media (max-width: 64rem) {
    .page-header {
      flex-direction: row-reverse;
    }
    .back .narrow {
      display: inline;
    }
    .back .wide {
      display: none;
    }
  }
  .kebab,
  .reply-bar {
    display: none;
  }
  /* Phones: one row of plain icons on top, and reply, reply all and forward as big buttons at the bottom, like the Gmail app */
  @media (max-width: 48rem) {
    .page-header {
      position: sticky;
      z-index: 5;
      inset-block-start: 0;
      gap: var(--space-1);
      padding-inline: var(--space-1);
      background: var(--color-bg);
    }
    .actions {
      flex-wrap: nowrap;
      gap: 0;
    }
    .actions .reply {
      display: none;
    }
    .page-header .btn {
      min-inline-size: 2.5rem;
      min-block-size: 2.5rem;
      padding: var(--space-2);
      background: none;
      border-color: transparent;
      border-radius: 999px;
      box-shadow: none;
    }
    .back .narrow:not(.icon) {
      display: none;
    }
    .kebab {
      display: block;
    }
    .more-text,
    .actions :global(.caret) {
      display: none;
    }
    .actions :global(.trigger) {
      min-inline-size: 2.5rem;
      min-block-size: 2.5rem;
      justify-content: center;
      border-radius: 999px;
    }
    .actions :global(.panel) {
      inset-inline: auto 0;
    }
    header {
      padding-inline: var(--space-3);
    }
    .head-icons .btn {
      border-color: transparent;
      border-radius: 999px;
      box-shadow: none;
    }
    iframe,
    .text {
      margin-inline: var(--space-2);
    }
    h1 {
      font-size: 1.6rem;
    }
    .reply-bar {
      position: sticky;
      z-index: 5;
      inset-block-end: 0;
      display: flex;
      gap: var(--space-2);
      margin-block-start: auto;
      padding: var(--space-2) var(--space-3) calc(var(--space-2) + env(safe-area-inset-bottom));
      background: var(--color-bg);
      border-block-start: 1px solid var(--color-border);
    }
    .reply-bar .btn {
      flex: 1;
      justify-content: center;
      min-block-size: 2.75rem;
      border-radius: 999px;
    }
  }
  @media print {
    .reply-bar {
      display: none !important;
    }
  }
  .message {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    min-block-size: 0;
  }
  header {
    position: relative;
    padding-block: var(--space-3) 1.25rem;
    padding-inline: var(--space-4);
  }
  .head-icons {
    position: absolute;
    inset-block-start: var(--space-3);
    inset-inline-end: var(--space-4);
    display: flex;
    gap: var(--space-1);
  }
  .head-icons .btn[aria-pressed='true'] {
    color: var(--color-primary-text);
    background: var(--color-primary);
  }
  /* room for the icons, on the side of the page and not of the subject's language */
  header h1 {
    padding-right: 7.5rem;
  }
  :global([dir='rtl']) header h1 {
    padding-right: 0;
    padding-left: 7.5rem;
    text-align: right;
  }
  .import-key {
    padding-block: var(--space-1);
    font-size: 0.85rem;
  }
  .prio-badge {
    display: inline-block;
    margin-block-end: var(--space-1);
    padding: 0.1rem 0.5rem;
    font-size: 0.75rem;
    font-weight: 600;
    color: #fff;
    vertical-align: middle;
    background: var(--color-danger);
    border-radius: 999px;
  }
  .link-btn {
    margin-block-start: var(--space-2);
    padding: 0;
    font: inherit;
    font-size: 0.85rem;
    color: var(--color-link);
    text-decoration: underline;
    background: none;
    border: none;
    cursor: pointer;
  }
  .notice-buttons {
    display: flex;
    gap: var(--space-2);
  }
  .trackers {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    margin: var(--space-2) 0 0;
    font-size: 0.8rem;
    color: var(--color-text-muted);
  }
  .raw-headers {
    max-block-size: 16rem;
    overflow: auto;
    margin-block: var(--space-3) 0;
    padding: var(--space-3);
    font-size: 0.8rem;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
  }
  .folders {
    max-block-size: 14rem;
    overflow-y: auto;
  }
  .folders :global(.sub) {
    padding-inline-start: var(--space-4);
    color: var(--color-text-muted);
  }
  .folders :global(.sub:hover) {
    color: var(--color-text);
  }
  @media print {
    .page-header,
    .head-icons,
    .notice {
      display: none;
    }
  }
  h1 {
    margin-block: 0 var(--space-3);
    font-size: 1.9rem;
    line-height: 1.15;
    font-weight: 600;
    letter-spacing: -0.035em;
    text-wrap: balance;
    overflow-wrap: anywhere;
  }
  .people {
    display: flex;
    align-items: flex-start;
    gap: 0.85rem;
  }
  .initial {
    display: grid;
    place-items: center;
    flex: none;
    inline-size: 2.75rem;
    block-size: 2.75rem;
    font-size: 1.1rem;
    font-weight: 600;
    text-transform: uppercase;
    color: var(--color-primary-text);
    background: var(--color-primary);
    border-radius: 50%;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: var(--space-1) var(--space-3);
    margin: 0;
    font-size: 0.9rem;
  }
  dt {
    color: var(--color-text-muted);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .notice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    margin-inline: var(--space-4);
    margin-block-end: var(--space-3);
    padding: var(--space-2) var(--space-3);
    background: var(--color-notice);
    border: 1px solid var(--color-notice-border);
    border-radius: var(--radius);
    font-size: 0.95rem;
  }
  .attachments ul {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    list-style: none;
    margin: 0;
    padding-block: 0 var(--space-3);
    padding-inline: var(--space-4);
  }
  .attachments a {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: 0.5rem 0.75rem;
    color: var(--color-text);
    text-decoration: none;
    background: var(--color-surface-raised);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    box-shadow: var(--shadow-soft);
  }
  .attachments a:hover {
    background: var(--color-hover);
  }
  .size {
    color: var(--color-text-muted);
    font-size: 0.85rem;
  }
  iframe {
    flex: 1;
    min-block-size: 60vh;
    margin: 0 12px 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-message-bg);
    box-shadow: var(--shadow-soft);
  }
  .text {
    flex: 1;
    margin: 0 12px 12px;
    padding: var(--space-4);
    background: var(--color-surface-raised);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-soft);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-family: var(--font-sans);
    font-size: 1.05rem;
    line-height: 1.6;
  }
  .state {
    padding: var(--space-4);
    color: var(--color-text-muted);
  }
  .error {
    color: var(--color-danger);
  }
</style>
