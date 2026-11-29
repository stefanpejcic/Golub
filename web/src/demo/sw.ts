// SPDX-License-Identifier: GPL-3.0-or-later
// Service worker for the demo build: answers the API from browser storage, so the real UI runs without a server.

import { DemoServer } from './server';
import { seed } from './seed';
import { STATE_VERSION } from './model';
import { load, save } from './store';

// the DOM and WebWorker type libraries clash, so only the few pieces used here are typed
interface ExtendableEvent extends Event {
  waitUntil(p: Promise<unknown>): void;
}
interface FetchEvent extends ExtendableEvent {
  request: Request;
  respondWith(r: Promise<Response> | Response): void;
}
interface Scope {
  addEventListener(type: 'install' | 'activate' | 'message', fn: (e: ExtendableEvent) => void): void;
  addEventListener(type: 'fetch', fn: (e: FetchEvent) => void): void;
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void> };
  location: Location;
}
const sw = self as unknown as Scope;

let server: Promise<DemoServer> | null = null;
// requests run one at a time so two quick clicks cannot interleave their reads and writes
let queue: Promise<unknown> = Promise.resolve();

function current(): Promise<DemoServer> {
  server ??= load()
    .catch(() => undefined)
    .then((s) => new DemoServer(s?.version === STATE_VERSION ? s : seed()));
  return server;
}

async function answer(req: Request): Promise<Response> {
  const s = await current();
  const { response, changed } = await s.handle(req);
  if (changed) await save(s.state).catch(() => undefined);
  return response;
}

sw.addEventListener('install', (e) => e.waitUntil(sw.skipWaiting()));
sw.addEventListener('activate', (e) => e.waitUntil(sw.clients.claim()));
// a hard reload leaves the page uncontrolled; the page asks to be taken over again
sw.addEventListener('message', (e) => e.waitUntil(sw.clients.claim()));

sw.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== sw.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/healthz') {
    const run = queue.then(() => answer(e.request));
    queue = run.catch(() => undefined);
    e.respondWith(run.catch(() => new Response(JSON.stringify({ error: 'server.error' }), { status: 500 })));
    return;
  }
  // app routes like /mail/INBOX have no file behind them on a static host
  if (e.request.mode === 'navigate' && !/\.[a-z0-9]+$/i.test(url.pathname)) {
    e.respondWith(fetch('/index.html'));
  }
});
