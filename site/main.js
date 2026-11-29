// SPDX-License-Identifier: GPL-3.0-or-later

const root = document.documentElement;
const media = matchMedia('(prefers-color-scheme: dark)');

function effectiveTheme() {
  return root.dataset.theme || (media.matches ? 'dark' : 'light');
}

// the hero screenshot follows the page theme
function syncHero() {
  const img = document.getElementById('hero-img');
  if (img) img.src = img.dataset[effectiveTheme()];
}

document.getElementById('theme').addEventListener('click', () => {
  const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
  // going back to what the system prefers drops the override
  if (next === (media.matches ? 'dark' : 'light')) {
    delete root.dataset.theme;
    localStorage.removeItem('theme');
  } else {
    root.dataset.theme = next;
    localStorage.setItem('theme', next);
  }
  syncHero();
});
media.addEventListener('change', syncHero);
syncHero();

for (const btn of document.querySelectorAll('[data-copy]')) {
  btn.addEventListener('click', async () => {
    const text = document.getElementById(btn.dataset.copy).innerText;
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = 'Copied';
    } catch {
      btn.textContent = 'Press Ctrl+C';
      getSelection().selectAllChildren(document.getElementById(btn.dataset.copy));
    }
    setTimeout(() => (btn.textContent = 'Copy'), 1800);
  });
}

// show the latest release without a build step; the number in the page is the fallback
fetch('https://api.github.com/repos/stefanpejcic/Golub/releases/latest')
  .then((r) => (r.ok ? r.json() : null))
  .then((r) => {
    const v = r?.tag_name?.replace(/^v/, '');
    if (v) for (const el of document.querySelectorAll('[data-version]')) el.textContent = v;
  })
  .catch(() => {});
