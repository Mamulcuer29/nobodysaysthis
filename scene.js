import { mountHero, mountShelf } from './books3d.js?v=34';
import { BOOKS } from './books-data.js?v=34';

const pad = n => String(n).padStart(2, '0');
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

// Per-book look: cloth colour of the 3D binding and the backdrop behind the book
const LOOK = {
  11: { cloth: '#161616', backdrop: 'assets/img/backdrops/v11.jpg' },
};

BOOKS.forEach(b => {
  Object.assign(b, LOOK[b.vol]);
  b.cover = `assets/img/books/v${pad(b.vol)}-hd.jpg?v=2`;
  // four real pages from the ebook, starting at Chapter 01: three to read, the fourth blurred under the offer
  b.sample = [1, 2, 3, 4].map(n => `assets/img/pages/v${pad(b.vol)}/p${n}.jpg`);
  // Vol 10: the third free page is the repair letter, the page its video asks about
  if (b.vol === 10) b.sample[2] = 'assets/img/pages/v10/letter.jpg';
});
const byVol = v => BOOKS.find(b => b.vol === v);
const DEFAULT = 11;
let current = byVol(Number((location.hash.match(/^#vol-(\d+)$/) || [])[1]) || DEFAULT) || byVol(DEFAULT);

// ---- Plain list of the library (search engines, screen readers, no-WebGL browsers) ----
$('.shelf').innerHTML = BOOKS.map(b => `
  <li><a href="#vol-${b.vol}" data-vol="${b.vol}">
    <img src="assets/img/books/v${pad(b.vol)}.jpg?v=2" alt="Cover of ${esc(b.title)}" loading="lazy" width="346" height="520">
    <span class="t">${esc(b.title)}</span>
    <span class="m"><span>${esc(b.saga)} · ${b.vol}</span><span>$9.90</span></span>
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
  $('.top-vol').textContent = `${b.saga} · Vol. ${b.vol}`;
  $('.pnav-title').textContent = b.title;
  $('.d-name').textContent = b.title;
  $('.d-meta').textContent = `${b.saga} · Vol. ${b.vol}`;
  $('.d-cover-img').src = b.cover;
  $('.d-cover-img').alt = `Cover of ${b.title}`;
  $('.d-pages-num').textContent = (b.pages.match(/\d+/) || ['—'])[0];
  $('.hero3d').setAttribute('aria-label', `${b.title}, by Mulcuer. Open it to read the first pages.`);
  // a painted backdrop when the book has one, otherwise its own cover, blurred
  $('.stage-bg').src = b.backdrop || b.cover;
  $('.stage-frame').classList.toggle('painting', !!b.backdrop);
  $$('.js-buy').forEach(a => { a.href = b.url; });
  $$('[data-only]').forEach(el => { el.hidden = Number(el.dataset.only) !== b.vol; });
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
      btn('.r-count').textContent = step === 0 ? '' : narrow ? `${Math.min(step, 3)} / 3` : (step === last ? '3 / 3' : '1–2 / 3');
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
  const top = $(where).getBoundingClientRect().top + window.scrollY - (where === '#reader' ? 80 : 60);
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
      $('.cat-meta').textContent = `${b.saga} · Vol. ${b.vol}`;
      $('.cat-buy').href = b.url;
      $('.cat-buy').setAttribute('aria-label', `Get ${b.title} for $9.90`);
      $$('.cat-sagas button').forEach(el => el.classList.toggle('on', el.dataset.saga === b.saga));
    },
  }).then(shelf => {
    catalog.classList.add('ready');
    $('.cat-prev').addEventListener('click', shelf.prev);
    $('.cat-next').addEventListener('click', shelf.next);
    $('.cat-read').addEventListener('click', () => showBook(ordered[picked], { scroll: true, open: true }));
    const toDescription = () => showBook(ordered[picked], { scroll: true, to: '#book' });
    $('.cat-title').addEventListener('click', toDescription);
    $('.cat-title').addEventListener('keydown', e => { if (e.key === 'Enter') toDescription(); });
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
$$('.d-cover, .d-text, .notice, .section-head, .faq details, .shelf li').forEach(el => el.classList.add('reveal'));
const revealer = new IntersectionObserver(entries => entries.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); revealer.unobserve(e.target); }
}), { rootMargin: '0px 0px -8% 0px' });
$$('.reveal').forEach(el => revealer.observe(el));

// ---- The book's frame grows to full size as it scrolls into view ----
const frame = $('.stage-frame');
let raf = 0;
function grow() {
  raf = 0;
  const r = frame.getBoundingClientRect();
  const p = clamp((window.innerHeight - r.top) / (window.innerHeight * .9));
  frame.style.setProperty('--grow', reduced ? 1 : (.94 + .06 * p).toFixed(4));
}
window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(grow); }, { passive: true });
grow();

// ---- Credit line draws itself when it comes into view ----
const credit = $('.credit');
new IntersectionObserver((entries, obs) => entries.forEach(e => {
  if (e.isIntersecting) { credit.classList.add('in'); obs.disconnect(); }
}), { threshold: .5 }).observe(credit);
