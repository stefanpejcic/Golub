// SPDX-License-Identifier: GPL-3.0-or-later
// Builds golubmail.com into ../_site: wraps each page in the shared layout and fills in releases and languages from the repo.
// node site/build.mjs [outDir]

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const out = process.argv[2] ?? join(repo, '_site');
const origin = 'https://golubmail.com';
const github = 'https://github.com/stefanpejcic/Golub';

const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function releases() {
  const tags = git('tag', '--list', 'v*', '--sort=-version:refname').split('\n').filter((t) => /^v\d+\.\d+\.\d+$/.test(t));
  return tags.map((tag, i) => {
    const prev = tags[i + 1];
    const subjects = git('log', '--no-merges', '--format=%s', prev ? `${prev}..${tag}` : tag).split('\n').filter(Boolean);
    const groups = { feat: [], fix: [], perf: [] };
    for (const s of subjects) {
      const m = /^(feat|fix|perf)(\([^)]*\))?!?:\s*(.+)$/.exec(s);
      if (m) groups[m[1]].push(m[3].charAt(0).toUpperCase() + m[3].slice(1));
    }
    return { tag, version: tag.slice(1), date: git('log', '-1', '--format=%cs', tag), count: subjects.length, groups };
  });
}

function date(d) {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function releaseHtml(r, limit, latest = false) {
  const titles = { feat: 'New', fix: 'Fixed', perf: 'Faster' };
  let body = '';
  for (const [k, list] of Object.entries(r.groups)) {
    if (!list.length) continue;
    const shown = list.slice(0, limit);
    const more = list.length - shown.length;
    body += `<h4>${titles[k]}</h4><ul>${shown.map((s) => `<li>${esc(s)}</li>`).join('')}${more > 0 ? `<li class="muted">and ${more} more</li>` : ''}</ul>`;
  }
  if (!body) body = '<p class="muted">Maintenance release: tests, documentation and build updates.</p>';
  return `<article class="release" id="v${r.version}">
  <header><h3><a href="${github}/releases/tag/${r.tag}">Golub ${r.version}</a>${latest ? '<span class="latest">Latest</span>' : ''}</h3><time datetime="${r.date}">${date(r.date)}</time></header>
  ${body}
  <p class="release-links"><a href="${github}/releases/tag/${r.tag}">Release notes</a><span aria-hidden="true">·</span><code>ghcr.io/stefanpejcic/golub:${r.version}</code></p>
</article>`;
}

function newsList(list, n) {
  return `<ul class="news-list">${list
    .slice(0, n)
    .map((r) => {
      const first = r.groups.feat[0] ?? r.groups.perf[0] ?? r.groups.fix[0] ?? 'Maintenance release';
      return `<li><a href="/news/#v${r.version}"><span class="news-title">Golub ${r.version}</span><span class="news-text">${esc(first)}</span></a><time datetime="${r.date}">${date(r.date)}</time></li>`;
    })
    .join('')}</ul>`;
}

function languages() {
  const dir = join(repo, 'web/src/locales');
  const en = JSON.parse(readFileSync(join(dir, 'en.json'), 'utf8'));
  const total = Object.keys(en).length;
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const code = f.slice(0, -5);
      const cat = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      const done = Object.keys(en).filter((k) => k in cat).length;
      return { code, name: cat[`language.${code}`] ?? code, english: new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code, pct: Math.floor((done / total) * 100) };
    })
    .sort((a, b) => (a.code === 'en' ? -1 : b.code === 'en' ? 1 : a.english.localeCompare(b.english)));
}

function languageTable(list) {
  return `<div class="table-wrap"><table class="langs"><thead><tr><th scope="col">Language</th><th scope="col">Code</th><th scope="col">Translated</th></tr></thead><tbody>${list
    .map(
      (l) =>
        `<tr><th scope="row"><span lang="${l.code}">${esc(l.name)}</span>${l.name !== l.english ? ` <span class="muted">${esc(l.english)}</span>` : ''}</th><td><code>${l.code}</code></td><td><span class="meter" style="--pct:${l.pct}%"><span></span></span> ${l.pct}%</td></tr>`,
    )
    .join('')}</tbody></table></div>`;
}

function pages(dir, base = dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? pages(p, base) : f.endsWith('.html') ? [relative(base, p)] : [];
  });
}

// the star count is read once at build time, so visitors' browsers never call GitHub
async function stars() {
  try {
    const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'golubmail.com build' };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const res = await fetch('https://api.github.com/repos/stefanpejcic/Golub', { headers, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const n = (await res.json()).stargazers_count;
    return Number.isInteger(n) ? n : null;
  } catch {
    return null;
  }
}

const starCount = await stars();
const rel = releases();
const latest = rel[0] ?? { version: '0.0.0', date: new Date().toISOString().slice(0, 10) };
const langs = languages();
const cta = readFileSync(join(here, 'cta.html'), 'utf8').replace(/^<!--.*-->\n/gm, '');
// the footer's Ask AI links open each assistant with this question already typed
const aiQuestion = `What is Golub (${origin}/), what are its main features, and how does it compare to Roundcube and SnappyMail?`;
const askAI = readFileSync(join(here, 'ask-ai.html'), 'utf8').replace(/^<!--.*-->\n/gm, '').replaceAll('{{ai-question}}', encodeURIComponent(aiQuestion));
// the 404 page fills the window on its own, so it goes without the closing band
const layoutFor = (file) => readFileSync(join(here, 'layout.html'), 'utf8').replace('{{cta}}', file === '404.html' ? '' : cta);
const layout = layoutFor('');
const vars = {
  version: latest.version,
  minor: latest.version.split('.').slice(0, 2).join('.'),
  'ask-ai': askAI,
  date: date(latest.date),
  'iso-date': latest.date,
  stars: starCount === null ? 'GitHub' : `★ ${starCount.toLocaleString('en-US')}`,
  'stars-badge': starCount === null ? '' : `<span class="stars">${starCount.toLocaleString('en-US')}</span>`,
  'stars-label': starCount === null ? '' : `, ${starCount.toLocaleString('en-US')} stars`,
  year: String(new Date().getUTCFullYear()),
  languages: String(langs.length),
  'language-names': langs.map((l) => l.english).join(', ').replace(/, ([^,]*)$/, ' and $1'),
  'language-table': languageTable(langs),
  'news-latest': newsList(rel, 3),
  'news-all': rel.map((r, i) => releaseHtml(r, 12, i === 0)).join('\n'),
  // the license page shows the LICENSE file itself, so the two can never differ
  'license-text': readFileSync(join(here, '..', 'LICENSE'), 'utf8').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
};
const fill = (s) => s.replace(/\{\{([a-z-]+)\}\}/g, (m, k) => vars[k] ?? m);


// docs: the markdown in site/docs, written like the old GitHub wiki, rendered into the same layout
const { Marked } = await import(pathToFileURL(join(repo, 'web/node_modules/marked/lib/marked.esm.js')).href);
const docsDir = join(here, 'docs');
const docSlug = (name) => (name === 'Home' ? '' : name.toLowerCase());
const headingId = (text) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');

// wiki links like (Installation) or (Settings#general) become /docs/installation/ and /docs/settings/#general
function docHref(href) {
  if (/^(https?:|mailto:|#|\/)/.test(href)) return href;
  if (href.startsWith('images/')) return `/docs/${href}`;
  const [page, hash] = href.split('#');
  const slug = docSlug(page);
  return `/docs/${slug ? slug + '/' : ''}${hash ? '#' + hash : ''}`;
}

function renderDoc(md) {
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        return `<h${depth} id="${headingId(inner)}">${inner}</h${depth}>\n`;
      },
      link({ href, title, tokens }) {
        const inner = this.parser.parseInline(tokens);
        return `<a href="${esc(docHref(href))}"${title ? ` title="${esc(title)}"` : ''}>${inner}</a>`;
      },
      image({ href, title, text }) {
        return `<img src="${esc(docHref(href))}" alt="${esc(text)}" loading="lazy"${title ? ` title="${esc(title)}"` : ''} />`;
      },
      table(token) {
        const head = token.header.map((c) => `<th scope="col">${this.parser.parseInline(c.tokens)}</th>`).join('');
        const rows = token.rows.map((r) => `<tr>${r.map((c) => `<td>${this.parser.parseInline(c.tokens)}</td>`).join('')}</tr>`).join('');
        return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>\n`;
      },
    },
  });
  return marked.parse(md);
}

// the sidebar follows _Sidebar.md: bold lines are group titles, list items are pages
function docsNav(current) {
  const lines = readFileSync(join(docsDir, '_Sidebar.md'), 'utf8').split('\n');
  let html = '';
  let open = false;
  for (const line of lines) {
    const group = /^\*\*([^*[]+)\*\*$/.exec(line.trim());
    const home = /^\*\*\[([^\]]+)\]\(([^)]+)\)\*\*$/.exec(line.trim());
    const item = /^- \[([^\]]+)\]\(([^)]+)\)/.exec(line.trim());
    const link = (text, page) => {
      const here = page === current ? ' aria-current="page"' : '';
      return `<a href="${docHref(page)}"${here}>${esc(text)}</a>`;
    };
    if (home) html += link('Overview', home[2]);
    else if (group) {
      if (open) html += '</div>';
      html += `<div class="docs-group"><h2>${esc(group[1])}</h2>`;
      open = true;
    } else if (item) html += link(item[1], item[2]);
  }
  if (open) html += '</div>';
  return `<nav class="docs-nav" aria-label="Documentation">${html}</nav>`;
}

function docPages() {
  return readdirSync(docsDir)
    .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
    .map((f) => {
      const name = f.slice(0, -3);
      const md = readFileSync(join(docsDir, f), 'utf8');
      const title = (/^#\s+(.+)$/m.exec(md)?.[1] ?? name).trim();
      // <!-- description: ... --> sets the search snippet when the first paragraph is only a lead-in; GitHub doesn't show it
      const given = /^<!--\s*description:\s*([\s\S]+?)\s*-->\n*/m.exec(md);
      const body = md.replace(/^#\s+.+\n+/m, '').replace(/^<!--\s*description:[\s\S]+?-->\n*/m, '');
      const lead = /^(?!!\[|#|-|\||```)(.+)$/m.exec(body)?.[1] ?? '';
      const text = lead.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[`*]/g, '');
      // search snippets stay under about 160 characters: the first sentence, or the first words of it
      const first = /^.+?[.!?](\s|$)/.exec(text)?.[0].trim() ?? text;
      const description = given ? given[1].replace(/\s+/g, ' ') : first.length <= 160 ? first : first.slice(0, 157).replace(/\s+\S*$/, '') + '…';
      return { name, slug: docSlug(name), title: name === 'Home' ? 'Documentation' : title, description, html: renderDoc(body) };
    });
}


// every screenshot (/screens/*.jpg, /docs/images/*.png) becomes a <picture> with the AVIF and WebP copies made by
// e2e/screenshots/optimize.mjs, so browsers fetch a fraction of the bytes
const shotWidths = {};
for (const [dir, url] of [['screens', '/screens/'], ['docs/images', '/docs/images/']]) {
  for (const f of readdirSync(join(here, dir))) {
    const m = /^(.+)-(\d+)\.avif$/.exec(f);
    if (m) (shotWidths[url + m[1]] ??= []).push(Number(m[2]));
  }
}
function pictures(html) {
  return html.replace(/<img ([^>]*?)src="(\/(?:screens|docs\/images)\/[\w-]+)\.(jpg|png)"([^>]*?)\s*\/?>/g, (tag, before, base, ext, after) => {
    const widths = (shotWidths[base] ?? []).sort((a, b) => a - b);
    if (!widths.length) return tag;
    const narrow = /\/(phone|mobile)-/.test(base);
    const sizes = narrow ? '(max-width: 640px) 50vw, 320px' : base.startsWith('/docs/') ? '(max-width: 900px) 100vw, 768px' : '(max-width: 900px) 100vw, 60vw';
    const set = (type) => widths.map((w) => `${base}-${w}.${type} ${w}w`).join(', ');
    return `<picture><source type="image/avif" srcset="${set('avif')}" sizes="${sizes}" /><source type="image/webp" srcset="${set('webp')}" sizes="${sizes}" /><img ${before}src="${base}.${ext}"${after} /></picture>`;
  });
}

// a page uses its own social image from site/og (made by e2e/screenshots/og-pages.mjs) when there is one
const ogFor = (path) => {
  const name = path.replace(/^\/|\/$/g, '').replace(/\//g, '-');
  return name && existsSync(join(here, 'og', `${name}.png`)) ? `/og/${name}.png` : '/og.png';
};

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// text of a page for llms-full.txt and FAQ answers: tags dropped, entities decoded, whitespace folded
function text(html) {
  return html
    .replace(/<(script|style|dialog|svg|nav)[\s\S]*?<\/\1>/g, '')
    .replace(/<(h[1-4])[^>]*>/g, '\n\n## ')
    .replace(/<(li)[^>]*>/g, '\n- ')
    .replace(/<\/(p|h[1-4]|tr|summary|div|figcaption)>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const organization = { '@type': 'Organization', '@id': `${origin}/#project`, name: 'Golub', url: `${origin}/`, logo: `${origin}/golub.svg`, sameAs: [github] };

function structured(meta, path, content) {
  const graph = [organization, { '@type': 'WebSite', '@id': `${origin}/#site`, url: `${origin}/`, name: 'Golub', publisher: { '@id': organization['@id'] } }];
  if (path === '/') {
    graph.push({
      '@type': 'SoftwareApplication',
      name: 'Golub',
      description: meta.description,
      url: `${origin}/`,
      applicationCategory: 'CommunicationApplication',
      applicationSubCategory: 'Webmail client',
      operatingSystem: 'Linux (Docker, amd64 and arm64)',
      softwareVersion: latest.version,
      datePublished: latest.date,
      license: 'https://www.gnu.org/licenses/gpl-3.0.html',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      downloadUrl: `${origin}/download/`,
      installUrl: `${origin}/docs/installation/`,
      codeRepository: github,
      programmingLanguage: 'Go',
      screenshot: `${origin}/screens/inbox-light.jpg`,
      featureList: 'IMAP and SMTP webmail, threads, full-text search, OpenPGP, contacts, single sign-on, dark mode, mobile layout, right-to-left languages',
      author: { '@id': organization['@id'] },
    });
  } else if (meta.title) {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Golub', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: meta.title, item: origin + path },
      ],
    });
  }
  const faq = [...content.matchAll(/<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)].map((m) => ({
    '@type': 'Question',
    name: text(m[1]),
    acceptedAnswer: { '@type': 'Answer', text: text(m[2]) },
  }));
  if (faq.length) graph.push({ '@type': 'FAQPage', mainEntity: faq });
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;
}

const urls = [];
const llms = [];
// preview-* pages are design drafts for the local preview only, never published
const drafts = process.env.GOLUB_SITE_DRAFTS === '1';
for (const file of pages(join(here, 'pages')).filter((f) => drafts || !f.startsWith('preview-')).sort((a, b) => (a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b)))) {
  const src = readFileSync(join(here, 'pages', file), 'utf8');
  const meta = JSON.parse(fill(/<!--meta (.+?) -->/.exec(src)?.[1] ?? '{}'));
  const content = fill(src.replace(/<!--meta .+? -->\n?/, ''));
  const path = '/' + file.replace(/index\.html$/, '').replace(/\.html$/, '');
  const title = meta.title ? `${meta.title} · Golub` : 'Golub: fast, private webmail for your own mail server';
  let html = layoutFor(file)
    .replace(/\{\{title\}\}/g, esc(title))
    .replace(/\{\{description\}\}/g, esc(meta.description ?? ''))
    .replace(/\{\{canonical\}\}/g, origin + path)
    .replace(/\{\{og\}\}/g, meta.og ?? ogFor(path))
    .replace('{{head}}', file === '404.html' ? '<meta name="robots" content="noindex" />' : structured(meta, path, content))
    .replace('{{content}}', content);
  // the current section gets the selected look, like the open folder in the app
  html = html.replace(new RegExp(`data-nav="${meta.nav ?? '-'}"`, 'g'), 'aria-current="page"');
  html = pictures(fill(html));
  const target = join(out, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, html);
  if (file === '404.html' || file.startsWith('preview-')) continue;
  urls.push(origin + path);
  llms.push({ path, title: meta.title ?? 'Home', description: meta.description ?? '', body: text(content) });
}

// the order of the sidebar decides previous and next
const sidebarOrder = [...readFileSync(join(docsDir, '_Sidebar.md'), 'utf8').matchAll(/\]\(([^)#]+)\)/g)].map((m) => m[1]);
const allDocs = docPages().sort((a, b) => sidebarOrder.indexOf(a.name) - sidebarOrder.indexOf(b.name));
const docUrl = (d) => `/docs/${d.slug ? d.slug + '/' : ''}`;
// the bold headings of the sidebar group the pages: Administrators, Users, Contributors
const docGroup = {};
{
  let group = '';
  for (const line of readFileSync(join(docsDir, '_Sidebar.md'), 'utf8').split('\n')) {
    const heading = /^\*\*([^[*]+)\*\*$/.exec(line.trim());
    if (heading) group = heading[1];
    const link = /\]\(([^)#]+)\)/.exec(line);
    if (link && group) docGroup[link[1]] = group;
  }
}
const sep = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3.5 4.5 4.5-4.5 4.5" /></svg>';
const crumbs = (d) =>
  `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a>${sep}${
    d.slug ? `<a href="/docs/">Documentation</a>${sep}${docGroup[d.name] ? `<span>${esc(docGroup[d.name])}</span>${sep}` : ''}<span aria-current="page">${esc(d.title)}</span>` : '<span aria-current="page">Documentation</span>'
  }</nav>`;
const searchIndex = [];
const arrow = (dir) =>
  `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="${dir === 'prev' ? 'm10 3.5-4.5 4.5 4.5 4.5' : 'm6 3.5 4.5 4.5-4.5 4.5'}" /></svg>`;

for (const [i, d] of allDocs.entries()) {
  const path = docUrl(d);
  // "on this page" lists the sections of pages long enough to need it
  const heads = [...d.html.matchAll(/<h([23]) id="([^"]+)">([\s\S]*?)<\/h\1>/g)].map((m) => ({ level: m[1], id: m[2], text: text(m[3]) }));
  const toc =
    heads.filter((h) => h.level === '2').length >= 3
      ? `<nav class="doc-toc" aria-label="On this page"><h2>On this page</h2>${heads
          .map((h) => `<a href="#${h.id}" class="l${h.level}">${esc(h.text)}</a>`)
          .join('')}</nav>`
      : '';
  const prev = allDocs[i - 1];
  const next = allDocs[i + 1];
  const pager = `<nav class="doc-pager" aria-label="Previous and next page">${
    prev ? `<a class="prev" href="${docUrl(prev)}">${arrow('prev')}<span><small>Previous</small>${esc(prev.title)}</span></a>` : '<span></span>'
  }${next ? `<a class="next" href="${docUrl(next)}"><span><small>Next</small>${esc(next.title)}</span>${arrow('next')}</a>` : ''}</nav>`;
  searchIndex.push({ url: path, title: d.title, headings: heads.map((h) => ({ id: h.id, text: h.text })), text: text(d.html).replace(/\s+/g, ' ').slice(0, 4000) });
  const content = `      <header class="page-head waves">
        <div class="wrap">
          <h1>${esc(d.title)}</h1>
          ${crumbs(d)}
        </div>
      </header>
      <div class="section">
        <div class="wrap docs${toc ? ' has-toc' : ''}">
          <div class="docs-side">
            <div class="docs-search" data-docs-search>
              <svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="m13.5 13.5-3.3-3.3" /></svg>
              <input type="search" placeholder="Search the docs" aria-label="Search the documentation" autocomplete="off" />
              <div class="docs-results" role="listbox" hidden></div>
            </div>
            ${docsNav(d.name)}
          </div>
          <article class="prose doc">
${d.html}
            ${pager}
            <p class="fine doc-edit"><a href="${github}/edit/main/site/docs/${d.name}.md">Edit this page on GitHub</a></p>
          </article>
          ${toc}
        </div>
      </div>`;
  const meta = { title: d.title, description: d.description, nav: 'docs' };
  let html = layout
    .replace(/\{\{title\}\}/g, esc(`${d.title} · Golub`))
    .replace(/\{\{description\}\}/g, esc(d.description))
    .replace(/\{\{canonical\}\}/g, origin + path)
    .replace(/\{\{og\}\}/g, ogFor(path))
    .replace('{{head}}', structured(meta, path, content))
    .replace('{{content}}', content);
  html = pictures(fill(html.replace(/data-nav="docs"/g, 'aria-current="page"')));
  const target = join(out, path, 'index.html');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, html);
  urls.push(origin + path);
  llms.push({ path, title: `Docs: ${d.title}`, description: d.description, body: text(d.html) });
}
// the old wiki named pages like their files (/docs/cPanel/); those addresses send you on to the lowercase ones
for (const d of allDocs) {
  if (!d.slug || d.name === d.slug) continue;
  const to = docUrl(d);
  const target = join(out, 'docs', d.name, 'index.html');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(
    target,
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(d.title)} · Golub</title><link rel="canonical" href="${origin + to}"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${to}"><script>location.replace(${JSON.stringify(to)} + location.hash)</script></head><body><a href="${to}">${esc(d.title)}</a></body></html>\n`,
  );
}
// the docs search reads this once, the first time someone types in the box
writeFileSync(join(out, 'docs', 'search.json'), JSON.stringify(searchIndex));

// llms.txt (llmstxt.org) points AI tools at the pages; llms-full.txt holds their text so one fetch is enough
const llmsIndex = `# Golub

> Golub is a free, open-source, self-hosted webmail client written in Go. It works with any IMAP and SMTP server, runs as one 7 MB container with no database, and keeps no state. Current release: ${latest.version}. License: GPL-3.0-or-later.

Golub is a lightweight alternative to Roundcube, SnappyMail and Afterlogic WebMail Lite. It is a web client, not a mail server. Settings, contacts and signatures live in the user's own mailbox. It supports threads, full-text search, OpenPGP, contacts, single sign-on, branding, dark mode, a mobile layout and ${langs.length} languages (${vars['language-names']}).

On hosting control panels, Golub installs on cPanel & WHM as a plugin next to Roundcube (signed in with the cPanel session, settings and updates in WHM), ships with OpenPanel as a webmail client you switch to in OpenAdmin, and signs users in from any other panel with single sign-on.

## Pages

${llms.map((p) => `- [${p.title}](${origin}${p.path}): ${p.description}`).join('\n')}

## Documentation

- [Documentation](${origin}/docs/): installation, configuration, single sign-on, branding, every page of the interface
- [cPanel & WHM](${origin}/docs/cpanel/): the cPanel plugin, Golub next to Roundcube in webmail
- [OpenPanel](${origin}/docs/openpanel/): switching OpenPanel's webmail to Golub
- [Source code](${github}): Go and Svelte, GPL-3.0-or-later
- [Releases](${github}/releases): container images at ghcr.io/stefanpejcic/golub
- [Live demo](https://demo.golubmail.com/): the real interface with made-up mail, running in the browser

## Optional

- [Full text of this site](${origin}/llms-full.txt)
`;
writeFileSync(join(out, 'llms.txt'), llmsIndex);
writeFileSync(join(out, 'llms-full.txt'), llms.map((p) => `# ${p.title}\n\nURL: ${origin}${p.path}\n\n${p.body}`).join('\n\n---\n\n') + '\n');

for (const [from, to] of [
  ['site/style.css', 'style.css'],
  ['site/main.js', 'main.js'],
  ['site/screens', 'screens'],
  ['site/logos', 'logos'],
  ['site/images', 'images'],
  ['site/docs/images', 'docs/images'],
  ['assets', 'assets'],
  ['web/src/theme/tokens.css', 'tokens.css'],
  ['web/public/favicon.svg', 'favicon.svg'],
  ['web/public/golub.svg', 'golub.svg'],
  ['site/og.png', 'og.png'],
  ['site/og', 'og'],
]) {
  cpSync(join(repo, from), join(out, to), { recursive: true });
}

const fonts = join(repo, 'web/node_modules/@fontsource-variable/inter/files');
if (!existsSync(fonts)) throw new Error('run npm ci in web first, the site uses the app font');
mkdirSync(join(out, 'fonts'));
for (const f of ['inter-latin-wght-normal.woff2', 'inter-latin-ext-wght-normal.woff2']) cpSync(join(fonts, f), join(out, 'fonts', f));

// security.txt (RFC 9116) says where to report vulnerabilities; it expires a year after each build, so it never goes stale
const securityTxt = [
  'Contact: https://github.com/stefanpejcic/Golub/security/advisories/new',
  `Expires: ${new Date(Date.now() + 365 * 864e5).toISOString().replace(/\.\d+Z$/, 'Z')}`,
  'Policy: https://github.com/stefanpejcic/Golub/security/policy',
  'Preferred-Languages: en, sr',
  `Canonical: ${origin}/.well-known/security.txt`,
].join('\n') + '\n';
mkdirSync(join(out, '.well-known'), { recursive: true });
writeFileSync(join(out, '.well-known', 'security.txt'), securityTxt);
writeFileSync(join(out, 'security.txt'), securityTxt);
writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
writeFileSync(
  join(out, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`,
);
console.log(`built ${urls.length} pages into ${out}, latest release ${latest.version}, ${langs.length} languages`);
