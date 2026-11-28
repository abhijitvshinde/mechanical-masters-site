// Mobile menu
const toggle = document.querySelector('.nav-toggle');
const links = document.getElementById('nav-links');
toggle.addEventListener('click', () => {
  const open = links.classList.toggle('open');
  toggle.setAttribute('aria-expanded', open);
});
links.addEventListener('click', e => {
  if (e.target.tagName === 'A') { links.classList.remove('open'); toggle.setAttribute('aria-expanded', false); }
});

// Slide lightbox
const slides = [...document.querySelectorAll('.slide img')];
const lb = document.querySelector('.lightbox');
const lbImg = lb.querySelector('img');
let idx = 0;
function show(i) {
  idx = (i + slides.length) % slides.length;
  lbImg.src = slides[idx].src;
  lbImg.alt = slides[idx].alt;
}
function openLb(i) { show(i); lb.hidden = false; lb.querySelector('.lb-close').focus(); }
function closeLb() { lb.hidden = true; document.querySelectorAll('.slide')[idx].focus(); }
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
