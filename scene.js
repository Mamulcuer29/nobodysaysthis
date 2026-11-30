import { mountHero, mountShelf } from './books3d.js?v=21';
import { BOOKS } from './books-data.js?v=21';

const pad = n => String(n).padStart(2, '0');
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

// Per-book look: cloth colour of the 3D binding and the backdrop behind the book
const LOOK = {
  11: { cloth: '#161616', stage: 'radial-gradient(ellipse at 50% 35%, #fbfbfa 0%, #e7e6e3 45%, #cfcdc9 100%)' },
};

BOOKS.forEach(b => {
  Object.assign(b, LOOK[b.vol]);
  b.cover = `assets/img/books/v${pad(b.vol)}-hd.jpg?v=2`;
  // four real pages from the ebook, starting at Chapter 01: three to read, the fourth blurred under the offer
  b.sample = [1, 2, 3, 4].map(n => `assets/img/pages/v${pad(b.vol)}/p${n}.jpg`);
});
const byVol = v => BOOKS.find(b => b.vol === v);
const DEFAULT = 11;
let current = byVol(Number((location.hash.match(/^#vol-(\d+)$/) || [])[1]) || DEFAULT) || byVol(DEFAULT);

// ---- Title ticker: every book, the current one in ink; click a title to open that book ----
const ticker = $('.ticker-track');
const tickerItems = BOOKS.map(b => `<span data-vol="${b.vol}">${esc(b.title)}</span>`).join('');
ticker.innerHTML = tickerItems + tickerItems;
ticker.addEventListener('click', e => {
  const vol = Number(e.target.closest('[data-vol]')?.dataset.vol);
  if (vol) showBook(byVol(vol), { scroll: true });
});

// ---- Plain list of the library (search engines, screen readers, no-WebGL browsers) ----
$('.shelf').innerHTML = BOOKS.map(b => `
  <li><a href="#vol-${b.vol}" data-vol="${b.vol}">
    <img src="assets/img/books/v${pad(b.vol)}.jpg?v=2" alt="Cover of ${esc(b.title)}" loading="lazy" width="346" height="520">
    <span class="t">${esc(b.title)}</span>
    <span class="m mono"><span>${esc(b.saga)} · ${b.vol}</span><span>$9.90</span></span>
  </a></li>`).join('');
$('.shelf').addEventListener('click', e => {
  const a = e.target.closest('[data-vol]');
  if (!a) return;
  e.preventDefault();
  showBook(byVol(Number(a.dataset.vol)), { scroll: true, to: '#book' });
});

// ---- Book detail: text, links and page title follow the chosen book ----
function fillDetail(b) {
  $('.d-title').textContent = b.title;
  $('.d-sub').textContent = b.subtitle;
  $('.d-intro').textContent = b.intro;
  $('.d-pages').textContent = b.pages;
  $('.d-inside').innerHTML = b.inside.map(i => `<li>${esc(i)}</li>`).join('');
  $('.d-note').textContent = b.note;
  $('.top-vol').textContent = `[ ${b.saga} · Vol. ${pad(b.vol)} ]`;
  $('.dock-title').textContent = b.title;
  $('.hero3d').setAttribute('aria-label', `${b.title}, by Mulcuer. Open it to read the first pages.`);
  $('.stage-bg').src = b.cover;
  const frame = $('.stage-frame');
  frame.classList.toggle('plain', !!b.stage);
  if (b.stage) frame.style.setProperty('--stage', b.stage); else frame.style.removeProperty('--stage');
  $$('.js-buy').forEach(a => { a.href = b.url; });
  $$('[data-only]').forEach(el => { el.hidden = Number(el.dataset.only) !== b.vol; });
  $$('.ticker-track span').forEach(s => s.classList.toggle('current', Number(s.dataset.vol) === b.vol));
  document.title = b.vol === DEFAULT
    ? 'Why Do I Resent My Husband or Wife? The Resentment Ledger | Nobody Says This'
    : `${b.title} ${b.subtitle} | Nobody Says This`;
}

// ---- The 3D book you can open ----
const ui = $('.reader-ui');
const btn = cls => ui.querySelector(cls);
let hero = null;
let heroToken = 0;

function pagesFor(b) {
  return [
    { src: b.sample[0] },
    { src: b.sample[1] },
    { src: b.sample[2] },
    { src: b.sample[3], blur: true, cta: {
      title: 'Keep reading.',
      text: `${b.subtitle}.`,
      items: [`${b.pages[0].toUpperCase()}${b.pages.slice(1)} · instant PDF`, 'Every key fact sourced', '7-day money-back guarantee'],
      button: 'Get the book · $9.90',
    } },
  ];
}

async function mountBook(b) {
  const token = ++heroToken;
  hero?.destroy();
  hero = null;
  ui.hidden = true;
  const book = await mountHero($('.hero3d'), b, {
    reduced,
    pages: pagesFor(b),
    buyUrl: b.url,
    onStep(step, last, narrow) {
      ui.hidden = false;
      ui.dataset.step = step === 0 ? 'closed' : step === last ? 'end' : 'reading';
      const shown = narrow ? `Page ${step} of 3` : 'Pages 1–2 of 3';
      btn('.r-count').textContent = step === 0 ? '' : step === last ? (narrow ? 'The rest is in the book' : 'Page 3 of 3') : shown;
      btn('.r-next').textContent = narrow && step !== 2 ? '[ Next page → ]' : '[ Turn the page → ]';
    },
  });
  if (token !== heroToken) { book.destroy(); return null; }  // another book was chosen meanwhile
  hero = book;
  return book;
}

btn('.r-open').addEventListener('click', () => hero?.open());
btn('.r-next').addEventListener('click', () => hero?.next());
btn('.r-prev').addEventListener('click', () => hero?.prev());
btn('.r-close').addEventListener('click', () => hero?.close());

function scrollToBook(where = '#reader') {
  const top = $(where).getBoundingClientRect().top + window.scrollY - (where === '#reader' ? 100 : 70);
  window.scrollTo({ top: Math.max(0, top), behavior: reduced ? 'auto' : 'smooth' });
}
$$('.js-open-book').forEach(a => a.addEventListener('click', e => {
  e.preventDefault();
  scrollToBook();
  hero?.open();
}));

const hasWebGL = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();

async function showBook(b, { scroll = false, open = false, to = '#reader' } = {}) {
  if (!b) return;
  const changed = b !== current;
  current = b;
  if (changed) history.replaceState(null, '', b.vol === DEFAULT ? location.pathname : `#vol-${b.vol}`);
  if (scroll) scrollToBook(to);
  const detail = $('#book');
  if (changed && !reduced) { detail.classList.add('swap'); await new Promise(r => setTimeout(r, 300)); }
  fillDetail(b);
  detail.classList.remove('swap');
  $('.hero3d .fallback').src = b.cover;
  if (hasWebGL) {
    const book = await mountBook(b).catch(err => { console.error(err); return null; });
    if (open) book?.open();
  }
}

fillDetail(current);
if (hasWebGL) mountBook(current).catch(console.error);

// ---- Bookshelf: grouped by saga; any book can be read from here ----
if (hasWebGL) {
  const SAGAS = ['Unsaid', 'Closed Doors', 'Nobody Told Me', 'Fault Lines'];
  const ordered = [...BOOKS].sort((a, b) => SAGAS.indexOf(a.saga) - SAGAS.indexOf(b.saga) || a.vol - b.vol);
  const catalog = $('.catalog');
  let picked = ordered.indexOf(current);
  mountShelf($('.cat-stage'), ordered, {
    start: picked,
    reduced,
    onOpen(i) { showBook(ordered[i], { scroll: true, to: '#book' }); },
    onSelect(i) {
      picked = i;
      const b = ordered[i];
      $('.cat-title').textContent = b.title;
      $('.cat-count').textContent = `${pad(i + 1)} / ${pad(ordered.length)}`;
      $('.cat-meta').textContent = `${b.saga} · Vol. ${pad(b.vol)} · ${b.pages}`;
      $('.cat-buy').href = b.url;
      $('.cat-buy').setAttribute('aria-label', `Get ${b.title} for $9.90`);
      $$('.cat-sagas button').forEach(el => el.classList.toggle('on', el.dataset.saga === b.saga));
    },
  }).then(shelf => {
    catalog.classList.add('ready');
    $('.cat-prev').addEventListener('click', shelf.prev);
    $('.cat-next').addEventListener('click', shelf.next);
    $('.cat-read').addEventListener('click', () => showBook(ordered[picked], { scroll: true, open: true }));
    $('.cat-title').addEventListener('click', () => showBook(ordered[picked], { scroll: true, to: '#book' }));
    $$('.cat-sagas button').forEach(el => el.addEventListener('click', () => {
      shelf.select(ordered.findIndex(b => b.saga === el.dataset.saga));
    }));
    catalog.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') shelf.next();
      if (e.key === 'ArrowLeft') shelf.prev();
    });
  }).catch(console.error);
}

window.addEventListener('hashchange', () => {
  const v = Number((location.hash.match(/^#vol-(\d+)$/) || [])[1]);
  if (v) showBook(byVol(v), { scroll: true, to: '#book' });
});

// ---- Reveal on scroll ----
$$('.d-block, .faq details, .shelf li').forEach(el => el.classList.add('reveal'));
const revealer = new IntersectionObserver(entries => entries.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); revealer.unobserve(e.target); }
}), { rootMargin: '0px 0px -8% 0px' });
$$('.reveal').forEach(el => revealer.observe(el));

// ---- Dock: audio sample appears when the file exists ----
const audio = new Audio();
audio.preload = 'metadata';
const playBtn = $('.dock-play');
const icon = $('.dock-icon');
const time = $('.dock-time');
const fmt = s => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
audio.addEventListener('loadedmetadata', () => {
  playBtn.hidden = false;
  time.hidden = false;
  time.textContent = fmt(audio.duration);
});
audio.addEventListener('timeupdate', () => { time.textContent = `${fmt(audio.currentTime)} / ${fmt(audio.duration)}`; });
audio.addEventListener('play', () => { icon.textContent = '❚❚'; playBtn.setAttribute('aria-label', 'Pause the audio sample'); });
audio.addEventListener('pause', () => { icon.textContent = '▸'; playBtn.setAttribute('aria-label', 'Play the audio sample'); });
playBtn.addEventListener('click', () => (audio.paused ? audio.play() : audio.pause()));
audio.src = 'assets/audio/chapter-1-sample.mp3';
