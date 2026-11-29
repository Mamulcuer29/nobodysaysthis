// Real 3D books with Three.js: a hero book and a pull-out bookshelf.
import * as THREE from 'three';

const W = 1, H = 1.5, D = 0.16;          // book proportions (cover width, height, thickness)
const GAP = 0.012;                        // space between spines on the shelf
const pad = n => String(n).padStart(2, '0');

// One cloth colour per saga, so the shelf reads as four collections
const SAGA_COLOURS = {
  'Unsaid': '#1f2b3d',
  'Closed Doors': '#5a2320',
  'Nobody Told Me': '#55604f',
  'Fault Lines': '#23474a',
};

const loader = new THREE.TextureLoader();
const textureCache = new Map();

function fontsReady() {
  return Promise.all([
    document.fonts.load('80px "Instrument Serif"'),
    document.fonts.load('500 24px "IBM Plex Mono"'),
    document.fonts.load('600 40px "IBM Plex Mono"'),
    document.fonts.load('600 80px "Inter"'),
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

// Average colour of the top band of the cover, darkened, for the spine and back.
function spineColour(img) {
  const c = document.createElement('canvas');
  c.width = 24; c.height = 24;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, img.width, img.height * .35, 0, 0, 24, 24);
  const d = ctx.getImageData(0, 0, 24, 24).data;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  const n = d.length / 4;
  const k = .55;
  return `rgb(${Math.round(r / n * k + 10)}, ${Math.round(g / n * k + 8)}, ${Math.round(b / n * k + 8)})`;
}

function canvasTexture(canvas, renderer) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

function spineCanvas(book, colour) {
  const c = document.createElement('canvas');
  c.width = 192; c.height = Math.round(192 * H / D);
  const ctx = c.getContext('2d');
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, c.width, c.height);
  // soft cloth shading across the spine
  const g = ctx.createLinearGradient(0, 0, c.width, 0);
  g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(.25, 'rgba(255,255,255,.06)');
  g.addColorStop(.7, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = '#e8907f';
  ctx.font = '600 40px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('NST', c.width / 2, 96);

  // Title runs top to bottom, as on English-language spines; set large so it reads at a glance
  ctx.save();
  ctx.translate(c.width / 2 + 4, 180);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#fbf5ec';
  const face = s => `600 ${s}px "Inter", system-ui, sans-serif`;
  let size = 104;
  ctx.font = face(size);
  const room = c.height - 440;
  while (ctx.measureText(book.title.toUpperCase()).width + book.title.length * size * .06 > room && size > 44) { size -= 4; ctx.font = face(size); }
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(size * .06)}px`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(book.title.toUpperCase(), 0, 0);
  ctx.restore();

  ctx.fillStyle = '#fbf5ec';
  ctx.font = '600 44px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(pad(book.vol), c.width / 2, c.height - 80);
  return c;
}

function backCanvas(book, colour) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 768;
  const ctx = c.getContext('2d');
  ctx.fillStyle = colour; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = 'rgba(241,232,220,.85)';
  ctx.font = '500 18px "IBM Plex Mono", monospace';
  ctx.fillText('NOBODY SAYS THIS', 48, 70);
  ctx.font = '44px "Instrument Serif", serif';
  ctx.fillText(book.saga, 48, c.height - 90);
  ctx.font = '500 16px "IBM Plex Mono", monospace';
  ctx.fillText(`VOL. ${pad(book.vol)} · AN HONEST GUIDE`, 48, c.height - 50);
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

export async function makeBook(book, renderer) {
  await fontsReady();
  const key = book.vol;
  if (!textureCache.has(key)) {
    const img = await loadImage(book.cover);
    const colour = SAGA_COLOURS[book.saga] || spineColour(img);
    const cover = new THREE.Texture(img);
    cover.colorSpace = THREE.SRGBColorSpace;
    cover.anisotropy = renderer.capabilities.getMaxAnisotropy();
    cover.needsUpdate = true;
    const spine = canvasTexture(spineCanvas(book, colour), renderer);
    textureCache.set(key, {
      cover,
      spine,
      back: canvasTexture(backCanvas(book, colour), renderer),
      side: canvasTexture(pagesCanvas(true), renderer),
      edge: canvasTexture(pagesCanvas(false), renderer),
    });
  }
  const t = textureCache.get(key);
  const mat = (map, rough = .75) => new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: 0 });
  // Box faces: +x, -x, +y, -y, +z, -z  → pages, spine, top, bottom, cover, back
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [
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
  scene.add(new THREE.HemisphereLight(0xfff6ee, 0xb8b4c8, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(-2.5, 3.5, 5);
  if (shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -12; key.shadow.camera.right = 12;
    key.shadow.camera.top = 4; key.shadow.camera.bottom = -4;
    key.shadow.radius = 6;
  }
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffe2d6, .9);
  rim.position.set(4, 1, -2);
  scene.add(rim);
}

const lerp = (a, b, t) => a + (b - a) * t;

// ---------- Hero: one book that follows the pointer and turns with scroll ----------
export async function mountHero(container, book, { reduced }) {
  const canvas = document.createElement('canvas');
  container.appendChild(canvas);
  const renderer = baseRenderer(canvas);
  const scene = new THREE.Scene();
  lights(scene);
  const camera = new THREE.PerspectiveCamera(26, 1, .1, 50);
  camera.position.set(0, 0, 4.6);
  const mesh = await makeBook(book, renderer);
  scene.add(mesh);
  container.classList.add('ready');

  const state = { px: 0, py: 0, scroll: 0, ry: -.5, rx: .08 };
  function resize() {
    const { width, height } = container.getBoundingClientRect();
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // keep the whole book in view whatever the shape of the frame
    const fitH = (H * 1.25 / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fitW = fitH / Math.min(1, camera.aspect / .9);
    camera.position.z = Math.max(fitH, fitW);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  container.addEventListener('pointermove', e => {
    const r = container.getBoundingClientRect();
    state.px = (e.clientX - r.left) / r.width - .5;
    state.py = (e.clientY - r.top) / r.height - .5;
  });
  container.addEventListener('pointerleave', () => { state.px = state.py = 0; });

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(container);

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    if (!visible) return;
    const t = clock.getElapsedTime();
    const r = container.getBoundingClientRect();
    state.scroll = Math.max(-1, Math.min(1, -r.top / r.height));
    const targetY = reduced ? -.45 : -.5 + state.px * .7 + state.scroll * 1.6 + Math.sin(t * .5) * .06;
    const targetX = reduced ? .06 : .08 + state.py * .35 - state.scroll * .2;
    state.ry = lerp(state.ry, targetY, .06);
    state.rx = lerp(state.rx, targetX, .06);
    mesh.rotation.set(state.rx, state.ry, 0);
    mesh.position.y = reduced ? 0 : Math.sin(t * .9) * .04;
    renderer.render(scene, camera);
  });
}

// ---------- Bookshelf: spines in a row, the selected book slides out and turns ----------
export async function mountShelf(container, books, { start = 0, reduced, onSelect }) {
  const canvas = document.createElement('canvas');
  container.appendChild(canvas);
  const renderer = baseRenderer(canvas);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  lights(scene, { shadows: true });
  const camera = new THREE.PerspectiveCamera(24, 1, .1, 80);

  const meshes = await Promise.all(books.map(b => makeBook(b, renderer)));
  meshes.forEach((m, i) => {
    m.userData.index = i;
    m.rotation.y = Math.PI / 2;          // spine faces the viewer
    scene.add(m);
  });

  // shelf plank
  const plank = new THREE.Mesh(
    new THREE.BoxGeometry(60, .08, 1.1),
    new THREE.MeshStandardMaterial({ color: 0xe9e4dc, roughness: .9 }),
  );
  plank.position.set(0, -H / 2 - .04, .05);
  plank.receiveShadow = true;
  scene.add(plank);

  let selected = start;
  let hover = -1;
  let camX = 0;

  // Where each book should sit: neighbours move aside to make room for the open one
  function layout() {
    const xs = [];
    let x = 0;
    books.forEach((_, i) => {
      const width = i === selected ? W * Math.cos(.28) + D : D;
      x += width / 2;
      xs.push(x);
      x += width / 2 + (i === selected || i + 1 === selected ? .14 : GAP);
    });
    const offset = xs[selected];
    return xs.map(v => v - offset);
  }

  function resize() {
    const { width, height } = container.getBoundingClientRect();
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const fit = (H * 1.3 / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // narrow screens pull the camera back so a few spines stay visible beside the open book
    camera.position.set(0, .12, fit / Math.min(1, camera.aspect / 1.25));
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  function select(i) {
    selected = (i + books.length) % books.length;
    onSelect?.(selected);
  }

  // pointer: hover spines, click to pull out, drag/swipe to browse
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
  });
  canvas.addEventListener('pointermove', e => {
    hover = pick(e);
    canvas.style.cursor = hover >= 0 && hover !== selected ? 'pointer' : 'grab';
  });
  canvas.addEventListener('pointerleave', () => { hover = -1; });

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(container);

  const speed = reduced ? 1 : .09;
  renderer.setAnimationLoop(() => {
    if (!visible) return;
    const xs = layout();
    meshes.forEach((m, i) => {
      const open = i === selected;
      const lift = !open && i === hover ? .06 : 0;
      m.position.x = lerp(m.position.x, xs[i], speed);
      m.position.z = lerp(m.position.z, open ? .55 : lift, speed);
      m.position.y = lerp(m.position.y, open ? .04 : lift * .4, speed);
      m.rotation.y = lerp(m.rotation.y, open ? .28 : Math.PI / 2, speed);
    });
    camX = lerp(camX, 0, speed);
    camera.lookAt(camX, 0, 0);
    renderer.render(scene, camera);
  });

  onSelect?.(selected);
  return { select, next: () => select(selected + 1), prev: () => select(selected - 1) };
}
