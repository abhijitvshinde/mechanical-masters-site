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
  const closeLb = () => { lb.hidden = true; document.querySelectorAll('.slide')[idx].focus(); };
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
