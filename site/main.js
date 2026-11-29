// SPDX-License-Identifier: GPL-3.0-or-later

const root = document.documentElement;

// theme: system, light or dark, kept in this browser only
function setTheme(value) {
  root.dataset.theme = value;
  try {
    if (value === 'system') localStorage.removeItem('golub_theme');
    else localStorage.setItem('golub_theme', value);
  } catch {
    // private windows may refuse storage; the choice then lasts for this page
  }
  for (const b of document.querySelectorAll('.themes button')) b.setAttribute('aria-checked', String(b.dataset.value === value));
}
for (const b of document.querySelectorAll('.themes button')) b.addEventListener('click', () => setTheme(b.dataset.value));
setTheme(root.dataset.theme || 'system');

// small screens fold the navigation into a menu
const menu = document.querySelector('.menu-btn');
const nav = document.getElementById('nav');
menu?.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menu.setAttribute('aria-expanded', String(open));
});

for (const btn of document.querySelectorAll('[data-copy]')) {
  btn.addEventListener('click', async () => {
    const source = document.getElementById(btn.dataset.copy);
    try {
      await navigator.clipboard.writeText(source.innerText);
      btn.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren(source);
      btn.textContent = 'Press Ctrl+C';
    }
    setTimeout(() => (btn.textContent = 'Copy'), 1800);
  });
}

// screenshots page: device tabs and a lightbox
const tabs = document.querySelectorAll('.tabs [role=tab]');
for (const tab of tabs) {
  tab.addEventListener('click', () => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
    history.replaceState(null, '', `#${tab.dataset.hash}`);
  });
  if (location.hash === `#${tab.dataset.hash}`) tab.click();
}

const box = document.querySelector('dialog.lightbox');
if (box) {
  const img = box.querySelector('img');
  const title = box.querySelector('.lightbox-title');
  for (const btn of document.querySelectorAll('[data-zoom]')) {
    btn.addEventListener('click', () => {
      const small = btn.querySelector('img');
      img.src = small.src;
      img.alt = small.alt;
      title.textContent = btn.closest('figure').querySelector('strong')?.textContent ?? '';
      box.showModal();
    });
  }
  box.addEventListener('click', (e) => e.target === box && box.close());
  box.querySelector('[data-close]').addEventListener('click', () => box.close());
}

// home page screenshot slider: tabs, arrows and a slow autoplay that stops once someone takes over
const slider = document.querySelector('[data-slider]');
if (slider) {
  const slides = [...slider.querySelectorAll('[data-slide]')];
  const tabs = [...slider.querySelectorAll('[data-go]')];
  let current = 0;
  let timer;
  const show = (i) => {
    current = (i + slides.length) % slides.length;
    slides.forEach((s, n) => (s.hidden = n !== current));
    tabs.forEach((t, n) => t.setAttribute('aria-selected', String(n === current)));
  };
  const stop = () => clearInterval(timer);
  for (const t of tabs) t.addEventListener('click', () => (stop(), show(Number(t.dataset.go))));
  for (const b of slider.querySelectorAll('[data-step]')) b.addEventListener('click', () => (stop(), show(current + Number(b.dataset.step))));
  slider.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      stop();
      show(current + (e.key === 'ArrowRight' ? 1 : -1));
    }
  });
  // a horizontal swipe on the screenshot moves to the next or previous one; vertical moves still scroll the page
  const area = slider.querySelector('.slides');
  let startX = null;
  let startY = 0;
  area.style.touchAction = 'pan-y';
  area.addEventListener('pointerdown', (e) => {
    startX = e.clientX;
    startY = e.clientY;
  });
  area.addEventListener('pointerup', (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    startX = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      stop();
      show(current + (dx < 0 ? 1 : -1));
    }
  });
  area.addEventListener('pointercancel', () => (startX = null));
  area.addEventListener('dragstart', (e) => e.preventDefault());
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    timer = setInterval(() => show(current + 1), 6000);
    slider.addEventListener('pointerenter', stop, { once: true });
    slider.addEventListener('focusin', stop, { once: true });
  }
}

// home page feature mailbox: folders filter the list, counts come from the list itself
const mailbox = document.querySelector('[data-box]');
if (mailbox) {
  const rows = [...mailbox.querySelectorAll('[data-in]')];
  for (const c of mailbox.querySelectorAll('[data-count]')) {
    const f = c.dataset.count;
    c.textContent = String(f === 'all' ? rows.length : rows.filter((r) => r.dataset.in === f).length);
  }
  const buttons = mailbox.querySelectorAll('[data-folder]');
  for (const b of buttons) {
    b.addEventListener('click', () => {
      for (const x of buttons) x.setAttribute('aria-pressed', String(x === b));
      for (const r of rows) r.hidden = b.dataset.folder !== 'all' && r.dataset.in !== b.dataset.folder;
    });
  }
}

// the pigeon in the header looks at the pointer: the pupil moves toward it and the head tilts a little
const logo = document.querySelector('[data-logo]');
if (logo && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const head = logo.querySelector('.logo-head');
  const pupil = logo.querySelector('.logo-pupil');
  let frame = 0;
  addEventListener('pointermove', (e) => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const r = logo.getBoundingClientRect();
      // the eye sits at (34, 26) of the 64 unit drawing
      const ex = r.left + (34 / 64) * r.width;
      const ey = r.top + (26 / 64) * r.height;
      const dx = e.clientX - ex;
      const dy = e.clientY - ey;
      const dist = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, dist / 160);
      pupil.style.setProperty('--px', `${((dx / dist) * 3 * reach).toFixed(2)}px`);
      pupil.style.setProperty('--py', `${((dy / dist) * 3 * reach).toFixed(2)}px`);
      // looking up turns the beak up, looking down turns it down; left of the bird tilts the other way
      const tilt = Math.max(-14, Math.min(14, (dy / dist) * 14 * reach * Math.sign(dx || 1)));
      head.style.setProperty('--tilt', `${tilt.toFixed(1)}deg`);
    });
  });
  document.addEventListener('pointerleave', () => {
    pupil.style.setProperty('--px', '0px');
    pupil.style.setProperty('--py', '0px');
    head.style.setProperty('--tilt', '0deg');
  });
}

// a click sends the mascot running back behind the screenshot, where it only peeks out; another click brings it back
const mascot = document.querySelector('.b-mascot');
if (mascot) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let away = false;
  let busy = false;
  mascot.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    const from = getComputedStyle(mascot).insetInlineStart;
    for (const a of mascot.getAnimations()) a.cancel();
    const to = away ? 'calc(50% - 3rem)' : '-3.75rem';
    // it runs away fast, facing left, and walks back slowly, facing right
    const time = still ? 0 : away ? 1400 : 650;
    const face = away ? 1 : -1;
    const move = mascot.animate([{ insetInlineStart: from }, { insetInlineStart: to }], {
      duration: time,
      easing: away ? 'cubic-bezier(0.3, 0.6, 0.4, 1)' : 'cubic-bezier(0.5, 0, 0.75, 1)',
      fill: 'forwards',
    });
    const step = away ? 275 : 130;
    const steps = still
      ? null
      : mascot.animate(
          [{ transform: `scaleX(${face}) translateY(0) rotate(-4deg)` }, { transform: `scaleX(${face}) translateY(-6px) rotate(4deg)` }],
          { duration: step, iterations: Math.max(1, Math.round(time / step)), direction: 'alternate' },
        );
    await move.finished;
    steps?.cancel();
    away = !away;
    busy = false;
  });
}
