// Real 3D books with Three.js: an openable hero book and a pull-out bookshelf.
import * as THREE from 'three';

const W = 1, H = 1.5, D = 0.16;          // reference book: cover width, height, thickness
const pad = n => String(n).padStart(2, '0');
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);

// One cloth colour per saga, so the shelf reads as four collections
const SAGA_COLOURS = {
  'Unsaid': '#1f2b3d',
  'Closed Doors': '#5a2320',
  'Nobody Told Me': '#55604f',
  'Fault Lines': '#23474a',
};
const PAPER = '#fbf7ef';

function fontsReady() {
  return Promise.all([
    document.fonts.load('80px "Instrument Serif"'),
    document.fonts.load('italic 80px "Instrument Serif"'),
    document.fonts.load('500 24px "IBM Plex Mono"'),
    document.fonts.load('600 40px "IBM Plex Mono"'),
    document.fonts.load('600 80px "Inter"'),
    document.fonts.load('44px "Lora"'),
    document.fonts.load('600 44px "Lora"'),
  ]).catch(() => {});
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function canvasTexture(canvas, renderer) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

// Fine woven grain so covers and spines read as cloth, not flat colour
function cloth(ctx, w, h) {
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * .035})`;
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 3) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * .05})`;
    ctx.fillRect(x, 0, 1, h);
  }
}

function spineCanvas(book, colour, h, d) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = Math.round(256 * h / d);
  const ctx = c.getContext('2d');
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, c.width, c.height);
  cloth(ctx, c.width, c.height);
  const g = ctx.createLinearGradient(0, 0, c.width, 0);
  g.addColorStop(0, 'rgba(0,0,0,.4)'); g.addColorStop(.22, 'rgba(255,255,255,.07)');
  g.addColorStop(.75, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.4)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8907f';
  ctx.font = '600 48px "IBM Plex Mono", monospace';
  ctx.fillText('NST', c.width / 2, 110);
  ctx.fillStyle = '#fbf5ec';
  ctx.font = '600 52px "IBM Plex Mono", monospace';
  ctx.fillText(pad(book.vol), c.width / 2, c.height - 90);

  // Title reads bottom to top
  ctx.save();
  ctx.translate(c.width / 2 + 2, c.height - 220);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#fbf5ec';
  const face = s => `600 ${s}px "Inter", system-ui, sans-serif`;
  const text = book.title.toUpperCase();
  let size = 120;
  ctx.font = face(size);
  const room = c.height - 440;
  const width = s => { ctx.font = face(s); return ctx.measureText(text).width + text.length * s * .07; };
  while (width(size) > room && size > 48) size -= 4;
  ctx.font = face(size);
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(size * .07)}px`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0);
  ctx.restore();
  return c;
}

function backCanvas(book, colour) {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 960;
  const ctx = c.getContext('2d');
  ctx.fillStyle = colour; ctx.fillRect(0, 0, c.width, c.height);
  cloth(ctx, c.width, c.height);
  ctx.fillStyle = 'rgba(241,232,220,.85)';
  ctx.font = '500 22px "IBM Plex Mono", monospace';
  ctx.fillText('NOBODY SAYS THIS', 60, 90);
  ctx.font = '600 50px "Lora", Georgia, serif';
  ctx.fillText(book.saga, 60, c.height - 110);
  ctx.font = '500 20px "IBM Plex Mono", monospace';
  ctx.fillText(`VOL. ${pad(book.vol)} · AN HONEST GUIDE`, 60, c.height - 64);
  return c;
}

function pagesCanvas(vertical) {
  const c = document.createElement('canvas');
  c.width = vertical ? 64 : 512; c.height = vertical ? 512 : 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f3ede2'; ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < (vertical ? c.width : c.height); i += 2) {
    ctx.fillStyle = `rgba(120,100,80,${.08 + Math.random() * .1})`;
    vertical ? ctx.fillRect(i, 0, 1, c.height) : ctx.fillRect(0, i, c.width, 1);
  }
  return c;
}

// ---------- Printed pages for the readable hero book ----------
function wrap(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  if (!text) return lines;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

// side: 'left' or 'right' (for the gutter shadow and folio position)
export function pageCanvas(page, side) {
  const c = document.createElement('canvas');
  c.width = page.img ? page.img.naturalWidth : 1200;
  c.height = page.img ? page.img.naturalHeight : 1800;
  const ctx = c.getContext('2d');

  // A real page from the ebook PDF
  if (page.img) {
    if (page.blur) ctx.filter = `blur(${Math.round(c.width * .007)}px)`;
    ctx.drawImage(page.img, 0, 0);
    ctx.filter = 'none';
    const gx = side === 'left' ? c.width : 0;
    const gutter = ctx.createLinearGradient(gx, 0, side === 'left' ? c.width * .84 : c.width * .16, 0);
    gutter.addColorStop(0, 'rgba(45,28,22,.34)'); gutter.addColorStop(.18, 'rgba(60,40,30,.14)'); gutter.addColorStop(1, 'rgba(70,45,35,0)');
    ctx.fillStyle = gutter; ctx.fillRect(0, 0, c.width, c.height);
    if (page.fade) {
      const f = ctx.createLinearGradient(0, c.height * .3, 0, c.height * .62);
      f.addColorStop(0, 'rgba(248,240,234,0)'); f.addColorStop(1, 'rgba(248,240,234,1)');
      ctx.fillStyle = f; ctx.fillRect(0, 0, c.width, c.height);
    }
    if (page.cta) {
      // the next page sits blurred underneath; the offer is printed on a card over it
      ctx.save();
      const k = c.width / 1200;
      ctx.scale(k, k);
      ctx.fillStyle = 'rgba(248,240,234,.35)';
      ctx.fillRect(0, 0, 1200, 1800);
      ctx.shadowColor = 'rgba(60,30,30,.18)';
      ctx.shadowBlur = 60;
      ctx.shadowOffsetY = 20;
      ctx.fillStyle = 'rgba(252,248,244,.96)';
      ctx.beginPath();
      ctx.roundRect(110, 400, 980, 1200, 36);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      drawCta(ctx, page.cta, { width: 1200, height: 1800 }, 150, 900);
      ctx.restore();
    }
    return c;
  }

  ctx.fillStyle = page.paper || PAPER; ctx.fillRect(0, 0, c.width, c.height);
  // gutter shading toward the spine
  const gx = side === 'left' ? c.width : 0;
  const gutter = ctx.createLinearGradient(gx, 0, side === 'left' ? c.width - 220 : 220, 0);
  gutter.addColorStop(0, 'rgba(90,70,50,.22)'); gutter.addColorStop(1, 'rgba(90,70,50,0)');
  ctx.fillStyle = gutter; ctx.fillRect(0, 0, c.width, c.height);

  const inner = 150, outer = 120;
  const left = side === 'left' ? outer : inner;
  const maxW = c.width - inner - outer;
  let y = 170;

  ctx.fillStyle = '#8a7f74';
  ctx.font = '500 26px "IBM Plex Mono", monospace';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
  ctx.textAlign = side === 'left' ? 'left' : 'right';
  ctx.fillText(page.head || '', side === 'left' ? left : c.width - outer, 110);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.textAlign = 'left';

  if (page.cta) {
    drawCta(ctx, page.cta, c, left, maxW);
    return c;
  }

  for (const b of page.blocks) {
    if (b.type === 'kicker') {
      ctx.fillStyle = '#c8402f';
      ctx.font = '500 30px "IBM Plex Mono", monospace';
      ctx.fillText(b.text, left, y + 40); y += 90;
    } else if (b.type === 'title') {
      ctx.fillStyle = '#161616';
      ctx.font = '120px "Instrument Serif", serif';
      for (const l of wrap(ctx, b.text, maxW)) { y += 112; ctx.fillText(l, left, y); }
      y += 90;
    } else if (b.type === 'h') {
      y += 30;
      ctx.fillStyle = '#161616';
      ctx.font = '600 46px "Lora", Georgia, serif';
      for (const l of wrap(ctx, b.text, maxW)) { y += 62; ctx.fillText(l, left, y); }
      y += 34;
    } else if (b.type === 'quote') {
      y += 24;
      ctx.fillStyle = '#c8402f';
      ctx.fillRect(left, y + 14, 5, 0);
      ctx.font = 'italic 76px "Instrument Serif", serif';
      const lines = wrap(ctx, b.text, maxW - 40);
      ctx.fillRect(left, y + 20, 5, lines.length * 78 + 10);
      ctx.fillStyle = '#161616';
      for (const l of lines) { y += 78; ctx.fillText(l, left + 40, y); }
      y += 60;
    } else {
      ctx.fillStyle = '#2b2622';
      ctx.font = '44px "Lora", Georgia, serif';
      for (const l of wrap(ctx, b.text, maxW)) { y += 70; ctx.fillText(l, left, y); }
      y += 34;
    }
  }

  if (page.fade) {
    // the page dissolves: the rest is in the book
    const f = ctx.createLinearGradient(0, c.height * .38, 0, c.height * .8);
    f.addColorStop(0, 'rgba(251,247,239,0)'); f.addColorStop(1, PAPER);
    ctx.fillStyle = f; ctx.fillRect(0, 0, c.width, c.height);
  }

  if (page.folio) {
    ctx.fillStyle = '#8a7f74';
    ctx.font = '500 26px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(page.folio, c.width / 2, c.height - 90);
  }
  return c;
}

// Set in the ebook's own style: blush paper, Lora, wine accents
function drawCta(ctx, cta, c, left, maxW) {
  const cx = c.width / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#a23b40';
  ctx.font = '500 32px "Inter", sans-serif';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '10px';
  ctx.fillText('CONTINUE IN THE BOOK', cx, 520);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.fillStyle = '#231a1c';
  ctx.font = '600 128px "Lora", Georgia, serif';
  ctx.fillText(cta.title, cx, 690);
  ctx.fillStyle = '#a23b40';
  ctx.fillRect(cx - 50, 750, 100, 5);
  ctx.fillStyle = '#4a3d3f';
  ctx.font = 'italic 50px "Lora", Georgia, serif';
  let y = 870;
  for (const l of wrap(ctx, cta.text, c.width - 300)) { ctx.fillText(l, cx, y); y += 74; }
  y += 50;
  ctx.font = '48px "Lora", Georgia, serif';
  for (const item of cta.items) { ctx.fillText(item, cx, y); y += 74; }
  // printed "button"
  y += 80;
  const bw = 760, bh = 150;
  ctx.fillStyle = '#a23b40';
  ctx.beginPath();
  ctx.roundRect(cx - bw / 2, y, bw, bh, 75);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '600 54px "Inter", sans-serif';
  ctx.fillText(cta.button, cx, y + 94);
  ctx.textAlign = 'left';
}

// ---------- Shelf book (one closed box) ----------
const textureCache = new Map();

async function bookTextures(book, renderer, h, d) {
  const key = `${book.vol}-${h}-${d}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const img = await loadImage(book.cover);
  const colour = book.cloth || SAGA_COLOURS[book.saga] || '#2a2420';
  const cover = new THREE.Texture(img);
  cover.colorSpace = THREE.SRGBColorSpace;
  cover.anisotropy = renderer.capabilities.getMaxAnisotropy();
  cover.needsUpdate = true;
  const t = {
    colour,
    cover,
    spine: canvasTexture(spineCanvas(book, colour, h, d), renderer),
    back: canvasTexture(backCanvas(book, colour), renderer),
    side: canvasTexture(pagesCanvas(true), renderer),
    edge: canvasTexture(pagesCanvas(false), renderer),
  };
  textureCache.set(key, t);
  return t;
}

const mat = (map, rough = .75) => new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: 0 });

export async function makeBook(book, renderer, { h = H, d = D } = {}) {
  await fontsReady();
  const t = await bookTextures(book, renderer, h, d);
  // Box faces: +x, -x, +y, -y, +z, -z  → pages, spine, top, bottom, cover, back
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(W, h, d), [
    mat(t.side, .95), mat(t.spine, .7), mat(t.edge, .95), mat(t.edge, .95), mat(t.cover, .55), mat(t.back, .7),
  ]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function baseRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

function lights(scene, { shadows = false } = {}) {
  scene.add(new THREE.HemisphereLight(0xfff6ee, 0xb8b4c8, 2.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.5);
  key.position.set(-2.5, 3.5, 5);
  if (shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -8; key.shadow.camera.right = 8;
    key.shadow.camera.top = 4; key.shadow.camera.bottom = -4;
    key.shadow.radius = 6;
  }
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffe2d6, .9);
  rim.position.set(4, 1, -2);
  scene.add(rim);
}

// ---------- Hero: a book you can open and read ----------
// pages: [page1, page2, page3, ctaPage]
export async function mountHero(container, book, { reduced, pages, onStep, buyUrl }) {
  await fontsReady();
  const canvas = document.createElement('canvas');
  container.appendChild(canvas);
  const renderer = baseRenderer(canvas);
  const scene = new THREE.Scene();
  lights(scene);
  const camera = new THREE.PerspectiveCamera(26, 1, .1, 50);

  const t = await bookTextures(book, renderer, H, D);
  // pages given as image URLs are real ebook pages; load them first
  await Promise.all(pages.map(async p => { if (p.src) p.img = await loadImage(p.src); }));
  const tex = (p, side) => canvasTexture(pageCanvas(p, side), renderer);
  const plain = colour => new THREE.MeshStandardMaterial({ color: colour, roughness: .8 });
  const cloth = plain(t.colour);
  const paper = plain(0xf6eee8);

  // The book is built with its spine on the y axis (x = 0) and the cover facing +z.
  const root = new THREE.Group();
  scene.add(root);
  const hinge = .15;                                  // height of the hinge above the back cover

  const back = new THREE.Mesh(new THREE.BoxGeometry(W, H, .02), [cloth, cloth, cloth, cloth, cloth, mat(t.back, .7)]);
  back.position.set(W / 2, 0, .01);
  // pages almost as big as the boards: only a hairline of cover shows around them
  const blockW = W - .012, blockH = H - .014;
  const block = new THREE.Mesh(new THREE.BoxGeometry(blockW, blockH, .12), [
    mat(t.side, .95), paper, mat(t.edge, .95), mat(t.edge, .95), mat(tex(pages[3], 'right'), .9), paper,
  ]);
  block.position.set(blockW / 2, 0, .08);
  // The spine stops at the hinge, so nothing pokes up between the pages when the book is open
  const spine = new THREE.Mesh(new THREE.BoxGeometry(.012, H, .12), [cloth, mat(t.spine, .7), cloth, cloth, cloth, cloth]);
  spine.position.set(-.006, 0, .07);

  // Front cover: outside is the cover art, inside is page 1
  const coverPivot = new THREE.Group();
  coverPivot.position.set(0, 0, hinge);
  const cover = new THREE.Mesh(new THREE.BoxGeometry(W, H, .02), [
    cloth, cloth, cloth, cloth, mat(t.cover, .55), cloth,
  ]);
  cover.position.set(W / 2, 0, .01);
  // Page 1 is a sheet of paper inside the board. Like real paper it rises softly out of the gutter.
  const GUTTER_RISE = .014, GUTTER_FALL = 14;
  const rise = s => GUTTER_RISE * (1 - Math.exp(-GUTTER_FALL * s / blockW));
  const firstGeo = new THREE.PlaneGeometry(blockW, blockH, 32, 1);
  const fp = firstGeo.attributes.position;
  for (let v = 0; v < fp.count; v++) fp.setZ(v, rise(blockW / 2 - fp.getX(v)));
  firstGeo.computeVertexNormals();
  const firstPage = new THREE.Mesh(firstGeo, mat(tex(pages[0], 'left'), .9));
  firstPage.rotation.y = Math.PI;
  firstPage.position.set(blockW / 2, 0, -.002);
  coverPivot.add(cover, firstPage);

  // One leaf that bends as it turns: page 2 on the front, page 3 on the back.
  // Its shape is rebuilt every frame by walking along the paper from the spine.
  const COLS = 48;
  const leafGeo = new THREE.PlaneGeometry(blockW, blockH, COLS, 1);
  const backTex = tex(pages[2], 'left');
  backTex.wrapS = THREE.RepeatWrapping;
  backTex.repeat.x = -1;                               // seen from behind, so mirror it back
  const leafFront = new THREE.Mesh(leafGeo, new THREE.MeshStandardMaterial({ map: tex(pages[1], 'right'), roughness: .9, side: THREE.FrontSide }));
  const leafBack = new THREE.Mesh(leafGeo, new THREE.MeshStandardMaterial({ map: backTex, roughness: .9, side: THREE.BackSide }));
  const leafPivot = new THREE.Group();
  leafPivot.add(leafFront, leafBack);
  const leafPos = leafGeo.attributes.position;
  const column = new Float32Array((COLS + 1) * 2);

  function shapeLeaf(t) {
    const turn = Math.PI - .07;
    const base = turn * t;
    const curl = Math.sin(Math.PI * t);
    let x = 0, z = 0;
    const step = blockW / COLS;
    for (let i = 0; i <= COLS; i++) {
      const u = i / COLS;
      // the free edge leads the turn, the paper near the spine follows: a soft curve
      // and, lying flat on either side, it rises gently out of the gutter like a real page
      const bulge = .2 * Math.exp(-GUTTER_FALL * u) * (1 - 2 * t) * (1 - curl);
      const a = Math.min(Math.PI - .02, base + curl * .85 * Math.pow(u, 1.6) + bulge);
      // keep the paper just above whatever it lies on (the block on the right, the cover on the left)
      column[i * 2] = x + .0065 * Math.sin(a);
      column[i * 2 + 1] = hinge + z - .0065 * Math.cos(a);
      x += Math.cos(a) * step;
      z += Math.sin(a) * step;
    }
    for (let v = 0; v < leafPos.count; v++) {
      const c = v % (COLS + 1);
      leafPos.setX(v, column[c * 2]);
      leafPos.setZ(v, column[c * 2 + 1]);
    }
    leafPos.needsUpdate = true;
    leafGeo.computeVertexNormals();
    leafGeo.computeBoundingSphere();
  }
  shapeLeaf(0);

  root.add(back, block, spine, coverPivot, leafPivot);
  root.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = false; } });
  container.classList.add('ready');

  // Steps. Wide screens: 0 closed · 1 pages 1–2 · 2 page 3 + CTA.
  // Narrow screens show one page at a time: 0 closed · 1 page 1 · 2 page 2 · 3 page 3 · 4 offer.
  let narrow = false;
  let step = 0;
  const lastStep = () => (narrow ? 4 : 2);
  const state = { px: 0, py: 0, ry: -.5, rx: .08, open: 0, turn: 0, x: -W / 2, focus: 0, dist: 5 };

  function fit() {
    const { width, height } = container.getBoundingClientRect();
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    narrow = camera.aspect < 1.05;
    if (step > lastStep()) step = lastStep();
  }
  const resizer = new ResizeObserver(fit);
  resizer.observe(container);
  fit();

  function distanceFor(w, h) {
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return Math.max((h / 2) / tan, (w / 2) / (tan * camera.aspect));
  }

  function go(n) {
    step = Math.max(0, Math.min(lastStep(), n));
    onStep?.(step, lastStep(), narrow);
  }
  const off = new AbortController();
  const opts = { signal: off.signal };
  container.addEventListener('pointermove', e => {
    const r = container.getBoundingClientRect();
    state.px = (e.clientX - r.left) / r.width - .5;
    state.py = (e.clientY - r.top) / r.height - .5;
  }, opts);
  container.addEventListener('pointerleave', () => { state.px = state.py = 0; }, opts);
  // Touch and mouse: drag the page to turn it; tap the left side to go back, the right side to go on.
  const drag = { id: null, x: 0, y: 0, t0: 0, time: 0, moving: false, t: 0 };
  const turnable = () => (narrow ? step === 2 || step === 3 : step === 1 || step === 2);
  canvas.addEventListener('pointerdown', e => {
    Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY, t0: state.turn, time: performance.now(), moving: false, t: state.turn });
  }, opts);
  canvas.addEventListener('pointermove', e => {
    if (drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    if (!drag.moving && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - drag.y)) {
      drag.moving = true;
      if (turnable()) canvas.setPointerCapture(e.pointerId);
    }
    if (drag.moving && turnable()) {
      const r = canvas.getBoundingClientRect();
      drag.t = Math.max(0, Math.min(1, drag.t0 - dx / (r.width * (narrow ? .8 : .5))));
    }
  }, opts);
  const release = e => {
    if (drag.id !== e.pointerId) return;
    drag.id = null;
    const r = canvas.getBoundingClientRect();
    const dx = e.clientX - drag.x;
    if (drag.moving) {
      if (turnable()) {
        const speed = dx / Math.max(1, performance.now() - drag.time);       // px per ms
        const turned = speed < -.45 ? true : speed > .45 ? false : drag.t > .5;
        drag.moving = false;
        go(narrow ? (turned ? 3 : 2) : (turned ? 2 : 1));
      } else {
        drag.moving = false;
        if (Math.abs(dx) > 40) go(step + (dx < 0 ? 1 : -1));                 // swipe between pages
      }
      return;
    }
    if (step === 0) { go(1); return; }
    const left = e.clientX - r.left < r.width / 2;
    if (left) go(step - 1);
    else if (step < lastStep()) go(step + 1);
    else if (buyUrl) window.open(buyUrl, '_blank', 'noopener');             // the printed button on the last page
  };
  canvas.addEventListener('pointerup', release, opts);
  canvas.addEventListener('pointercancel', e => { if (drag.id === e.pointerId) { drag.id = null; drag.moving = false; } }, opts);
  canvas.addEventListener('pointermove', e => {
    if (step === 0) { canvas.style.cursor = 'pointer'; return; }
    const r = canvas.getBoundingClientRect();
    canvas.style.cursor = drag.moving ? 'grabbing' : (e.clientX - r.left < r.width / 2 ? 'w-resize' : 'e-resize');
  }, opts);

  let visible = true;
  const watcher = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
  watcher.observe(container);

  const clock = new THREE.Clock();
  const k = reduced ? 1 : .07;
  renderer.setAnimationLoop(() => {
    if (!visible) return;
    const time = clock.getElapsedTime();
    const opened = step > 0;
    const turned = narrow ? step >= 3 : step >= 2;

    // where the camera looks and how far it stands
    let focus = 0, dist;
    if (!opened) { dist = distanceFor(W * 1.7, H * 1.65); }
    else if (narrow) { focus = step % 2 ? -W / 2 : W / 2; dist = distanceFor(W * 1.1, H * 1.22); }
    else { dist = distanceFor(W * 2.32, H * 1.2); }

    const r = container.getBoundingClientRect();
    // 0 when the book is centred on screen; it turns a little as it scrolls past
    const scroll = Math.max(-.6, Math.min(.6, (window.innerHeight / 2 - (r.top + r.height / 2)) / window.innerHeight));
    const targetRy = opened ? state.px * .08 : (reduced ? -.45 : -.5 + state.px * .7 + scroll * 1.6 + Math.sin(time * .5) * .06);
    const targetRx = opened ? -.16 + state.py * .05 : (reduced ? .06 : .08 + state.py * .35 - scroll * .2);

    state.ry = lerp(state.ry, targetRy, k);
    state.rx = lerp(state.rx, targetRx, k);
    state.open = lerp(state.open, opened ? 1 : 0, reduced ? 1 : .055);
    state.turn = drag.moving && turnable() ? lerp(state.turn, drag.t, .45) : lerp(state.turn, turned ? 1 : 0, reduced ? 1 : .085);
    state.x = lerp(state.x, opened ? 0 : -W / 2, k);
    state.focus = lerp(state.focus, focus, k);
    state.dist = lerp(state.dist, dist, k);

    root.rotation.set(state.rx, state.ry, 0);
    root.position.set(state.x, opened || reduced ? 0 : Math.sin(time * .9) * .04, 0);
    coverPivot.rotation.y = -(Math.PI - .03) * ease(state.open);
    shapeLeaf(state.turn);

    // lift the open book a little so the reading controls never cover the pages
    const lift = -.07 * ease(state.open);
    camera.position.set(state.focus, lift, state.dist);
    camera.lookAt(state.focus, lift, 0);
    renderer.render(scene, camera);
  });

  go(0);
  return {
    open: () => go(1),
    next: () => go(step + 1),
    prev: () => go(step - 1),
    close: () => go(0),
    // free the GPU and listeners before another book takes its place
    destroy() {
      renderer.setAnimationLoop(null);
      off.abort();
      resizer.disconnect();
      watcher.disconnect();
      root.traverse(o => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        [].concat(o.material).forEach(m => { m.map?.dispose(); m.dispose(); });
      });
      renderer.dispose();
      canvas.remove();
      container.classList.remove('ready');
    },
  };
}

// ---------- Bookshelf: spines in a row, the selected book slides out and turns ----------

export async function mountShelf(container, books, { start = 0, reduced, onSelect, onOpen }) {
  const canvas = document.createElement('canvas');
  container.appendChild(canvas);
  const renderer = baseRenderer(canvas);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  lights(scene, { shadows: true });
  const camera = new THREE.PerspectiveCamera(26, 1, .1, 80);

  // every book the same size, so the row reads as one tidy collection
  const dims = books.map(() => ({ h: H, d: .22 }));
  const meshes = await Promise.all(books.map((b, i) => makeBook(b, renderer, dims[i])));
  meshes.forEach((m, i) => {
    m.userData.index = i;
    m.rotation.y = Math.PI / 2;          // spine faces the viewer
    m.position.y = -3;                    // they rise onto the shelf when it comes into view
    scene.add(m);
  });

  const plank = new THREE.Mesh(
    new THREE.BoxGeometry(60, .1, 1.4),
    new THREE.MeshStandardMaterial({ color: 0xe6e0d6, roughness: .9 }),
  );
  plank.position.set(0, -H / 2 - .05, .2);
  plank.receiveShadow = true;
  scene.add(plank);

  let selected = start;
  let hover = -1;
  let entered = false;
  let enterTime = 0;
  const pointer = { x: 0, y: 0 };

  function layout() {
    const xs = [];
    let x = 0;
    books.forEach((_, i) => {
      const width = i === selected ? W * Math.cos(.3) + dims[i].d : dims[i].d;
      x += width / 2;
      xs.push(x);
      const sagaBreak = books[i + 1] && books[i + 1].saga !== books[i].saga;
      x += width / 2 + (i === selected || i + 1 === selected ? .16 : sagaBreak ? .09 : .012);
    });
    const offset = xs[selected];
    return xs.map(v => v - offset);
  }

  let baseZ = 5;
  function resize() {
    const { width, height } = container.getBoundingClientRect();
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // show the whole row on wide screens, the open book and a few spines on narrow ones
    const byHeight = (H * 1.48 / 2) / tan;
    const byWidth = (Math.min(5.4, 2 + camera.aspect * 1.3) / 2) / (tan * camera.aspect);
    baseZ = Math.max(byHeight, byWidth);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  function select(i) {
    selected = (i + books.length) % books.length;
    onSelect?.(selected);
  }

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(meshes)[0];
    return hit ? hit.object.userData.index : -1;
  }
  let downX = null;
  canvas.addEventListener('pointerdown', e => { downX = e.clientX; });
  canvas.addEventListener('pointerup', e => {
    if (downX === null) return;
    const dx = e.clientX - downX;
    downX = null;
    if (Math.abs(dx) > 40) { select(selected + (dx < 0 ? 1 : -1)); return; }
    const i = pick(e);
    if (i >= 0 && i !== selected) select(i);
    else if (i >= 0) onOpen?.(i);                       // click the book that is out: go to it
  });
  canvas.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    pointer.x = (e.clientX - r.left) / r.width - .5;
    pointer.y = (e.clientY - r.top) / r.height - .5;
    hover = pick(e);
    canvas.style.cursor = hover >= 0 ? 'pointer' : 'grab';
  });
  canvas.addEventListener('pointerleave', () => { hover = -1; pointer.x = pointer.y = 0; });

  let visible = false;
  const clock = new THREE.Clock();
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !entered) { entered = true; enterTime = clock.getElapsedTime(); }
  }, { threshold: .25 }).observe(container);

  const speed = reduced ? 1 : .085;
  renderer.setAnimationLoop(() => {
    if (!visible) return;
    const time = clock.getElapsedTime();
    const xs = layout();
    meshes.forEach((m, i) => {
      const open = i === selected;
      const { h } = dims[i];
      const floor = h / 2 - H / 2;                       // stand on the plank
      // books rise onto the shelf one after another, from the centre outwards
      const delay = Math.abs(i - selected) * .06;
      const rise = reduced ? 1 : ease(Math.min(1, Math.max(0, (time - enterTime - delay) / .7)));
      const lift = !open && i === hover ? .08 : 0;       // pulled up off the shelf on hover
      const float = open && !reduced ? Math.sin(time * 1.1) * .025 : 0;
      const targetY = (open ? floor + .06 + float : floor + lift) * rise + (1 - rise) * -3;
      m.position.x = lerp(m.position.x, xs[i], speed);
      m.position.y = rise < 1 ? targetY : lerp(m.position.y, targetY, speed);
      m.position.z = lerp(m.position.z, open ? .75 : lift * .4, speed);
      m.rotation.y = lerp(m.rotation.y, open ? .3 + pointer.x * .12 : Math.PI / 2, speed);
      m.rotation.x = lerp(m.rotation.x, 0, speed);
      m.scale.setScalar(lerp(m.scale.x, open ? 1.06 : 1, speed));
    });
    camera.position.set(0, .02, baseZ);
    camera.lookAt(0, .02, 0);
    renderer.render(scene, camera);
  });

  onSelect?.(selected);
  return { select, next: () => select(selected + 1), prev: () => select(selected - 1) };
}
