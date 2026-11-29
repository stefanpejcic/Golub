// SPDX-License-Identifier: GPL-3.0-or-later
// A 1200x630 social preview for every page of golubmail.com, with its own title: node screenshots/og-pages.mjs
// It reads titles and descriptions from a fresh build, so run it again after adding or renaming pages.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const repo = new URL('../../', import.meta.url);
const path = (p) => new URL(p, repo).pathname;
const file = (p) => new URL(p, repo).href;
const inline = (p, type) => `data:${type};base64,${readFileSync(new URL(p, repo)).toString('base64')}`;
const out = path('site/og/');
const built = path('.og-build/');
mkdirSync(out, { recursive: true });

execFileSync(process.execPath, [path('site/build.mjs'), built], { stdio: 'ignore' });
const pages = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? pages(p) : f === 'index.html' ? [p] : [];
  });

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

const todo = [];
for (const f of pages(built)) {
  const url = '/' + f.slice(built.length).replace(/index\.html$/, '');
  // the home page has the main image and the comparison pages have their own
  if (url === '/' || url.startsWith('/alternatives/')) continue;
  const html = readFileSync(f, 'utf8');
  const title = unesc(/<title>(.*?) · Golub<\/title>/.exec(html)?.[1] ?? '');
  // a version number in the text would be out of date after the next release
  const description = unesc(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '').replace(/ \d+\.\d+\.\d+/g, '');
  const name = url.replace(/^\/|\/$/g, '').replace(/\//g, '-');
  todo.push({ name, title, description, section: url.startsWith('/docs/') ? 'Documentation' : 'Golub' });
}
rmSync(built, { recursive: true, force: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const p of todo) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Inter; font-weight: 100 900; src: url(${file('web/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')}) format('woff2'); }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; overflow: hidden; position: relative; font-family: Inter, sans-serif; color: #0d0d0d; -webkit-font-smoothing: antialiased;
  background: #fff url(${inline('site/images/hero-waves.svg', 'image/svg+xml')}) center 380px / 1500px auto no-repeat; }
.band { position: absolute; inset: 0 0 auto; height: 8px; background: linear-gradient(135deg, #00add8 0 20%, #34d399 20% 40%, #a78bfa 40% 60%, #f97316 60% 80%, #facc15 80% 100%); }
.brand { position: absolute; left: 72px; top: 72px; display: flex; align-items: center; gap: 14px; font-size: 30px; font-weight: 600; letter-spacing: -0.02em; }
.brand img { width: 52px; height: 52px; border-radius: 12px; }
.brand span { color: #9b9b9b; font-weight: 500; }
.site { position: absolute; right: 72px; top: 80px; padding: 9px 18px; border-radius: 999px; background: #0d0d0d; color: #fff; font-size: 20px; font-weight: 500; }
h1 { position: absolute; left: 72px; right: 72px; top: 200px; font-size: ${p.title.length > 24 ? 64 : 78}px; line-height: 1.04; font-weight: 650; letter-spacing: -0.04em; }
p { position: absolute; left: 72px; right: 160px; top: ${p.title.length > 24 ? 300 : 310}px; font-size: 28px; line-height: 1.4; color: #6b6b6b;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
</style></head><body>
<div class="band"></div>
<div class="brand"><img src="${inline('web/public/favicon.svg', 'image/svg+xml')}">Golub${p.section === 'Documentation' ? ' <span>· Documentation</span>' : ''}</div>
<div class="site">golubmail.com</div>
<h1>${esc(p.title)}</h1>
<p>${esc(p.description)}</p>
</body></html>`;
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}${p.name}.png` });
  console.log(`saved site/og/${p.name}.png`);
}
await browser.close();
