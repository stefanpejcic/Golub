<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { u } from './lib/base';
  import { i18n } from './lib/locale.svelte';
  import { dialog } from './lib/dialog.svelte';
  import { mail } from './lib/mail.svelte';
  import { displayName, formatListDate, formatFullDate, formatSize, messagePath } from './lib/format';
  import { errorMessage } from './lib/errors';
  import { settings } from './lib/settings.svelte';
  import ListToolbar from './ListToolbar.svelte';
  import { archiveMessages, flagMessages, folderLabel, moveMessages, removeMessages, spamMessages } from './lib/actions';

  const t = $derived(i18n.t);
  const showRecipients = $derived(mail.current?.special === 'sent' || mail.current?.special === 'drafts');
  const title = $derived(
    mail.current?.special ? t(`folder.${mail.current.special}`) : (mail.current?.name ?? mail.folder),
  );
  const first = $derived(mail.total === 0 ? 0 : (mail.page - 1) * mail.pageSize + 1);
  const last = $derived(Math.min(mail.page * mail.pageSize, mail.total));
  const hasPrev = $derived(mail.page > 1);
  const hasNext = $derived(last < mail.total);
  const numbers = $derived(new Intl.NumberFormat(i18n.locale));

  const bulk = $derived(mail.selected.length > 1);
  const selectedRows = $derived(mail.visible.filter((m) => mail.selected.includes(m.uid)));
  // A closed thread shows as unread while any message in it is.
  const threadUnread = (root: number) => mail.messages.filter((m) => m.root === root && !m.seen).length;
  const anyUnread = $derived(selectedRows.some((m) => !m.seen));
  const anyUnflagged = $derived(selectedRows.some((m) => !m.flagged));
  const targets = $derived(mail.folders.filter((f) => f.selectable && f.name !== mail.folder));
  let swiped = false;

  const DRAG_TYPE = 'application/x-golub-messages';

  function dragStart(e: DragEvent, uid: number) {
    if (!e.dataTransfer) return;
    const uids = mail.isSelected(uid) && mail.selected.length > 1 ? [...mail.selected] : [uid];
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ folder: mail.folder, uids }));
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.textContent = t('list.dragging', { count: uids.length });
    document.body.append(ghost);
    e.dataTransfer.setDragImage(ghost, 12, 12);
    setTimeout(() => ghost.remove(), 0);
  }

  async function openElsewhere(folder: string, uid: number) {
    await mail.open(folder);
    mail.openMessage(uid);
  }

  function open(e: MouseEvent, uid: number, folder?: string) {
    if (e.button !== 0) return;
    if (folder && folder !== mail.folder) {
      e.preventDefault();
      openElsewhere(folder, uid);
      return;
    }
    if (swiped) {
      e.preventDefault();
      swiped = false;
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !mail.all) {
      e.preventDefault();
      mail.select(uid, 'toggle');
      return;
    }
    if (e.shiftKey && !mail.all) {
      e.preventDefault();
      mail.select(uid, 'range');
      return;
    }
    e.preventDefault();
    mail.openMessage(uid);
  }

  function step(delta: number) {
    const rows = mail.visible;
    if (!rows.length) return;
    const at = rows.findIndex((r) => r.uid === mail.uid);
    const next = at < 0 ? (delta > 0 ? 0 : rows.length - 1) : at + delta;
    if (next < 0 || next >= rows.length) return;
    const uid = rows[next].uid;
    mail.openMessage(uid, { replace: true });
    document.querySelector(`[data-testid=message][data-uid="${uid}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  function onKey(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    const tag = target.tagName;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || target.isContentEditable) return;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      step(e.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) {
      if (bulk) mail.clearSelection();
      else if (mail.uid !== null) mail.closeMessage();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && mail.messages.length) {
      e.preventDefault();
      mail.selectAll();
    }
    if (e.key === 'Delete' && bulk && !mail.all) removeMessages([...mail.selected]);
    if (mail.all) return;
    const targets = mail.selected.length ? [...mail.selected] : mail.uid !== null ? [mail.uid] : [];
    if (!targets.length || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'a' && mail.current?.special !== 'archive') archiveMessages(targets);
    else if (key === 's' && mail.current?.special !== 'junk') spamMessages(targets);
  }

  // Only horizontal drags count as swipes, so vertical ones still scroll the list.
  const SWIPE_RATIO = 0.35;
  function swipe(node: HTMLElement, uid: number) {
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let active = false;
    let decided = false;
    const item = node.parentElement!;

    function down(e: PointerEvent) {
      if (e.pointerType !== 'touch' || mail.all) return;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0;
      active = true;
      decided = false;
    }
    function move(e: PointerEvent) {
      if (!active) return;
      const x = e.clientX - startX;
      const y = e.clientY - startY;
      if (!decided) {
        if (Math.abs(x) < 8 && Math.abs(y) < 8) return;
        decided = true;
        if (Math.abs(y) > Math.abs(x)) {
          active = false;
          return;
        }
        try {
          node.setPointerCapture(e.pointerId);
        } catch {
          // synthetic or already released pointers cannot be captured
        }
      }
      dx = x;
      node.style.transform = `translateX(${dx}px)`;
      item.dataset.swipe = dx > 0 ? 'archive' : 'delete';
    }
    function up() {
      if (!active) return;
      active = false;
      if (!decided) return;
      swiped = true;
      const width = node.offsetWidth;
      if (Math.abs(dx) > width * SWIPE_RATIO) {
        node.style.transition = 'transform 0.15s ease-out';
        node.style.transform = `translateX(${dx > 0 ? width : -width}px)`;
        setTimeout(() => (dx > 0 ? archiveMessages([uid]) : removeMessages([uid])), 150);
      } else {
        node.style.transition = 'transform 0.15s ease-out';
        node.style.transform = '';
        setTimeout(() => {
          node.style.transition = '';
          delete item.dataset.swipe;
        }, 150);
      }
    }
    node.addEventListener('pointerdown', down);
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', up);
    return {
      destroy() {
        node.removeEventListener('pointerdown', down);
        node.removeEventListener('pointermove', move);
        node.removeEventListener('pointerup', up);
        node.removeEventListener('pointercancel', up);
      },
    };
  }
</script>

<svelte:window onkeydown={onKey} />

<section class="list" aria-busy={mail.loading}>
  {#if bulk}
    <div class="page-header bulk" role="toolbar" aria-label={t('actions.label')} data-testid="bulk-bar">
      <span class="count" data-testid="bulk-count">{t('list.selected', { count: mail.selected.length })}</span>
      <div class="bulk-actions">
        <button
          type="button"
          class="btn btn-icon"
          title={anyUnread ? t('actions.mark_read') : t('actions.mark_unread')}
          aria-label={anyUnread ? t('actions.mark_read') : t('actions.mark_unread')}
          onclick={() => flagMessages([...mail.selected], 'seen', anyUnread)}
          data-testid="bulk-seen"
        >
          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="2" y="3.5" width="12" height="9" rx="1" /><path d="m2.5 4.5 5.5 4 5.5-4" />
          </svg>
        </button>
        <button
          type="button"
          class="btn btn-icon"
          title={anyUnflagged ? t('actions.flag') : t('actions.unflag')}
          aria-label={anyUnflagged ? t('actions.flag') : t('actions.unflag')}
          onclick={() => flagMessages([...mail.selected], 'flagged', anyUnflagged)}
          data-testid="bulk-flag"
        >
          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 14V2h8l-2 3 2 3H4" /></svg>
        </button>
        <button
          type="button"
          class="btn btn-icon"
          title={t('actions.archive')}
          aria-label={t('actions.archive')}
          onclick={() => archiveMessages([...mail.selected])}
          data-testid="bulk-archive"
        >
          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="2" y="2.5" width="12" height="3" rx=".5" /><path d="M3 5.5V13h10V5.5M6.5 8.5h3" />
          </svg>
        </button>
        <button
          type="button"
          class="btn btn-icon"
          title={t('actions.delete')}
          aria-label={t('actions.delete')}
          onclick={() => removeMessages([...mail.selected])}
          data-testid="bulk-delete"
        >
          <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.5 6.5v4.5M9.5 6.5v4.5" />
          </svg>
        </button>
        <select
          class="input move"
          aria-label={t('actions.move')}
          onchange={(e) => {
            if (e.currentTarget.value) moveMessages([...mail.selected], e.currentTarget.value);
            e.currentTarget.value = '';
          }}
          data-testid="bulk-move"
        >
          <option value="">{t('actions.move_to')}</option>
          {#each targets as f (f.name)}
            <option value={f.name}>{folderLabel(f.name)}</option>
          {/each}
        </select>
      </div>
    </div>
  {/if}
  <header class="page-header" class:hidden={bulk}>
    <h1 class="page-title" data-testid="folder-title">{title}</h1>
    {#if (mail.current?.special === 'trash' || mail.current?.special === 'junk') && mail.total > 0}
      <button
        type="button"
        class="btn empty-folder"
        onclick={async () =>
          (await dialog.confirm({ title: t('folders.empty_confirm', { folder: title }), confirm: t('folders.empty'), danger: true })) &&
          mail.folderOp('empty', mail.folder).catch(() => undefined)}
        data-testid="empty-folder">{t('folders.empty')}</button
      >
    {/if}
    <div class="pager">
      {#if mail.total > 0}
        <span data-testid="range">
          {t('list.range', { from: numbers.format(first), to: numbers.format(last), total: numbers.format(mail.total) })}
        </span>
      {/if}
      <button
        type="button"
        class="btn btn-icon"
        disabled={!hasPrev || mail.loading}
        onclick={() => mail.open(mail.folder, mail.page - 1)}
        aria-label={t('list.prev')}
        data-testid="prev"
      >
        <svg class="icon flip-rtl" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
      </button>
      <button
        type="button"
        class="btn btn-icon"
        disabled={!hasNext || mail.loading}
        onclick={() => mail.open(mail.folder, mail.page + 1)}
        aria-label={t('list.next')}
        data-testid="next"
      >
        <svg class="icon flip-rtl" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>
      </button>
    </div>
  </header>
  <ListToolbar />

  {#if mail.error}
    <p class="state error" role="alert">{errorMessage(t, mail.error)}</p>
  {:else if !mail.loading && mail.messages.length === 0}
    <p class="state" data-testid="empty">{mail.query ? t('search.no_results') : t('list.empty')}</p>
  {:else}
    <ul data-testid="messages">
      {#each mail.visible as m (m.uid)}
        {@const who = showRecipients ? m.to.map(displayName).join(', ') : displayName(m.from[0])}
        {@const isRoot = !!m.threadSize && m.threadSize > 1}
        {@const closed = isRoot && !mail.isExpanded(m.uid)}
        <li
          class:unread={closed ? threadUnread(m.uid) > 0 : !m.seen}
          class:reply={!!m.depth}
          style:--depth={Math.min(m.depth ?? 0, 6)}
          class:selected={mail.isSelected(m.uid)}
          data-testid="message"
          data-uid={m.uid}
          data-swipe={undefined}
        >
          <div class="swipe-bg" aria-hidden="true">
            <svg class="icon archive" viewBox="0 0 16 16">
              <rect x="2" y="2.5" width="12" height="3" rx=".5" /><path d="M3 5.5V13h10V5.5M6.5 8.5h3" />
            </svg>
            <svg class="icon trash" viewBox="0 0 16 16">
              <path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.5 6.5v4.5M9.5 6.5v4.5" />
            </svg>
          </div>
          <div class="slide" use:swipe={m.uid}>
            <button
              type="button"
              class="dot-btn"
              aria-label={m.seen ? t('actions.mark_unread') : t('actions.mark_read')}
              title={m.seen ? t('actions.mark_unread') : t('actions.mark_read')}
              disabled={!!m.folder}
              onclick={() => flagMessages([m.uid], 'seen', !m.seen)}
              data-testid="row-dot"
            >
              <span class="dot" aria-hidden="true"></span>
            </button>
            <a
              class="row"
              draggable={!m.folder}
              ondragstart={(e) => dragStart(e, m.uid)}
              href={u(messagePath(m.folder ?? mail.folder, m.uid))}
              aria-current={mail.uid === m.uid ? 'true' : undefined}
              onclick={(e) => open(e, m.uid, m.folder)}
            >
              <span class="dot-space" aria-hidden="true"></span>
              <span class="who" dir="auto">
                {#if isRoot}
                  <button
                    type="button"
                    class="thread-toggle"
                    class:open={!closed}
                    aria-expanded={!closed}
                    aria-label={t(closed ? 'list.thread_open' : 'list.thread_close', { count: m.threadSize ?? 0 })}
                    onclick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      mail.toggleThread(m.uid);
                    }}
                    data-testid="thread-toggle"
                  >
                    <svg class="icon flip-rtl" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 4 4 4-4 4" /></svg>
                    <span class="thread-count" data-testid="thread-count">{m.threadSize}</span>
                  </button>
                {/if}
                {who}
              </span>
              <time datetime={m.date} title={formatFullDate(i18n.locale, m.date)}>
                {formatListDate(i18n.locale, m.date, undefined, settings.value.prettyDates)}
              </time>
              <span class="subject">
                {#if m.priority === 1}
                  <svg class="icon prio high" viewBox="0 0 16 16" role="img" aria-label={t('message.priority_high')}>
                    <path d="M8 2.5v7M8 12.5v.5" />
                  </svg>
                {:else if m.priority === 5}
                  <svg class="icon prio low" viewBox="0 0 16 16" role="img" aria-label={t('message.priority_low')}>
                    <path d="M8 3v10M4 9l4 4 4-4" />
                  </svg>
                {/if}
                {#if m.flagged}
                  <svg class="icon flag" viewBox="0 0 16 16" role="img" aria-label={t('list.flagged')}>
                    <path d="M4 14V2h8l-2 3 2 3H4" />
                  </svg>
                {/if}
                {#if m.folder}<span class="folder-tag" data-testid="result-folder">{folderLabel(m.folder)}</span>{/if}
                <span class="text" dir="auto">{m.subject || t('list.no_subject')}</span>
              </span>
              {#if m.attachments}
                <svg class="icon clip" viewBox="0 0 16 16" role="img" aria-label={t('list.attachment')}>
                  <path d="M11 5 6 10a1.5 1.5 0 0 0 2 2l5-5a3 3 0 0 0-4-4L4 8a4.5 4.5 0 0 0 6 6l4-4" />
                </svg>
              {/if}
            </a>
            <div class="hover" hidden={!!m.folder} data-testid="row-actions">
              <span class="size">{formatSize(i18n.locale, m.size)}</span>
              <button
                type="button"
                class="btn btn-icon"
                aria-pressed={m.flagged}
                aria-label={m.flagged ? t('actions.unflag') : t('actions.flag')}
                title={m.flagged ? t('actions.unflag') : t('actions.flag')}
                onclick={() => flagMessages([m.uid], 'flagged', !m.flagged)}
                data-testid="row-flag"
              >
                <svg class="icon" class:flagged={m.flagged} viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4 14V2h8l-2 3 2 3H4" />
                </svg>
              </button>
              <button
                type="button"
                class="btn btn-icon"
                aria-label={t('actions.delete')}
                title={t('actions.delete')}
                onclick={() => removeMessages([m.uid])}
                data-testid="row-delete"
              >
                <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.5 6.5v4.5M9.5 6.5v4.5" />
                </svg>
              </button>
            </div>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .list {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    min-block-size: 0;
    block-size: 100%;
    overflow: clip;
    border-radius: inherit;
  }
  .page-header {
    flex: none;
    min-block-size: 4.5rem;
    padding-block-start: var(--space-2);
    padding-inline: 1.35rem var(--space-3);
  }
  .page-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .pager {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    flex: none;
    color: var(--color-text-muted);
    font-size: 0.9rem;
    font-variant-numeric: tabular-nums;
  }
  .pager span {
    margin-inline-end: var(--space-1);
  }
  ul {
    flex: 1;
    min-block-size: 0;
    overflow-y: auto;
    list-style: none;
    margin: 0;
    padding: var(--space-1) var(--space-2) var(--space-2);
  }
  li {
    position: relative;
    overflow: hidden;
    margin-block-end: 2px;
    border-radius: var(--radius);
  }
  .slide {
    position: relative;
    background: var(--color-bg);
    border-radius: var(--radius);
    touch-action: pan-y;
  }
  .swipe-bg {
    position: absolute;
    inset: 0;
    display: none;
    align-items: center;
    justify-content: space-between;
    padding-inline: var(--space-4);
    color: #fff;
  }
  li[data-swipe] .swipe-bg {
    display: flex;
  }
  li[data-swipe='archive'] .swipe-bg {
    background: var(--color-accent);
  }
  li[data-swipe='delete'] .swipe-bg {
    background: var(--color-danger);
  }
  li[data-swipe='archive'] .trash,
  li[data-swipe='delete'] .archive {
    visibility: hidden;
  }
  .swipe-bg .icon {
    inline-size: 1.4rem;
    block-size: 1.4rem;
  }
  .hover[hidden] {
    display: none !important;
  }
  .hover {
    position: absolute;
    inset-block: 0;
    inset-inline-end: 0;
    display: none;
    align-items: center;
    gap: var(--space-1);
    padding-inline: var(--space-4) var(--space-2);
    background: linear-gradient(to right, transparent, var(--color-hover) var(--space-4));
  }
  :global([dir='rtl']) .hover {
    background: linear-gradient(to left, transparent, var(--color-hover) var(--space-4));
  }
  .hover .btn-icon {
    inline-size: 1.75rem;
    block-size: 1.75rem;
  }
  .size {
    margin-inline-end: var(--space-1);
    color: var(--color-text-muted);
    font-size: 0.8rem;
    white-space: nowrap;
  }
  .flagged {
    color: var(--color-danger);
    fill: currentColor;
  }
  @media (hover: hover) {
    li:hover .hover,
    li:focus-within .hover {
      display: flex;
    }
  }
  li.selected .slide,
  li.selected .hover {
    background: var(--color-selected);
  }

  .hidden {
    display: none;
  }
  .bulk {
    background: var(--color-hover);
  }
  .count {
    font-weight: 600;
    white-space: nowrap;
  }
  .bulk-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1);
  }
  .move {
    inline-size: 7rem;
    padding-block: 0.3rem;
  }
  .row {
    display: grid;
    grid-template-columns: 0.5rem minmax(0, 1fr) auto;
    grid-template-areas:
      'dot who date'
      '. subject clip';
    column-gap: var(--space-2);
    row-gap: 3px;
    align-items: center;
    padding-block: 0.7rem;
    padding-inline: var(--space-2) var(--space-3);
    color: var(--color-text-muted);
    text-decoration: none;
  }
  .row:hover {
    background: var(--color-hover);
  }
  @media (pointer: coarse) {
    .row {
      padding-block: 0.85rem;
    }
    .dot-btn {
      inset-block-start: 0.8rem;
    }
  }
  .row[aria-current='true'] {
    background: var(--color-selected);
  }
  .dot-space {
    grid-area: dot;
  }
  .dot-btn {
    position: absolute;
    z-index: 1;
    inset-block-start: 0.62rem;
    inset-inline-start: calc(var(--space-2) - 0.35rem);
    display: grid;
    place-items: center;
    inline-size: 1.2rem;
    block-size: 1.2rem;
    padding: 0;
    background: none;
    border: none;
    border-radius: 999px;
    cursor: pointer;
  }
  .dot-btn:hover {
    background: var(--color-hover);
  }
  .dot {
    inline-size: 0.5rem;
    block-size: 0.5rem;
    border-radius: 999px;
    background: transparent;
  }
  .dot-btn:hover .dot {
    background: var(--color-text-muted);
  }
  .unread .dot,
  .unread .dot-btn:hover .dot {
    background: var(--color-accent);
  }
  .who {
    grid-area: who;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--color-text);
  }
  .unread .who {
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--color-unread);
  }
  time {
    grid-area: date;
    font-size: 0.8rem;
    white-space: nowrap;
  }
  .unread time {
    color: var(--color-text);
    font-weight: 600;
  }
  .subject {
    grid-area: subject;
    display: flex;
    align-items: center;
    gap: var(--space-1);
    min-inline-size: 0;
  }
  .subject .text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .unread .subject {
    color: var(--color-text);
    font-weight: 500;
  }
  .clip {
    grid-area: clip;
  }
  .flag {
    color: var(--color-danger);
    fill: currentColor;
  }
  li.reply .row {
    padding-inline-start: calc(var(--depth) * 1rem + 1.75rem);
  }
  li.reply .dot-btn {
    inset-inline-start: calc(var(--depth) * 1rem + 0.25rem);
  }
  .folder-tag {
    flex: none;
    padding: 0 var(--space-2);
    font-size: 0.75rem;
    color: var(--color-text-muted);
    background: var(--color-input-bg);
    border-radius: 999px;
  }
  .thread-toggle {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    margin-inline-end: var(--space-1);
    padding: 0 var(--space-1) 0 0;
    font: inherit;
    font-size: 0.75rem;
    color: var(--color-text-muted);
    vertical-align: middle;
    background: var(--color-input-bg);
    border: none;
    border-radius: 999px;
    cursor: pointer;
  }
  .thread-toggle .icon {
    inline-size: 0.9rem;
    block-size: 0.9rem;
    transition: transform 0.15s;
  }
  .thread-toggle.open .icon {
    transform: rotate(90deg);
  }
  .thread-toggle:hover {
    color: var(--color-text);
  }
  .prio.high {
    color: var(--color-danger);
    stroke-width: 2.4;
  }
  .prio.low {
    color: var(--color-text-muted);
  }
  .empty-folder {
    margin-inline-start: auto;
    padding-block: 0.25rem;
    font-size: 0.85rem;
  }
  /* the dock lies over the end of the list on phones */
  @media (max-width: 48rem) {
    ul {
      padding-block-end: 6.5rem;
    }
  }
  .state {
    flex: 1;
    margin: 0;
    padding: var(--space-4);
    color: var(--color-text-muted);
  }
  .error {
    color: var(--color-danger);
  }
</style>
