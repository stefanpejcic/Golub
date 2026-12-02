// SPDX-License-Identifier: GPL-3.0-or-later

import { appPath, u } from './base';
const state = $state({ path: appPath(), search: location.search });

addEventListener('popstate', () => {
  state.path = appPath();
  state.search = location.search;
});

let guard: (() => Promise<boolean>) | null = null;

export const route = {
  setGuard(fn: (() => Promise<boolean>) | null) {
    guard = fn;
  },
  get path() {
    return state.path;
  },
  get search() {
    return state.search;
  },
  get compose(): URLSearchParams | null {
    // A fresh, read-only snapshot per navigation; nothing mutates it.
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    return state.path === '/compose' ? new URLSearchParams(state.search) : null;
  },
  get contacts(): boolean {
    return state.path === '/contacts';
  },
  get settingsSection(): string | null {
    const m = /^\/settings(?:\/([\w-]+))?\/?$/.exec(state.path);
    return m ? (m[1] ?? 'general') : null;
  },
  async go(path: string): Promise<boolean> {
    const leavingCompose = state.path === '/compose' && !path.startsWith('/compose');
    if (leavingCompose && guard && !(await guard())) return false;
    if (u(path) !== location.pathname + location.search) history.pushState(null, '', u(path));
    state.path = appPath();
    state.search = location.search;
    return true;
  },
  sync() {
    state.path = appPath();
    state.search = location.search;
  },
};
