// SPDX-License-Identifier: GPL-3.0-or-later
// The 1200x630 social preview for golubmail.com, drawn with the app's own font and colours: node screenshots/og.mjs
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const repo = new URL('../../', import.meta.url);
const file = (p) => new URL(p, repo).href;
const version = execFileSync('git', ['describe', '--tags', '--abbrev=0', '--match', 'v*'], { cwd: repo, encoding: 'utf8' }).trim();
// a page set from a string may not load file: images, so they go in as data
const inline = (p, type) => `data:${type};base64,${readFileSync(new URL(p, repo)).toString('base64')}`;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Inter; font-weight: 100 900; src: url(${file('web/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')}) format('woff2'); }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; overflow: hidden; background: #fff url(${inline('site/images/hero-waves.svg', 'image/svg+xml')}) center 330px / 1500px auto no-repeat; color: #0d0d0d; font-family: Inter, sans-serif; -webkit-font-smoothing: antialiased; position: relative; }
.band { position: absolute; inset: 0 0 auto; height: 8px; background: linear-gradient(135deg, #00add8 0 20%, #34d399 20% 40%, #a78bfa 40% 60%, #f97316 60% 80%, #facc15 80% 100%); }
.copy { position: absolute; left: 72px; top: 72px; width: 520px; }
.brand { display: flex; align-items: center; gap: 14px; font-size: 30px; font-weight: 600; letter-spacing: -0.02em; }
.brand img { width: 52px; height: 52px; border-radius: 12px; }
h1 { margin-top: 48px; font-size: 56px; line-height: 1.04; font-weight: 600; letter-spacing: -0.04em; }
p { margin-top: 24px; font-size: 23px; line-height: 1.45; color: #6b6b6b; }
.pills { position: absolute; left: 72px; bottom: 64px; display: flex; gap: 10px; }
.pill { padding: 9px 18px; border-radius: 999px; font-size: 19px; font-weight: 500; background: #f1f1f1; }
.pill.dark { background: #0d0d0d; color: #fff; }
.shot { position: absolute; left: 640px; top: 70px; width: 900px; border: 1px solid #ececec; border-radius: 22px; overflow: hidden; box-shadow: 0 1px 2px rgb(0 0 0 / .04), 0 24px 60px rgb(0 0 0 / .12); }
.shot img { display: block; width: 100%; }
</style></head><body>
<div class="band"></div>
<div class="copy">
  <div class="brand"><img src="${inline('web/public/favicon.svg', 'image/svg+xml')}">Golub</div>
  <h1>Fast, private webmail for your own mail server.</h1>
  <p>Open source, for Dovecot, Postfix or any IMAP and SMTP server. One 7&nbsp;MB container.</p>
</div>
<div class="pills"><span class="pill dark">golubmail.com</span><span class="pill">Open source</span><span class="pill">${version}</span></div>
<div class="shot"><img src="${inline('site/screens/inbox-dark.jpg', 'image/jpeg')}"></div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: new URL('site/og.png', repo).pathname });
await browser.close();
console.log('saved site/og.png');
