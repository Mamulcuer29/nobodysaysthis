import { mountHero, mountShelf } from './books3d.js?v=16';

// ---- Catalog (Hotmart checkout links) ----
const BOOKS = [
  { vol: 11, title: 'The Resentment Ledger', saga: 'Closed Doors', url: 'https://pay.hotmart.com/V108601540Y?off=v9nhgxst' },
  { vol: 1, title: 'Last Longer', saga: 'Unsaid', url: 'https://pay.hotmart.com/T108592215H?off=6phnudk4' },
  { vol: 2, title: 'Not Just Age', saga: 'Unsaid', url: 'https://pay.hotmart.com/R108592269W?off=vhfh5s2n' },
  { vol: 3, title: 'No Close Friends', saga: 'Unsaid', url: 'https://pay.hotmart.com/Y108592293V?off=gl9zbhck' },
  { vol: 4, title: 'Losing Streak', saga: 'Unsaid', url: 'https://pay.hotmart.com/D108592303K?off=6edj2jt0' },
  { vol: 5, title: 'The Dead Bedroom', saga: 'Closed Doors', url: 'https://pay.hotmart.com/J108592322K?off=ovnssnqk' },
  { vol: 6, title: 'The Money Secret', saga: 'Closed Doors', url: 'https://pay.hotmart.com/Y108592340X?off=23qp2q1q' },
  { vol: 7, title: 'Is This Perimenopause?', saga: 'Nobody Told Me', url: 'https://pay.hotmart.com/Q108592355G?off=6gkwlwod' },
  { vol: 8, title: 'Why Am I Always Bloated?', saga: 'Nobody Told Me', url: 'https://pay.hotmart.com/N108592367B?off=9askyqg2' },
  { vol: 9, title: 'Why Am I So Tired?', saga: 'Nobody Told Me', url: 'https://pay.hotmart.com/K108592373S?off=rnvc5usr' },
  { vol: 10, title: 'When Your Adult Child Cuts Contact', saga: 'Fault Lines', url: 'https://pay.hotmart.com/R108592383K?off=aowyhizi' },
];
const MAIN = BOOKS[0];
const pad = n => String(n).padStart(2, '0');
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

document.querySelectorAll('[data-store="hotmart"]').forEach(link => {
  link.href = MAIN.url;
  link.target = '_blank';
  link.rel = 'noopener';
});

// Title ticker (doubled so the loop is seamless)
const ticker = document.querySelector('.ticker-track');
const tickerItems = BOOKS.map(b => `<span${b === MAIN ? ' class="current"' : ''}>${esc(b.title)}</span>`).join('');
ticker.innerHTML = tickerItems + tickerItems;

BOOKS.forEach(b => { b.cover = `assets/img/books/v${pad(b.vol)}-hd.jpg`; });

// Plain list of the library (fallback, SEO, screen readers)
document.querySelector('.shelf').innerHTML = BOOKS.slice(1).sort((a, b) => a.vol - b.vol).map(b => `
  <li><a href="${b.url}" target="_blank" rel="noopener">
    <img src="assets/img/books/v${pad(b.vol)}.jpg" alt="Cover of ${esc(b.title)}" loading="lazy" width="346" height="520">
    <span class="t">${esc(b.title)}</span>
    <span class="m mono"><span>${esc(b.saga)} · ${b.vol}</span><span>$9.90 ↗</span></span>
  </a></li>`).join('');

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// ---- Reveal on scroll ----
document.querySelectorAll('.intro-grid, .prose > *, .toc-list li, .faq details, .shelf li').forEach(el => el.classList.add('reveal'));
const revealer = new IntersectionObserver(entries => entries.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); revealer.unobserve(e.target); }
}), { rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.reveal').forEach(el => revealer.observe(el));

// ---- Pull quotes fill word by word ----
const pulls = [...document.querySelectorAll('.pull p')].map(p => {
  const text = p.textContent.trim();
  p.setAttribute('aria-label', text);
  p.innerHTML = text.split(/\s+/).map(w => `<span class="w" aria-hidden="true">${esc(w)}</span>`).join(' ');
  return [...p.querySelectorAll('.w')];
});

// ---- Count-up ----
const counter = new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  counter.unobserve(e.target);
  if (reduced) return;
  const el = e.target, target = Number(el.dataset.count), t0 = performance.now();
  const tick = now => { const t = clamp((now - t0) / 1200); el.textContent = Math.round(target * (1 - (1 - t) ** 3)); if (t < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}), { threshold: .6 });
document.querySelectorAll('[data-count]').forEach(el => counter.observe(el));

// ---- Real 3D: the hero book and the bookshelf ----
const frame = document.querySelector('.stage-frame');
const bg = document.querySelector('.stage-bg');
let raf = 0;

function webgl() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

if (webgl()) {
  // Real pages from the ebook PDF: pages 7-9 to read, page 10 blurred under the offer
  const PAGES = [
    { src: 'assets/img/pages/p07.jpg' },
    { src: 'assets/img/pages/p08.jpg' },
    { src: 'assets/img/pages/p09.jpg' },
    { src: 'assets/img/pages/p10.jpg', blur: true, cta: {
      title: 'Keep reading.',
      text: 'Six chapters on where the tally comes from, why you stopped asking, and what actually helps.',
      items: ['The 2-week log', 'The 3-sentence script', '24 cited sources'],
      button: 'Get the book · $9.90',
    } },
  ];

  const ui = document.querySelector('.reader-ui');
  const btn = cls => ui.querySelector(cls);
  mountHero(document.querySelector('.hero3d'), MAIN, {
    reduced,
    pages: PAGES,
    buyUrl: MAIN.url,
    onStep(step, last, narrow) {
      ui.hidden = false;
      ui.dataset.step = step === 0 ? 'closed' : step === last ? 'end' : 'reading';
      const shown = narrow ? `Page ${step} of 3` : 'Pages 1–2 of 3';
      btn('.r-count').textContent = step === 0 ? '' : step === last ? (narrow ? 'The rest is in the book' : 'Page 3 of 3') : shown;
      btn('.r-next').textContent = narrow && step !== 2 ? '[ Next page → ]' : '[ Turn the page → ]';
    },
  }).then(book => {
    btn('.r-open').addEventListener('click', book.open);
    document.querySelectorAll('.js-open-book').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      book.open();
    }));
    btn('.r-next').addEventListener('click', book.next);
    btn('.r-prev').addEventListener('click', book.prev);
    btn('.r-close').addEventListener('click', book.close);
  }).catch(console.error);

  // Shelf grouped by saga, then by volume, opening on The Resentment Ledger
  const SAGAS = ['Unsaid', 'Closed Doors', 'Nobody Told Me', 'Fault Lines'];
  const ordered = [...BOOKS].sort((a, b) => SAGAS.indexOf(a.saga) - SAGAS.indexOf(b.saga) || a.vol - b.vol);
  const title = document.querySelector('.cat-title');
  const count = document.querySelector('.cat-count');
  const meta = document.querySelector('.cat-meta');
  const buy = document.querySelector('.cat-buy');
  const catalog = document.querySelector('.catalog');
  mountShelf(document.querySelector('.cat-stage'), ordered, {
    start: ordered.indexOf(MAIN),
    reduced,
    onSelect(i) {
      const b = ordered[i];
      title.textContent = b.title;
      count.textContent = `${pad(i + 1)} / ${pad(ordered.length)}`;
      meta.textContent = `${b.saga} · Vol. ${pad(b.vol)} · PDF`;
      buy.href = b.url;
      document.querySelectorAll('.cat-sagas button').forEach(el => el.classList.toggle('on', el.dataset.saga === b.saga));
      buy.setAttribute('aria-label', `Get ${b.title} for $9.90`);
    },
  }).then(shelf => {
    catalog.classList.add('ready');
    document.querySelector('.cat-prev').addEventListener('click', shelf.prev);
    document.querySelector('.cat-next').addEventListener('click', shelf.next);
    document.querySelectorAll('.cat-sagas button').forEach(el => el.addEventListener('click', () => {
      shelf.select(ordered.findIndex(b => b.saga === el.dataset.saga));
    }));
    catalog.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') shelf.next();
      if (e.key === 'ArrowLeft') shelf.prev();
    });
  }).catch(console.error);
}

function draw() {
  raf = 0;
  const vh = window.innerHeight;
  const r = frame.getBoundingClientRect();
  const p = clamp(-r.top / r.height, -1, 1);
  if (!reduced) bg.style.setProperty('--bg-shift', (p * 60).toFixed(1));
  pulls.forEach(words => {
    const q = words[0].parentElement.getBoundingClientRect();
    const f = reduced ? 1 : clamp((vh - q.top) / (vh * .6));
    words.forEach((w, i) => w.style.setProperty('--f', clamp(f * (words.length + 2) - i).toFixed(3)));
  });
}
const schedule = () => { if (!raf) raf = requestAnimationFrame(draw); };
window.addEventListener('scroll', schedule, { passive: true });
window.addEventListener('resize', schedule);
draw();

// ---- Dock: audio sample appears when the file exists ----
const audio = new Audio();
audio.preload = 'metadata';
const playBtn = document.querySelector('.dock-play');
const icon = document.querySelector('.dock-icon');
const time = document.querySelector('.dock-time');
const fmt = s => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
audio.addEventListener('loadedmetadata', () => {
  playBtn.hidden = false;
  time.hidden = false;
  time.textContent = fmt(audio.duration);
  document.querySelector('.dock-title').textContent = 'Listen · Chapter 01';
});
audio.addEventListener('timeupdate', () => { time.textContent = `${fmt(audio.currentTime)} / ${fmt(audio.duration)}`; });
audio.addEventListener('play', () => { icon.textContent = '❚❚'; playBtn.setAttribute('aria-label', 'Pause the audio sample'); });
audio.addEventListener('pause', () => { icon.textContent = '▸'; playBtn.setAttribute('aria-label', 'Play the audio sample'); });
playBtn.addEventListener('click', () => (audio.paused ? audio.play() : audio.pause()));
audio.src = 'assets/audio/chapter-1-sample.mp3';
