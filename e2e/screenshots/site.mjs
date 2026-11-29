// SPDX-License-Identifier: GPL-3.0-or-later
// Screenshots for golubmail.com, taken from the static demo build: cd web && npm run build:demo, serve web/dist-demo, then
// DEMO_URL=http://localhost:4791 node screenshots/site.mjs
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.env.DEMO_URL ?? 'http://localhost:4791';
const out = new URL('../../site/screens/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const desktop = { viewport: { width: 1440, height: 900 } };
const tablet = { viewport: { width: 1024, height: 1366 }, deviceScaleFactor: 1, hasTouch: true };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };

const browser = await chromium.launch();

async function session(opts, { theme = 'light', lang = 'en' } = {}) {
  const ctx = await browser.newContext({ ...opts, locale: lang === 'en' ? 'en-US' : lang, colorScheme: theme });
  await ctx.addCookies([
    { name: 'golub_theme', value: theme, url: base },
    { name: 'golub_lang', value: lang, url: base },
  ]);
  // the demo badge is for visitors, not for pictures of the app
  await ctx.addInitScript(() =>
    addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = '[data-testid=demo-banner]{display:none!important}';
      document.head.append(style);
    }),
  );
  const page = await ctx.newPage();
  await page.goto(base + '/');
  await page.getByTestId('login-form').waitFor();
  await page.evaluate(() => fetch('/api/demo/reset', { method: 'POST' }));
  await page.getByTestId('login-form').locator('button[type=submit]').click();
  await page.getByTestId('demo-banner').waitFor({ state: 'attached' });
  await page.waitForTimeout(600);
  return { ctx, page };
}

async function shot(page, name) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}${name}.jpg`, type: 'jpeg', quality: 86 });
  console.log('saved', name);
}

const open = (page, subject) => page.getByText(subject, { exact: true }).first().click();
const settings = (page, patch) =>
  page.evaluate(async (p) => {
    const cur = await (await fetch('/api/settings')).json();
    await fetch('/api/settings', { method: 'PUT', body: JSON.stringify({ ...cur, ...p }) });
  }, patch);

{
  const { ctx, page } = await session(desktop);
  await open(page, 'Welcome to the Golub demo');
  await page.frameLocator('iframe').first().getByText('Things to try').waitFor();
  await shot(page, 'inbox-light');

  await open(page, 'Q3 report draft for review');
  await shot(page, 'attachments');

  await open(page, 'Re: Weekend hiking trip');
  await page.getByText('lake-sunset.png').first().click();
  await page.getByTestId('preview-image').waitFor();
  await shot(page, 'preview');
  await page.keyboard.press('Escape');

  await page.goto(base + '/compose');
  await page.getByTestId('compose-to-input').fill('jordan@example.org');
  await page.keyboard.press('Enter');
  await page.getByTestId('compose-subject').fill('Photos from Saturday');
  await page.getByTestId('compose-to-input').fill('hik');
  await page.getByTestId('suggestions').waitFor();
  await shot(page, 'compose');
  await page.keyboard.press('Escape');

  await page.goto(base + '/mail/INBOX');
  await page.getByTestId('search').fill('report');
  await page.keyboard.press('Enter');
  await open(page, 'Q3 report draft for review');
  await page.getByTestId('search-filters').click();
  await page.getByTestId('filter-attachments').check();
  await shot(page, 'search');
  await page.keyboard.press('Escape');

  await page.goto(base + '/contacts');
  await page.getByText('Priya Natarajan').first().click();
  await shot(page, 'contacts');

  for (const s of ['general', 'identities', 'pgp']) {
    await page.goto(base + `/settings/${s}`);
    await shot(page, `settings-${s}`);
  }

  await settings(page, { threads: true });
  await page.goto(base + '/mail/INBOX');
  await page.getByTestId('thread-toggle').first().click();
  await page.getByText('Re: Weekend hiking trip').first().waitFor();
  await page.getByText('Re: Weekend hiking trip').last().click();
  await shot(page, 'threads');
  await ctx.close();
}

{
  const { ctx, page } = await session(desktop, { theme: 'dark' });
  await open(page, 'Why small tools keep winning · Issue #142');
  await page.frameLocator('iframe').first().getByText('Reading list').waitFor();
  await shot(page, 'inbox-dark');
  await ctx.close();
}

for (const lang of ['ar', 'sv']) {
  const { ctx, page } = await session(desktop, { lang });
  await open(page, 'Pozdrav iz Beograda');
  await shot(page, `lang-${lang}`);
  await ctx.close();
}

{
  const { ctx, page } = await session(tablet);
  await open(page, 'Your package is on the way');
  await page.frameLocator('iframe').first().getByText('Order #PW-48213').waitFor();
  await shot(page, 'tablet');
  await ctx.close();
}

{
  const { ctx, page } = await session(phone);
  await shot(page, 'phone-list');
  await open(page, 'Re: Weekend hiking trip');
  await page.getByText('lake-sunset.png').first().waitFor();
  await shot(page, 'phone-message');
  await page.goto(base + '/mail/INBOX');
  await page.getByTestId('drawer-toggle').click();
  await shot(page, 'phone-folders');
  await page.goto(base + '/compose');
  await page.getByTestId('compose-to-input').waitFor();
  await shot(page, 'phone-compose');
  await ctx.close();
}

await browser.close();
