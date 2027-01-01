// SPDX-License-Identifier: GPL-3.0-or-later
// A stand-in for the Go API: same routes and JSON shapes, backed by a state object that lives in the browser.

import type { Address } from '../lib/format';
import type { Folder, Summary } from '../lib/mail.svelte';
import type { Book } from '../lib/contacts.svelte';
import type { Settings } from '../lib/settings.svelte';
import { build, fromBase64, headersOf, parse, splitMbox, toBase64 } from './raw';
import { seed } from './seed';
import { DEMO_EMAIL, type DemoAttachment, type DemoMessage, type DemoState } from './model';

export interface Result {
  response: Response;
  // true when the state changed and should be saved
  changed: boolean;
}

const QUOTA = 2 * 1024 ** 3;
const PREVIEW = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf', 'text/plain', 'text/csv', 'text/markdown']);

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const err = (status: number, code: string, extra: Record<string, unknown> = {}) => json(status, { error: code, ...extra });
const none = () => new Response(null, { status: 204 });

class Fail extends Error {
  constructor(readonly response: Response) {
    super('fail');
  }
}

function attachmentSize(a: DemoAttachment): number {
  return Math.floor((a.data.length * 3) / 4);
}

function sizeOf(m: DemoMessage): number {
  return 600 + m.text.length + (m.html?.length ?? 0) + m.attachments.reduce((n, a) => n + attachmentSize(a), 0);
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function htmlDocument(body: string, dark: boolean): string {
  let style =
    'html{background:#fff;color:#1b1f24}body{margin:16px;font:15px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}' +
    'img{max-width:100%;height:auto}table{max-width:100%}blockquote{margin:0 0 0 .5em;padding-left:.75em;border-left:3px solid #d5d8de}' +
    'pre{white-space:pre-wrap;font:inherit;margin:0}';
  if (dark) {
    style +=
      'html{background:#e8e8e8;filter:invert(1) hue-rotate(180deg)}' +
      'img,video,picture,canvas,svg image,[style*="background-image"],[background]{filter:invert(1) hue-rotate(180deg)}';
  }
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light"><style>${style}</style></head><body dir="auto">${body}</body></html>`;
}

// parseAddress accepts "Name <a@b.c>" and bare addresses, like the compose form produces
export function parseAddress(s: string): Address | null {
  const t = s.trim();
  const m = /^(?:"?([^"<]*?)"?\s*)?<([^<>\s]+@[^<>\s]+\.[^<>\s]+)>$/.exec(t);
  if (m) return m[1] ? { name: m[1].trim(), address: m[2] } : { address: m[2] };
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(t) ? { address: t } : null;
}

function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function formatAddr(a: Address): string {
  return a.name ? `${a.name} <${a.address}>` : a.address;
}

interface ComposeMeta {
  identity?: string;
  to?: string[];
  cc?: string[];
  bcc?: string[];
  subject?: string;
  text?: string;
  html?: string;
  inReplyTo?: string;
  references?: string[];
  attach?: { folder: string; uid: number; part: string }[];
  answered?: { folder: string; uid: number; forwarded: boolean };
  draftUid?: number;
  priority?: 'high' | 'low';
  receipt?: boolean;
}

export class DemoServer {
  constructor(public state: DemoState) {}

  reset() {
    const session = this.state.session;
    this.state = seed();
    this.state.session = session;
  }

  async handle(req: Request): Promise<Result> {
    const url = new URL(req.url);
    const before = JSON.stringify(this.state);
    let response: Response;
    try {
      response = await this.route(req.method, url, req);
    } catch (e) {
      if (!(e instanceof Fail)) throw e;
      response = e.response;
    }
    return { response, changed: req.method !== 'GET' && JSON.stringify(this.state) !== before };
  }

  private async route(method: string, url: URL, req: Request): Promise<Response> {
    const path = url.pathname;
    const q = url.searchParams;
    const key = `${method} ${path}`;

    switch (key) {
      case 'GET /healthz':
        return json(200, { status: 'ok', version: 'demo' });
      case 'POST /api/demo/reset':
        this.reset();
        return none();
      case 'GET /api/brand':
        return json(200, { name: 'Golub', accent: '', logo: false, logoDark: false });
      case 'GET /api/session':
        return this.state.session ? json(200, this.sessionView()) : err(401, 'auth.required');
      case 'POST /api/login': {
        const b = await req.json();
        if (!b.email || !b.password) return err(400, 'request.invalid');
        if (!parseAddress(b.email)) return err(401, 'auth.invalid_credentials');
        this.state.session = { email: b.email, locale: b.locale || 'en', theme: b.theme || 'system' };
        return json(200, this.sessionView());
      }
      case 'POST /api/logout':
        if (this.state.settings.emptyTrashOnLogout) this.emptyFolder(this.special('trash') ?? '');
        this.state.session = null;
        return none();
      case 'POST /api/prefs': {
        if (!this.state.session) return err(401, 'auth.required');
        const b = await req.json();
        if (b.locale) this.state.session.locale = b.locale;
        if (b.theme) this.state.session.theme = b.theme;
        return json(200, this.sessionView());
      }
    }

    if (!path.startsWith('/api/')) return err(404, 'request.invalid');
    if (!this.state.session) return err(401, 'auth.required');

    switch (key) {
      case 'GET /api/folders':
        return json(200, { folders: this.folderList() });
      case 'GET /api/quota':
        return json(200, { supported: true, used: this.state.messages.reduce((n, m) => n + sizeOf(m), 0), limit: QUOTA });
      case 'GET /api/messages':
        return this.list(q);
      case 'GET /api/message':
        return this.view(q);
      case 'GET /api/message/body':
        return this.body(q);
      case 'GET /api/message/part':
        return this.part(q);
      case 'GET /api/message/raw':
        return this.raw(q);
      case 'POST /api/messages/flag': {
        const b = await req.json();
        const field = b.flag === 'seen' ? 'seen' : b.flag === 'flagged' ? 'flagged' : null;
        if (!field) return err(400, 'request.invalid');
        for (const m of this.pick(b.folder, b.uids)) m[field] = !!b.value;
        return none();
      }
      case 'POST /api/messages/move':
      case 'POST /api/messages/copy': {
        const b = await req.json();
        if (!this.folder(b.to) || b.to === b.folder) return err(400, 'request.invalid');
        const uids = this.transfer(b.folder, b.uids, b.to, path.endsWith('move'));
        return path.endsWith('move') ? json(200, { folder: b.to, uids, trashed: false }) : none();
      }
      case 'POST /api/messages/delete': {
        const b = await req.json();
        const trash = this.special('trash');
        if (this.state.settings.deleteMode === 'permanent' || !trash || trash === b.folder) {
          this.expunge(b.folder, b.uids);
          return json(200, { folder: '', uids: [], trashed: false });
        }
        return json(200, { folder: trash, uids: this.transfer(b.folder, b.uids, trash, true), trashed: true });
      }
      case 'POST /api/messages/archive':
      case 'POST /api/messages/spam': {
        const b = await req.json();
        const [role, fallback] = path.endsWith('archive') ? ['archive', 'Archive'] : ['junk', 'Junk'];
        let to = this.special(role);
        if (!to) {
          to = fallback;
          if (!this.folder(to)) this.state.folders.push({ name: to, special: role, subscribed: true, uidNext: 1 });
        }
        if (to === b.folder) return err(400, 'request.invalid');
        return json(200, { folder: to, uids: this.transfer(b.folder, b.uids, to, true), trashed: false });
      }
      case 'POST /api/message/unsubscribe':
        return none();
      case 'POST /api/message/receipt': {
        const b = await req.json();
        const m = this.find(b.folder, b.uid);
        if (!m) return err(404, 'message.not_found');
        m.receiptTo = undefined;
        return none();
      }
      case 'GET /api/settings':
        return json(200, this.state.settings);
      case 'PUT /api/settings': {
        const b = (await req.json()) as Settings;
        this.state.settings = { ...this.state.settings, ...b, responses: b.responses ?? [] };
        return json(200, this.state.settings);
      }
      case 'GET /api/contacts':
        return json(200, this.state.contacts);
      case 'PUT /api/contacts':
        this.state.contacts = (await req.json()) as Book;
        return json(200, this.state.contacts);
      case 'POST /api/contacts/import':
        return this.importContacts(await req.text());
      case 'GET /api/contacts/export':
        return this.exportContacts(q.get('group') ?? '');
      case 'GET /api/pgp':
        return json(200, { keys: this.state.keys });
      case 'PUT /api/pgp': {
        const b = await req.json();
        this.state.keys = Array.isArray(b.keys) ? b.keys : [];
        return json(200, { keys: this.state.keys });
      }
      case 'GET /api/compose/source':
        return this.source(q);
      case 'POST /api/compose/send':
        return this.send(await req.formData());
      case 'POST /api/compose/draft':
        return this.draft(await req.formData());
      case 'GET /api/events':
        return this.events(q.get('folder') ?? '');
      case 'POST /api/folders/import':
        return this.importFolder(q.get('folder') ?? '', new Uint8Array(await req.arrayBuffer()));
      case 'GET /api/folders/export':
        return this.exportFolder(q.get('folder') ?? '');
    }

    const op = /^POST \/api\/folders\/(create|rename|delete|empty|subscribe|markread)$/.exec(key)?.[1];
    if (op) return this.folderOp(op, await req.json());
    return err(404, 'request.invalid');
  }

  private sessionView() {
    const s = this.state.session!;
    return { email: s.email, mode: 'password', locale: s.locale, theme: s.theme };
  }

  private folder(name: string) {
    return this.state.folders.find((f) => f.name === name);
  }

  private special(role: string): string | undefined {
    const override = this.state.settings.specialFolders?.[role];
    if (override && this.folder(override)) return override;
    return this.state.folders.find((f) => f.special === role)?.name;
  }

  private find(folder: string, uid: number) {
    return this.state.messages.find((m) => m.folder === folder && m.uid === uid);
  }

  private pick(folder: string, uids: number[]) {
    if (!this.folder(folder) || !Array.isArray(uids) || !uids.length) throw new Fail(err(400, 'request.invalid'));
    return this.state.messages.filter((m) => m.folder === folder && uids.includes(m.uid));
  }

  private ref(q: URLSearchParams): DemoMessage {
    const m = this.find(q.get('folder') ?? '', Number(q.get('uid')));
    if (!m) throw new Fail(err(404, 'message.not_found'));
    return m;
  }

  private append(folder: string, m: Omit<DemoMessage, 'uid' | 'folder'>): DemoMessage {
    const f = this.folder(folder)!;
    const msg = { ...m, folder, uid: f.uidNext++ };
    this.state.messages.push(msg);
    return msg;
  }

  private transfer(from: string, uids: number[], to: string, move: boolean): number[] {
    const out: number[] = [];
    for (const m of this.pick(from, uids)) {
      const copy = this.append(to, structuredClone({ ...m, uid: undefined, folder: undefined }) as unknown as DemoMessage);
      out.push(copy.uid);
    }
    if (move) this.expunge(from, uids);
    return out;
  }

  private expunge(folder: string, uids: number[]) {
    this.state.messages = this.state.messages.filter((m) => !(m.folder === folder && uids.includes(m.uid)));
  }

  private emptyFolder(name: string) {
    this.state.messages = this.state.messages.filter((m) => m.folder !== name);
  }

  private folderList(): Folder[] {
    return this.state.folders.map((f) => {
      const msgs = this.state.messages.filter((m) => m.folder === f.name);
      return {
        name: f.name,
        delim: '/',
        special: f.special,
        unread: msgs.filter((m) => !m.seen).length,
        total: msgs.length,
        uidNext: f.uidNext,
        selectable: true,
        subscribed: f.subscribed,
        size: msgs.reduce((n, m) => n + sizeOf(m), 0),
      };
    });
  }

  private folderOp(op: string, b: { name: string; to?: string; value?: boolean }): Response {
    const name = (b.name ?? '').trim();
    const valid = (n: string) => !!n && n.length <= 200 && !n.startsWith('/') && !n.endsWith('/') && !n.includes('//');
    if (!valid(name)) return err(400, 'request.invalid');
    const f = this.folder(name);
    if (op === 'create') {
      if (f) return err(400, 'folder.exists');
      const parts = name.split('/');
      for (let i = 1; i <= parts.length; i++) {
        const n = parts.slice(0, i).join('/');
        if (!this.folder(n)) this.state.folders.push({ name: n, subscribed: true, uidNext: 1 });
      }
      return none();
    }
    if (!f) return err(404, 'folder.not_found');
    const inside = (n: string) => n === name || n.startsWith(name + '/');
    switch (op) {
      case 'rename': {
        const to = (b.to ?? '').trim();
        if (name === 'INBOX' || !valid(to) || this.folder(to)) return err(400, 'request.invalid');
        const rename = (n: string) => to + n.slice(name.length);
        for (const x of this.state.folders) if (inside(x.name)) x.name = rename(x.name);
        for (const m of this.state.messages) if (inside(m.folder)) m.folder = rename(m.folder);
        return none();
      }
      case 'delete':
        if (name === 'INBOX') return err(400, 'request.invalid');
        this.state.folders = this.state.folders.filter((x) => !inside(x.name));
        this.state.messages = this.state.messages.filter((m) => !inside(m.folder));
        return none();
      case 'empty':
        this.emptyFolder(name);
        return none();
      case 'markread':
        for (const m of this.state.messages) if (m.folder === name) m.seen = true;
        return none();
      default:
        f.subscribed = !!b.value;
        return none();
    }
  }

  private summary(m: DemoMessage, withFolder: boolean): Summary {
    return {
      uid: m.uid,
      subject: m.subject,
      from: m.from,
      to: m.to,
      date: m.date,
      seen: m.seen,
      flagged: m.flagged,
      answered: m.answered,
      attachments: m.attachments.some((a) => !a.inline),
      size: sizeOf(m),
      priority: m.priority,
      ...(withFolder ? { folder: m.folder } : {}),
    };
  }

  private matcher(q: URLSearchParams): ((m: DemoMessage) => boolean) | null {
    const text = fold(q.get('q') ?? '');
    const body = q.get('body') === '1';
    const unread = q.get('unread') === '1';
    const flagged = q.get('flagged') === '1';
    const attachments = q.get('attachments') === '1';
    const since = q.get('since') ? new Date(`${q.get('since')}T00:00:00`).getTime() : 0;
    const before = q.get('before') ? new Date(`${q.get('before')}T00:00:00`).getTime() + 86400_000 : 0;
    if (!text && !body && !unread && !flagged && !attachments && !since && !before) return null;
    return (m) => {
      if (unread && m.seen) return false;
      if (flagged && !m.flagged) return false;
      if (attachments && !m.attachments.length) return false;
      const t = new Date(m.date).getTime();
      if (since && t < since) return false;
      if (before && t >= before) return false;
      if (!text) return true;
      const fields = [m.subject, ...[...m.from, ...m.to, ...m.cc].flatMap((a) => [a.name ?? '', a.address])];
      if (body) fields.push(m.text);
      return fields.some((f) => fold(f).includes(text));
    };
  }

  private sorter(q: URLSearchParams): (a: DemoMessage, b: DemoMessage) => number {
    const desc = q.get('order') !== 'asc';
    const by = q.get('sort') || 'date';
    const sender = (m: DemoMessage) => fold(m.from[0]?.name || m.from[0]?.address || '');
    const cmp: Record<string, (a: DemoMessage, b: DemoMessage) => number> = {
      date: (a, b) => a.date.localeCompare(b.date) || a.uid - b.uid,
      arrival: (a, b) => a.uid - b.uid,
      subject: (a, b) => fold(a.subject.replace(/^((re|fwd?|aw|sv):\s*)+/i, '')).localeCompare(fold(b.subject.replace(/^((re|fwd?|aw|sv):\s*)+/i, ''))) || a.uid - b.uid,
      from: (a, b) => sender(a).localeCompare(sender(b)) || a.uid - b.uid,
      size: (a, b) => sizeOf(a) - sizeOf(b) || a.uid - b.uid,
    };
    const f = cmp[by] ?? cmp.date;
    return desc ? (a, b) => f(b, a) : f;
  }

  private list(q: URLSearchParams): Response {
    const folder = q.get('folder') ?? '';
    const page = Math.max(1, Number(q.get('page')) || 1);
    const size = Math.min(200, Math.max(1, Number(q.get('size')) || 50));
    const match = this.matcher(q);
    const sort = this.sorter(q);
    if (q.get('scope') === 'all' && match) {
      const hits = this.state.messages.filter(match).sort(sort).slice(0, 200);
      return json(200, { total: hits.length, page: 1, size, messages: hits.map((m) => this.summary(m, true)), threaded: false, all: true });
    }
    if (!this.folder(folder)) return err(404, 'folder.not_found');
    let msgs = this.state.messages.filter((m) => m.folder === folder);
    if (match) msgs = msgs.filter(match);
    msgs.sort(sort);
    if (q.get('threads') === '1') {
      const threads = this.threads(msgs);
      const slice = threads.slice((page - 1) * size, page * size);
      const out: Summary[] = [];
      for (const t of slice) {
        const root = t[0].m.uid;
        t.forEach(({ m, depth }, i) => {
          const s: Summary = { ...this.summary(m, false), depth, root };
          if (i === 0) {
            s.threadSize = t.length;
            s.threadUnread = t.filter((x) => !x.m.seen).length;
          }
          out.push(s);
        });
      }
      return json(200, { total: threads.length, page, size, messages: out, threaded: true, all: false });
    }
    const slice = msgs.slice((page - 1) * size, page * size);
    return json(200, { total: msgs.length, page, size, messages: slice.map((m) => this.summary(m, false)), threaded: false, all: false });
  }

  // threads groups by In-Reply-To/References and orders each thread oldest first; threads follow their best-ranked member
  private threads(sorted: DemoMessage[]): { m: DemoMessage; depth: number }[][] {
    const byId = new Map(sorted.map((m) => [m.messageId, m]));
    const parentOf = (m: DemoMessage) => {
      const ids = [m.inReplyTo, ...[...(m.references ?? [])].reverse()].filter(Boolean) as string[];
      return ids.map((id) => byId.get(id)).find((p) => p && p !== m);
    };
    const rootOf = (m: DemoMessage) => {
      let cur = m;
      const seen = new Set<DemoMessage>();
      for (let p = parentOf(cur); p && !seen.has(p); p = parentOf(cur)) {
        seen.add(cur);
        cur = p;
      }
      return cur;
    };
    const groups = new Map<DemoMessage, DemoMessage[]>();
    for (const m of sorted) {
      const r = rootOf(m);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r)!.push(m);
    }
    return [...groups.entries()].map(([root, members]) => {
      const children = new Map<DemoMessage, DemoMessage[]>();
      for (const m of members) {
        if (m === root) continue;
        const p = parentOf(m) ?? root;
        if (!children.has(p)) children.set(p, []);
        children.get(p)!.push(m);
      }
      const out: { m: DemoMessage; depth: number }[] = [];
      const walk = (m: DemoMessage, depth: number) => {
        out.push({ m, depth });
        for (const c of (children.get(m) ?? []).sort((a, b) => a.date.localeCompare(b.date))) walk(c, depth + 1);
      };
      walk(root, 0);
      return out;
    });
  }

  private view(q: URLSearchParams): Response {
    const m = this.ref(q);
    if (q.get('seen') !== '0') m.seen = true;
    return json(200, {
      uid: m.uid,
      folder: m.folder,
      subject: m.subject,
      from: m.from,
      to: m.to,
      cc: m.cc,
      replyTo: m.replyTo,
      date: m.date,
      messageId: m.messageId,
      seen: m.seen,
      flagged: m.flagged,
      text: m.text,
      html: !!m.html,
      blockedImages: 0,
      trackers: 0,
      priority: m.priority,
      unsubscribe: m.unsubscribe ?? {},
      receiptTo: m.receiptTo || undefined,
      attachments: m.attachments.map((a) => ({ id: a.id, filename: a.filename, contentType: a.contentType, size: attachmentSize(a), inline: !!a.inline })),
    });
  }

  private body(q: URLSearchParams): Response {
    const m = this.ref(q);
    const html = m.html ?? `<pre>${escapeHtml(m.text)}</pre>`;
    return new Response(htmlDocument(html, q.get('dark') === '1'), {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
      },
    });
  }

  private part(q: URLSearchParams): Response {
    const m = this.ref(q);
    const a = m.attachments.find((x) => x.id === q.get('part'));
    if (!a) return err(404, 'message.part_not_found');
    const type = a.contentType.split(';')[0].trim().toLowerCase();
    const inline = q.get('inline') === '1' && PREVIEW.has(type);
    const name = encodeURIComponent(a.filename);
    return new Response(fromBase64(a.data), {
      headers: {
        'Content-Type': inline && type.startsWith('text/') ? 'text/plain; charset=utf-8' : PREVIEW.has(type) ? type : 'application/octet-stream',
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${name}`,
      },
    });
  }

  private raw(q: URLSearchParams): Response {
    const m = this.ref(q);
    if (q.get('headers') === '1') return new Response(headersOf(m), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    if (q.get('download') === '1') {
      const name = encodeURIComponent((m.subject.trim() || 'message').replace(/[/\\:*?"<>|]/g, '_') + '.eml');
      return new Response(build(m), { headers: { 'Content-Type': 'message/rfc822', 'Content-Disposition': `attachment; filename*=UTF-8''${name}` } });
    }
    return new Response(build(m), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }

  private mine(): Set<string> {
    const out = new Set([DEMO_EMAIL, this.state.session?.email ?? ''].map((e) => e.toLowerCase()));
    for (const id of this.state.settings.identities) out.add(id.email.toLowerCase());
    return out;
  }

  private source(q: URLSearchParams): Response {
    const mode = q.get('mode');
    if (!['reply', 'replyAll', 'forward', 'edit'].includes(mode ?? '')) return err(400, 'request.invalid');
    const m = this.ref(q);
    const mine = this.mine();
    const out: Record<string, unknown> = { subject: '', to: [], cc: [], bcc: [], attachments: [] };
    const ids = this.state.settings.identities;
    const addressed = [...m.to, ...m.cc].find((a) => ids.some((i) => i.email.toLowerCase() === a.address.toLowerCase()));
    if (addressed) out.identity = ids.find((i) => i.email.toLowerCase() === addressed.address.toLowerCase())!.id;
    const quote = { from: m.from[0] ?? { address: '' }, date: m.date, text: m.text, html: m.html ?? '' };
    const atts = m.attachments.map((a) => ({ id: a.id, filename: a.filename, contentType: a.contentType, size: attachmentSize(a), inline: !!a.inline }));
    const strip = (s: string, re: RegExp) => s.replace(re, '').trim();
    if (mode === 'reply' || mode === 'replyAll') {
      out.subject = `Re: ${strip(m.subject, /^(re:\s*)+/i)}`;
      out.inReplyTo = m.messageId;
      out.references = [...(m.references ?? []), m.messageId];
      const seen = new Set<string>();
      const add = (list: string[], addrs: Address[]) => {
        for (const a of addrs) {
          const k = a.address.toLowerCase();
          if (!k || seen.has(k) || (mode === 'replyAll' && mine.has(k))) continue;
          seen.add(k);
          list.push(formatAddr(a));
        }
      };
      const to: string[] = [];
      const cc: string[] = [];
      // replying to your own sent message goes back to its recipients
      const fromMe = m.from.some((a) => mine.has(a.address.toLowerCase()));
      add(to, m.replyTo.length ? m.replyTo : fromMe ? m.to : m.from);
      if (mode === 'replyAll') {
        add(to, m.to);
        add(cc, m.cc);
      }
      out.to = to;
      out.cc = cc;
      out.quote = quote;
    } else if (mode === 'forward') {
      out.subject = `Fwd: ${strip(m.subject, /^(fwd?:\s*)+/i)}`;
      out.quote = quote;
      out.attachments = atts;
    } else {
      out.subject = m.subject;
      out.to = m.to.map(formatAddr);
      out.cc = m.cc.map(formatAddr);
      out.text = m.text;
      out.html = m.html ?? '';
      out.attachments = atts;
    }
    return json(200, out);
  }

  private async compose(form: FormData): Promise<{ msg: Omit<DemoMessage, 'uid' | 'folder'>; meta: ComposeMeta; rcpts: Address[] }> {
    let meta: ComposeMeta;
    try {
      meta = JSON.parse(String(form.get('message') ?? ''));
    } catch {
      throw new Fail(err(400, 'request.invalid'));
    }
    const parseList = (list: unknown): Address[] =>
      (Array.isArray(list) ? list : []).map((s) => {
        const a = parseAddress(String(s));
        if (!a) throw new Fail(err(400, 'compose.invalid_recipient', { address: s }));
        return a;
      });
    const to = parseList(meta.to);
    const cc = parseList(meta.cc);
    const bcc = parseList(meta.bcc);
    const ids = this.state.settings.identities;
    const id = ids.find((i) => i.id === meta.identity) ?? ids.find((i) => i.default) ?? ids[0];
    const from: Address = id ? { name: id.name || undefined, address: id.email } : { address: this.state.session!.email };
    const attachments: DemoAttachment[] = [];
    let n = 2;
    for (const r of Array.isArray(meta.attach) ? meta.attach : []) {
      const a = this.find(r.folder, r.uid)?.attachments.find((x) => x.id === r.part);
      if (a) attachments.push({ ...a, id: String(n++) });
    }
    for (const f of form.getAll('attachment')) {
      if (typeof f === 'string') continue;
      attachments.push({ id: String(n++), filename: f.name, contentType: f.type || 'application/octet-stream', data: toBase64(new Uint8Array(await f.arrayBuffer())) });
    }
    let text = String(meta.text ?? '');
    let html = meta.html ? String(meta.html) : undefined;
    const pgp = form.get('pgp');
    if (typeof pgp === 'string') {
      const body = JSON.parse(pgp);
      text = body.encrypted ?? body.signedEntity ?? '';
      html = undefined;
    }
    if (html && !text) text = html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
    const priority = meta.priority === 'high' ? 1 : meta.priority === 'low' ? 5 : 3;
    return {
      meta,
      rcpts: [...to, ...cc, ...bcc],
      msg: {
        messageId: `<${Date.now().toString(36)}.${Math.random().toString(36).slice(2)}@demo.golub.example>`,
        inReplyTo: meta.inReplyTo || undefined,
        references: Array.isArray(meta.references) && meta.references.length ? meta.references : undefined,
        subject: String(meta.subject ?? ''),
        from: [from],
        to,
        cc,
        replyTo: id?.replyTo ? [{ address: id.replyTo }] : [],
        date: new Date().toISOString(),
        seen: true,
        flagged: false,
        answered: false,
        priority,
        text,
        html,
        receiptTo: meta.receipt ? from.address : undefined,
        attachments,
      },
    };
  }

  private ensureSpecial(role: string, fallback: string): string {
    const name = this.special(role);
    if (name) return name;
    if (!this.folder(fallback)) this.state.folders.push({ name: fallback, special: role, subscribed: true, uidNext: 1 });
    return fallback;
  }

  private async send(form: FormData): Promise<Response> {
    const { msg, meta, rcpts } = await this.compose(form);
    if (!rcpts.length) return err(400, 'compose.no_recipients');
    this.append(this.ensureSpecial('sent', 'Sent'), structuredClone(msg));
    // mail to yourself arrives, everything else only pretends to leave
    const mine = this.mine();
    if (rcpts.some((a) => mine.has(a.address.toLowerCase()))) this.append('INBOX', { ...structuredClone(msg), seen: false, receiptTo: undefined });
    if (meta.answered) {
      const src = this.find(meta.answered.folder, meta.answered.uid);
      if (src) {
        if (meta.answered.forwarded) src.forwarded = true;
        else src.answered = true;
      }
    }
    if (meta.draftUid) {
      const drafts = this.special('drafts');
      if (drafts) this.expunge(drafts, [meta.draftUid]);
    }
    if (this.state.settings.collectRecipients) this.collect(rcpts);
    return json(200, { sent: true, savedToSent: true });
  }

  private async draft(form: FormData): Promise<Response> {
    if (form.get('pgp')) return err(400, 'compose.pgp_draft');
    const { msg, meta } = await this.compose(form);
    const drafts = this.ensureSpecial('drafts', 'Drafts');
    const saved = this.append(drafts, msg);
    if (meta.draftUid && meta.draftUid !== saved.uid) this.expunge(drafts, [meta.draftUid]);
    return json(200, { uid: saved.uid });
  }

  private collect(list: Address[]) {
    const book = this.state.contacts;
    const known = new Set(book.contacts.flatMap((c) => c.emails.map((e) => e.toLowerCase())));
    const mine = this.mine();
    for (const a of list) {
      const e = a.address.toLowerCase();
      if (known.has(e) || mine.has(e)) continue;
      const c = book.collected.find((x) => x.email.toLowerCase() === e);
      if (c) {
        c.count++;
        c.last = new Date().toISOString();
      } else book.collected.push({ name: a.name, email: a.address, count: 1, last: new Date().toISOString() });
    }
  }

  private events(folder: string): Response {
    const f = this.folderList().find((x) => x.name === folder);
    // nothing changes behind the user's back here, so one ready event is enough; retry keeps the browser from reconnecting often
    const data = f ? JSON.stringify({ total: f.total, uidNext: f.uidNext }) : '{}';
    return new Response(`retry: 600000\nevent: ready\ndata: ${data}\n\n`, {
      headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' },
    });
  }

  private async importFolder(folder: string, data: Uint8Array): Promise<Response> {
    if (!this.folder(folder)) return err(404, 'folder.not_found');
    const text = new TextDecoder().decode(data);
    let imported = 0;
    for (const chunk of splitMbox(text)) {
      try {
        this.append(folder, await parse(chunk));
        imported++;
      } catch {
        return json(502, { error: 'import.partial', imported });
      }
    }
    return json(200, { imported });
  }

  private exportFolder(folder: string): Response {
    if (!this.folder(folder)) return err(404, 'folder.not_found');
    const out = this.state.messages
      .filter((m) => m.folder === folder)
      .map((m) => `From ${m.from[0]?.address ?? 'MAILER-DAEMON'} ${new Date(m.date).toUTCString()}\r\n${build(m).replace(/^(>*From )/gm, '>$1')}\r\n`)
      .join('');
    return new Response(out, {
      headers: { 'Content-Type': 'application/mbox', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(folder)}.mbox` },
    });
  }

  private importContacts(text: string): Response {
    const cards = text.split(/BEGIN:VCARD/i).slice(1);
    if (!cards.length) return err(400, 'contacts.bad_vcard');
    let added = 0;
    let updated = 0;
    const book = this.state.contacts;
    for (const card of cards) {
      const lines = card.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
      const val = (l: string) => l.slice(l.indexOf(':') + 1).trim().replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, '\n');
      const get = (name: string) => lines.filter((l) => new RegExp(`^(item\\d+\\.)?${name}[;:]`, 'i').test(l)).map(val);
      const emails = get('EMAIL').filter(Boolean);
      const name = get('FN')[0] ?? '';
      if (!name && !emails.length) continue;
      const existing = book.contacts.find((c) => c.emails.some((e) => emails.map((x) => x.toLowerCase()).includes(e.toLowerCase())));
      const fields = { name, emails, phones: get('TEL'), org: get('ORG')[0]?.replace(/;+$/, '') || undefined, notes: get('NOTE')[0] || undefined };
      if (existing) {
        Object.assign(existing, fields, { name: name || existing.name });
        updated++;
      } else {
        book.contacts.push({ id: `c${Date.now().toString(36)}${added}`, ...fields });
        added++;
      }
    }
    if (!added && !updated) return err(400, 'contacts.bad_vcard');
    return json(200, { added, updated, book });
  }

  private exportContacts(group: string): Response {
    const esc = (s: string) => s.replace(/([\\,;])/g, '\\$1').replace(/\n/g, '\\n');
    const list = group ? this.state.contacts.contacts.filter((c) => c.groups?.some((g) => g.toLowerCase() === group.toLowerCase())) : this.state.contacts.contacts;
    const out = list
      .map((c) =>
        [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `FN:${esc(c.name)}`,
          ...c.emails.map((e) => `EMAIL:${e}`),
          ...(c.phones ?? []).map((p) => `TEL:${esc(p)}`),
          ...(c.org ? [`ORG:${esc(c.org)}`] : []),
          ...(c.notes ? [`NOTE:${esc(c.notes)}`] : []),
          ...(c.groups?.length ? [`CATEGORIES:${c.groups.map(esc).join(',')}`] : []),
          'END:VCARD',
        ].join('\r\n'),
      )
      .join('\r\n');
    return new Response(out + '\r\n', {
      headers: { 'Content-Type': 'text/vcard; charset=utf-8', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(group || 'contacts')}.vcf` },
    });
  }
}
