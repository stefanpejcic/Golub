// SPDX-License-Identifier: GPL-3.0-or-later
// The 1200x630 social previews of the comparison pages: node screenshots/og-vs.mjs
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';

const repo = new URL('../../', import.meta.url);
const file = (p) => new URL(p, repo).href;
const inline = (p, type) => `data:${type};base64,${readFileSync(new URL(p, repo)).toString('base64')}`;
const out = new URL('site/og/', repo).pathname;
mkdirSync(out, { recursive: true });

// the three figures each page leads with, from the README benchmark
const pages = [
  { slug: 'roundcube', name: 'Roundcube', logo: 'site/logos/roundcube.png', facts: [['40×', 'smaller image'], ['10×', 'less memory'], ['10×', 'more inbox loads']] },
  { slug: 'snappymail', name: 'SnappyMail', logo: 'site/logos/snappymail.png', facts: [['13×', 'smaller image'], ['15×', 'less memory'], ['11×', 'more inbox loads']] },
  { slug: 'afterlogic', name: 'Afterlogic WebMail Lite', short: 'Afterlogic', logo: 'site/logos/afterlogic.png', facts: [['55×', 'smaller image'], ['100×', 'less memory'], ['33×', 'more inbox loads']] },
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const p of pages) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Inter; font-weight: 100 900; src: url(${file('web/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')}) format('woff2'); }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; overflow: hidden; position: relative; font-family: Inter, sans-serif; color: #0d0d0d; -webkit-font-smoothing: antialiased;
  background: #fff url(${inline('site/images/hero-waves.svg', 'image/svg+xml')}) center 360px / 1500px auto no-repeat; }
.band { position: absolute; inset: 0 0 auto; height: 8px; background: linear-gradient(135deg, #00add8 0 20%, #34d399 20% 40%, #a78bfa 40% 60%, #f97316 60% 80%, #facc15 80% 100%); }
.wrap { position: absolute; inset: 70px 72px auto; }
.logos { display: flex; align-items: center; gap: 26px; }
.logos img { width: 92px; height: 92px; border-radius: 22px; background: #fff; padding: 10px; box-shadow: 0 0 0 1px #ececec, 0 10px 30px rgb(0 0 0 / .08); }
.logos .them { filter: grayscale(1); opacity: .7; }
.vs { font-size: 34px; font-weight: 600; color: #9b9b9b; }
h1 { margin-top: 38px; font-size: ${p.name.length > 14 ? 60 : 72}px; line-height: 1.02; font-weight: 650; letter-spacing: -0.04em; }
h1 span { color: #9b9b9b; }
.facts { position: absolute; left: 72px; right: 72px; bottom: 64px; display: flex; gap: 14px; }
.fact { flex: 1; padding: 18px 22px; border-radius: 18px; background: rgb(255 255 255 / .85); box-shadow: 0 0 0 1px #ececec; }
.fact b { display: block; font-size: 40px; letter-spacing: -0.03em; }
.fact span { font-size: 20px; color: #6b6b6b; }
.site { position: absolute; right: 72px; top: 92px; padding: 9px 18px; border-radius: 999px; background: #0d0d0d; color: #fff; font-size: 20px; font-weight: 500; }
</style></head><body>
<div class="band"></div>
<div class="wrap">
  <div class="logos"><img src="${inline('web/public/favicon.svg', 'image/svg+xml')}"><span class="vs">vs</span><img class="them" src="${inline(p.logo, 'image/png')}"></div>
  <h1>Golub vs ${p.name}<br><span>a lightweight alternative</span></h1>
</div>
<div class="site">golubmail.com</div>
<div class="facts">${p.facts.map(([n, l]) => `<div class="fact"><b>${n}</b><span>${l} than ${p.short ?? p.name}</span></div>`).join('')}</div>
</body></html>`;
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}vs-${p.slug}.png` });
  console.log('saved site/og/vs-' + p.slug + '.png');
}
await browser.close();
