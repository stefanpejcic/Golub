// SPDX-License-Identifier: GPL-3.0-or-later

import { mount } from 'svelte';
import DemoBanner from './DemoBanner.svelte';
import './demo.css';
import { i18n, ready } from '../lib/locale.svelte';

const RELOADED = 'golub-demo-reloaded';

function controlled(ms: number): Promise<boolean> {
  const sw = navigator.serviceWorker;
  if (sw.controller) return Promise.resolve(true);
  return new Promise((resolve) => {
    sw.addEventListener('controllerchange', () => resolve(true), { once: true });
    setTimeout(() => resolve(!!sw.controller), ms);
  });
}

async function install(): Promise<boolean> {
  if (!window.isSecureContext || !('serviceWorker' in navigator)) return false;
  const reg = await navigator.serviceWorker.register('/demo-sw.js');
  const waiting = controlled(8000);
  // after a hard reload the worker is active but not in charge of this page
  if (!navigator.serviceWorker.controller && reg.active) reg.active.postMessage('claim');
  if (await waiting) return true;
  // one plain reload hands the page to the worker; more would loop
  if (!sessionStorage.getItem(RELOADED)) {
    sessionStorage.setItem(RELOADED, '1');
    location.reload();
    await new Promise(() => {});
  }
  return false;
}

// startDemo installs the fake API and tells whether the app can start
export async function startDemo(): Promise<boolean> {
  let ok = false;
  try {
    ok = await install();
  } catch (e) {
    console.error(e);
  }
  if (!ok) {
    await ready;
    const box = document.createElement('p');
    box.className = 'demo-unsupported';
    box.setAttribute('role', 'alert');
    box.textContent = i18n.t('demo.unsupported');
    document.getElementById('app')!.replaceChildren(box);
    return false;
  }
  sessionStorage.removeItem(RELOADED);
  const host = document.createElement('div');
  document.body.append(host);
  mount(DemoBanner, { target: host });
  return true;
}

export async function resetDemo(): Promise<void> {
  await fetch('/api/demo/reset', { method: 'POST' });
  location.assign('/');
}
