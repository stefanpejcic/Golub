// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { DemoServer, parseAddress } from './server';
import { seed } from './seed';
import { DEMO_EMAIL } from './model';

const base = 'https://demo.test';

async function call(s: DemoServer, method: string, path: string, body?: unknown) {
  const init: RequestInit = { method };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) init.body = JSON.stringify(body);
  const { response, changed } = await s.handle(new Request(base + path, init));
  const type = response.headers.get('Content-Type') ?? '';
  const data = response.status === 204 ? undefined : type.includes('json') ? await response.json() : await response.text();
  return { status: response.status, data, changed, headers: response.headers };
}

async function loggedIn() {
  const s = new DemoServer(seed(Date.parse('2026-11-29T12:00:00Z')));
  await call(s, 'POST', '/api/login', { email: DEMO_EMAIL, password: 'demo' });
  return s;
}

function composeForm(meta: Record<string, unknown>) {
  const f = new FormData();
  f.append('message', JSON.stringify({ to: [], cc: [], bcc: [], subject: '', text: '', html: '', attach: [], ...meta }));
  return f;
}

describe('demo server', () => {
  it('requires a session for mail routes', async () => {
    const s = new DemoServer(seed());
    expect((await call(s, 'GET', '/api/session')).status).toBe(401);
    expect((await call(s, 'GET', '/api/folders')).data).toEqual({ error: 'auth.required' });
  });

  it('accepts any well-formed login and rejects the rest', async () => {
    const s = new DemoServer(seed());
    expect((await call(s, 'POST', '/api/login', { email: 'nope', password: 'x' })).data).toEqual({ error: 'auth.invalid_credentials' });
    const r = await call(s, 'POST', '/api/login', { email: 'me@example.com', password: 'x', locale: 'sr-Latn' });
    expect(r.data).toMatchObject({ email: 'me@example.com', mode: 'password', locale: 'sr-Latn' });
    expect(r.changed).toBe(true);
    expect((await call(s, 'GET', '/api/session')).status).toBe(200);
  });

  it('lists folders with counts', async () => {
    const s = await loggedIn();
    const { data } = await call(s, 'GET', '/api/folders');
    const inbox = data.folders.find((f: { name: string }) => f.name === 'INBOX');
    expect(inbox.special).toBe('inbox');
    expect(inbox.total).toBeGreaterThan(10);
    expect(inbox.unread).toBeGreaterThan(0);
  });

  it('pages and sorts messages newest first by default', async () => {
    const s = await loggedIn();
    const { data } = await call(s, 'GET', '/api/messages?folder=INBOX&page=1&size=5');
    expect(data.messages).toHaveLength(5);
    expect(data.total).toBeGreaterThan(5);
    const dates = data.messages.map((m: { date: string }) => m.date);
    expect([...dates].sort().reverse()).toEqual(dates);
    const asc = await call(s, 'GET', '/api/messages?folder=INBOX&size=50&sort=subject&order=asc');
    const subjects = asc.data.messages.map((m: { subject: string }) => m.subject.replace(/^Re: /, '').toLowerCase());
    expect(subjects[0] <= subjects[subjects.length - 1]).toBe(true);
  });

  it('filters by text, unread and attachments', async () => {
    const s = await loggedIn();
    const hits = (await call(s, 'GET', '/api/messages?folder=INBOX&q=hiking')).data.messages;
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((m: { subject: string }) => /hiking/i.test(m.subject))).toBe(true);
    const unread = (await call(s, 'GET', '/api/messages?folder=INBOX&unread=1')).data.messages;
    expect(unread.every((m: { seen: boolean }) => !m.seen)).toBe(true);
    const att = (await call(s, 'GET', '/api/messages?folder=INBOX&attachments=1')).data.messages;
    expect(att.every((m: { attachments: boolean }) => m.attachments)).toBe(true);
    const all = await call(s, 'GET', '/api/messages?folder=INBOX&q=hiking&scope=all');
    expect(all.data.all).toBe(true);
    expect(all.data.messages.some((m: { folder: string }) => m.folder === 'Sent')).toBe(true);
  });

  it('groups replies into threads', async () => {
    const s = await loggedIn();
    const { data } = await call(s, 'GET', '/api/messages?folder=INBOX&threads=1');
    expect(data.threaded).toBe(true);
    const thread = data.messages.filter((m: { subject: string }) => /hiking/i.test(m.subject));
    expect(thread).toHaveLength(3);
    expect(thread[0].threadSize).toBe(3);
    expect(new Set(thread.map((m: { root: number }) => m.root)).size).toBe(1);
    expect(thread[0].depth).toBe(0);
    expect(thread[1].depth).toBeGreaterThan(0);
  });

  it('marks a message read when opened, unless asked not to', async () => {
    const s = await loggedIn();
    const unread = (await call(s, 'GET', '/api/messages?folder=INBOX&unread=1')).data.messages[0];
    await call(s, 'GET', `/api/message?folder=INBOX&uid=${unread.uid}&seen=0`);
    expect(s.state.messages.find((m) => m.folder === 'INBOX' && m.uid === unread.uid)!.seen).toBe(false);
    const view = (await call(s, 'GET', `/api/message?folder=INBOX&uid=${unread.uid}`)).data;
    expect(view.seen).toBe(true);
    expect(view.subject).toBe(unread.subject);
  });

  it('serves bodies, attachments and raw source', async () => {
    const s = await loggedIn();
    const m = s.state.messages.find((x) => x.folder === 'INBOX' && x.attachments.some((a) => a.contentType === 'application/pdf'))!;
    const body = await call(s, 'GET', `/api/message/body?folder=INBOX&uid=${m.uid}`);
    expect(body.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
    expect(body.data).toContain('<pre>');
    const part = await call(s, 'GET', `/api/message/part?folder=INBOX&uid=${m.uid}&part=2&inline=1`);
    expect(part.headers.get('Content-Type')).toBe('application/pdf');
    expect(part.headers.get('Content-Disposition')).toMatch(/^inline/);
    const raw = await call(s, 'GET', `/api/message/raw?folder=INBOX&uid=${m.uid}&headers=1`);
    expect(raw.data).toContain('Subject: ');
    expect(raw.data).not.toContain('Content-Transfer-Encoding');
    expect((await call(s, 'GET', '/api/message?folder=INBOX&uid=9999')).status).toBe(404);
  });

  it('moves to Trash on delete and deletes for good from Trash', async () => {
    const s = await loggedIn();
    const uid = s.state.messages.find((m) => m.folder === 'INBOX')!.uid;
    const moved = (await call(s, 'POST', '/api/messages/delete', { folder: 'INBOX', uids: [uid] })).data;
    expect(moved).toMatchObject({ folder: 'Trash', trashed: true });
    expect(s.state.messages.some((m) => m.folder === 'INBOX' && m.uid === uid)).toBe(false);
    const gone = (await call(s, 'POST', '/api/messages/delete', { folder: 'Trash', uids: moved.uids })).data;
    expect(gone.trashed).toBe(false);
    expect(s.state.messages.some((m) => m.folder === 'Trash' && moved.uids.includes(m.uid))).toBe(false);
  });

  it('undoes a move with the uids it returned', async () => {
    const s = await loggedIn();
    const uid = s.state.messages.find((m) => m.folder === 'INBOX')!.uid;
    const before = s.state.messages.filter((m) => m.folder === 'INBOX').length;
    const moved = (await call(s, 'POST', '/api/messages/archive', { folder: 'INBOX', uids: [uid] })).data;
    expect(moved.folder).toBe('Archive');
    await call(s, 'POST', '/api/messages/move', { folder: moved.folder, uids: moved.uids, to: 'INBOX' });
    expect(s.state.messages.filter((m) => m.folder === 'INBOX').length).toBe(before);
  });

  it('sets flags', async () => {
    const s = await loggedIn();
    const m = s.state.messages.find((x) => x.folder === 'INBOX' && !x.flagged)!;
    const r = await call(s, 'POST', '/api/messages/flag', { folder: 'INBOX', uids: [m.uid], flag: 'flagged', value: true });
    expect(r.status).toBe(204);
    expect(m.flagged).toBe(true);
    expect((await call(s, 'POST', '/api/messages/flag', { folder: 'INBOX', uids: [m.uid], flag: 'deleted', value: true })).status).toBe(400);
  });

  it('saves sent mail and delivers mail sent to yourself', async () => {
    const s = await loggedIn();
    const inbox = s.state.messages.filter((m) => m.folder === 'INBOX').length;
    const sent = s.state.messages.filter((m) => m.folder === 'Sent').length;
    const form = composeForm({ to: [`Me <${DEMO_EMAIL}>`, 'friend@example.com'], subject: 'Hello me', text: 'hi' });
    form.append('attachment', new File(['notes'], 'notes.txt', { type: 'text/plain' }));
    const r = await call(s, 'POST', '/api/compose/send', form);
    expect(r.data).toEqual({ sent: true, savedToSent: true });
    expect(s.state.messages.filter((m) => m.folder === 'Sent').length).toBe(sent + 1);
    const got = s.state.messages.filter((m) => m.folder === 'INBOX');
    expect(got.length).toBe(inbox + 1);
    const last = got.find((m) => m.subject === 'Hello me')!;
    expect(last.seen).toBe(false);
    expect(last.attachments[0].filename).toBe('notes.txt');
    expect(s.state.contacts.collected.some((c) => c.email === 'friend@example.com')).toBe(true);
  });

  it('rejects bad recipients and empty sends', async () => {
    const s = await loggedIn();
    expect((await call(s, 'POST', '/api/compose/send', composeForm({ to: ['not an address'] }))).data).toEqual({
      error: 'compose.invalid_recipient',
      address: 'not an address',
    });
    expect((await call(s, 'POST', '/api/compose/send', composeForm({}))).data).toEqual({ error: 'compose.no_recipients' });
  });

  it('replaces the previous draft when saving again', async () => {
    const s = await loggedIn();
    const first = (await call(s, 'POST', '/api/compose/draft', composeForm({ subject: 'v1' }))).data.uid;
    const second = (await call(s, 'POST', '/api/compose/draft', composeForm({ subject: 'v2', draftUid: first }))).data.uid;
    const drafts = s.state.messages.filter((m) => m.folder === 'Drafts');
    expect(drafts.some((m) => m.uid === first)).toBe(false);
    expect(drafts.find((m) => m.uid === second)!.subject).toBe('v2');
  });

  it('builds reply sources that skip your own address on reply all', async () => {
    const s = await loggedIn();
    const m = s.state.messages.find((x) => x.folder === 'INBOX' && x.subject === 'Re: Weekend hiking trip' && x.from[0].name === 'Maya Chen')!;
    const src = (await call(s, 'GET', `/api/compose/source?mode=replyAll&folder=INBOX&uid=${m.uid}`)).data;
    expect(src.subject).toBe('Re: Weekend hiking trip');
    expect(src.to).toEqual(['Maya Chen <maya.chen@example.com>', 'Jordan Blake <jordan@example.org>']);
    expect(src.inReplyTo).toBe(m.messageId);
    const fwd = (await call(s, 'GET', `/api/compose/source?mode=forward&folder=INBOX&uid=${m.uid}`)).data;
    expect(fwd.subject).toBe('Fwd: Re: Weekend hiking trip');
    expect(fwd.attachments).toHaveLength(1);
  });

  it('creates, renames and deletes folders with their messages', async () => {
    const s = await loggedIn();
    await call(s, 'POST', '/api/folders/rename', { name: 'Projects', to: 'Work' });
    expect(s.state.folders.some((f) => f.name === 'Work/Website')).toBe(true);
    expect(s.state.messages.some((m) => m.folder.startsWith('Projects'))).toBe(false);
    await call(s, 'POST', '/api/folders/create', { name: 'Travel/2027' });
    expect(s.state.folders.map((f) => f.name)).toEqual(expect.arrayContaining(['Travel', 'Travel/2027']));
    expect((await call(s, 'POST', '/api/folders/delete', { name: 'INBOX' })).status).toBe(400);
    await call(s, 'POST', '/api/folders/delete', { name: 'Work' });
    expect(s.state.messages.some((m) => m.folder.startsWith('Work'))).toBe(false);
  });

  it('round-trips a folder through mbox export and import', async () => {
    const s = await loggedIn();
    const mbox = (await call(s, 'GET', '/api/folders/export?folder=Projects')).data as string;
    await call(s, 'POST', '/api/folders/create', { name: 'Copy' });
    const r = await s.handle(new Request(base + '/api/folders/import?folder=Copy', { method: 'POST', body: mbox }));
    expect(await r.response.json()).toEqual({ imported: 2 });
    const subjects = s.state.messages.filter((m) => m.folder === 'Copy').map((m) => m.subject).sort();
    expect(subjects).toEqual(['Budget approved', 'Website relaunch: timeline']);
  });

  it('imports and exports vCards', async () => {
    const s = await loggedIn();
    const card = 'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Ana Test\r\nEMAIL:ana@example.com\r\nORG:Test Org\r\nEND:VCARD\r\n';
    const r = await s.handle(new Request(base + '/api/contacts/import', { method: 'POST', body: card }));
    expect(await r.response.json()).toMatchObject({ added: 1, updated: 0 });
    const out = await call(s, 'GET', '/api/contacts/export?group=Team');
    expect(out.data).toContain('FN:Priya Natarajan');
    expect(out.data).not.toContain('Ana Test');
  });

  it('says ready on the events stream', async () => {
    const s = await loggedIn();
    const r = await call(s, 'GET', '/api/events?folder=INBOX');
    expect(r.headers.get('Content-Type')).toBe('text/event-stream');
    expect(r.data).toMatch(/^retry: \d+\nevent: ready\ndata: \{"total":\d+,"uidNext":\d+\}/);
  });

  it('reports no change for reads', async () => {
    const s = await loggedIn();
    expect((await call(s, 'GET', '/api/messages?folder=INBOX')).changed).toBe(false);
  });
});

describe('parseAddress', () => {
  it.each([
    ['a@b.co', { address: 'a@b.co' }],
    ['Ana <a@b.co>', { name: 'Ana', address: 'a@b.co' }],
    ['"Doe, Jane" <j@d.example>', { name: 'Doe, Jane', address: 'j@d.example' }],
    ['nope', null],
    ['a@b', null],
  ])('%s', (input, want) => {
    expect(parseAddress(input)).toEqual(want);
  });
});

describe('demo reset', () => {
  it('restores the seed but keeps the session', async () => {
    const s = await loggedIn();
    await call(s, 'POST', '/api/folders/delete', { name: 'Projects' });
    const r = await call(s, 'POST', '/api/demo/reset');
    expect(r.changed).toBe(true);
    expect(s.state.folders.some((f) => f.name === 'Projects')).toBe(true);
    expect(s.state.session?.email).toBe(DEMO_EMAIL);
  });
});
