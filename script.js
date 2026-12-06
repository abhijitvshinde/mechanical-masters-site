// Mobile menu (every page)
const toggle = document.querySelector('.nav-toggle');
const links = document.getElementById('nav-links');
if (toggle && links) {
  toggle.addEventListener('click', () => {
    const open = links.classList.toggle('open');
    toggle.setAttribute('aria-expanded', open);
  });
  links.addEventListener('click', e => {
    if (e.target.tagName === 'A') { links.classList.remove('open'); toggle.setAttribute('aria-expanded', false); }
  });
}

// Slide carousel (home page): active slide large, previous/next small at the sides
const car = document.querySelector('[data-carousel]');
let carGo = null;
if (car) {
  const items = [...car.querySelectorAll('.slide')];
  const dots = car.querySelector('.car-dots');
  const n = items.length;
  let cur = 0, timer = null;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  items.forEach((_, i) => {
    const d = document.createElement('button');
    d.setAttribute('role', 'tab');
    d.setAttribute('aria-label', 'Slide ' + (i + 1));
    d.addEventListener('click', () => { go(i); restart(); });
    dots.append(d);
  });
  function go(i) {
    cur = (i + n) % n;
    items.forEach((el, k) => {
      const off = (k - cur + n) % n;
      el.classList.toggle('is-active', off === 0);
      el.classList.toggle('is-next', off === 1);
      el.classList.toggle('is-prev', off === n - 1);
      el.tabIndex = off === 0 ? 0 : -1;
      el.setAttribute('aria-hidden', off === 0 ? 'false' : 'true');
    });
    [...dots.children].forEach((d, k) => d.setAttribute('aria-selected', k === cur));
  }
  carGo = go;
  const stop = () => { clearInterval(timer); timer = null; };
  const restart = () => { stop(); if (!still) timer = setInterval(() => go(cur + 1), 5000); };
  car.querySelector('.car-prev').addEventListener('click', () => { go(cur - 1); restart(); });
  car.querySelector('.car-next').addEventListener('click', () => { go(cur + 1); restart(); });
  items.forEach((el, k) => el.addEventListener('click', e => {
    if (k !== cur) { e.stopImmediatePropagation(); go(k); restart(); }
  }));
  car.addEventListener('mouseenter', stop);
  car.addEventListener('mouseleave', restart);
  car.addEventListener('focusin', stop);
  car.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { go(cur - 1); restart(); }
    if (e.key === 'ArrowRight') { go(cur + 1); restart(); }
  });
  let x0 = null;
  car.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; stop(); }, { passive: true });
  car.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1));
    restart();
  });
  go(0);
  restart();
}

// Slide lightbox (home page)
const lb = document.querySelector('.lightbox');
if (lb) {
  const slides = [...document.querySelectorAll('.slide img')];
  const lbImg = lb.querySelector('img');
  let idx = 0;
  const show = i => {
    idx = (i + slides.length) % slides.length;
    lbImg.src = slides[idx].src;
    lbImg.alt = slides[idx].alt;
  };
  const openLb = i => { show(i); lb.hidden = false; lb.querySelector('.lb-close').focus(); };
  const closeLb = () => { lb.hidden = true; if (carGo) carGo(idx); document.querySelectorAll('.slide')[idx].focus(); };
  document.querySelectorAll('.slide').forEach(b => b.addEventListener('click', () => openLb(+b.dataset.i)));
  lb.querySelector('.lb-close').addEventListener('click', closeLb);
  lb.querySelector('.lb-prev').addEventListener('click', () => show(idx - 1));
  lb.querySelector('.lb-next').addEventListener('click', () => show(idx + 1));
  lb.addEventListener('click', e => { if (e.target === lb) closeLb(); });
  document.addEventListener('keydown', e => {
    if (lb.hidden) return;
    if (e.key === 'Escape') closeLb();
    if (e.key === 'ArrowLeft') show(idx - 1);
    if (e.key === 'ArrowRight') show(idx + 1);
  });
}

// Countdown (any element with data-countdown="YYYY-MM-DDTHH:MM")
document.querySelectorAll('[data-countdown]').forEach(el => {
  const target = new Date(el.dataset.countdown);
  const parts = { d: el.querySelector('[data-d]'), h: el.querySelector('[data-h]'), m: el.querySelector('[data-m]') };
  const tick = () => {
    let ms = Math.max(0, target - new Date());
    const d = Math.floor(ms / 864e5); ms -= d * 864e5;
    const h = Math.floor(ms / 36e5); ms -= h * 36e5;
    const m = Math.floor(ms / 6e4);
    parts.d.textContent = d; parts.h.textContent = h; parts.m.textContent = m;
  };
  tick();
  setInterval(tick, 30000);
});

// Tabbed embedded pages
document.querySelectorAll('[data-embed]').forEach(box => {
  const frame = box.querySelector('iframe');
  const open = box.querySelector('.open-full');
  box.querySelectorAll('.tab').forEach(tab => tab.addEventListener('click', () => {
    box.querySelectorAll('.tab').forEach(t => { t.classList.toggle('active', t === tab); t.setAttribute('aria-selected', t === tab); });
    frame.src = tab.dataset.src;
    frame.title = tab.textContent;
    open.href = tab.dataset.src;
  }));
});

// Installable app (every page): service worker, "Install app" buttons, app-mode tweaks
(function () {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone) {
    document.documentElement.classList.add('is-app');
    document.querySelectorAll('a.brand').forEach(a => { a.href = '/app.html'; });
  }
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
  }
  let deferred = null;
  const buttons = () => document.querySelectorAll('[data-install]');
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferred = e;
    buttons().forEach(b => { b.hidden = false; });
  });
  buttons().forEach(b => b.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    buttons().forEach(x => { x.hidden = true; });
  }));
  window.addEventListener('appinstalled', () => { buttons().forEach(x => { x.hidden = true; }); });
  // Install page: put the steps for this device first.
  const ua = navigator.userAgent;
  const os = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios'
    : /Android/.test(ua) ? 'android' : /Mac/.test(ua) ? 'mac' : 'windows';
  const card = document.querySelector('.step-card[data-os="' + os + '"]');
  if (card) { card.classList.add('mine'); card.parentNode.prepend(card); }
})();

// Back button in the installed app (no browser toolbar there)
(function () {
  var s = document.createElement('script');
  s.src = '/app-nav.js?v=1';
  document.head.appendChild(s);
})();
