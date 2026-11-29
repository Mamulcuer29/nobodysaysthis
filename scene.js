const section = document.querySelector('.sequence');
const scene = document.querySelector('.stage');
const title = document.querySelector('.hero');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let pendingFrame = 0;

function ease(value, start, end) {
  const position = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return position * position * (3 - 2 * position);
}

function draw() {
  pendingFrame = 0;
  if (reducedMotion.matches) return;

  const distance = section.offsetHeight - scene.offsetHeight;
  const progress = Math.max(0, Math.min(1, -section.getBoundingClientRect().top / distance));
  const approach = ease(progress, 0, .55);
  const titleOpacity = 1 - ease(progress, .12, .43);
  const ringOpacity = ease(progress, .34, .49) * (1 - ease(progress, .84, .99));

  scene.style.setProperty('--progress', progress);
  scene.style.setProperty('--zoom', 1 + 1.5 * approach);
  scene.style.setProperty('--rise', `${70 * approach}px`);
  scene.style.setProperty('--title', titleOpacity);
  scene.style.setProperty('--stone', ease(progress, .30, .50));
  scene.style.setProperty('--paper', ease(progress, .56, .73));
  scene.style.setProperty('--ring', ringOpacity);
  scene.style.setProperty('--ring-scale', 1 + .24 * ease(progress, .75, 1));
  scene.style.setProperty('--chapter', ease(progress, .72, .94));
  title.inert = titleOpacity < .1;
}

function scheduleDraw() {
  if (!pendingFrame) pendingFrame = requestAnimationFrame(draw);
}

function setMotionPreference() {
  document.documentElement.classList.toggle('motion', !reducedMotion.matches);
  if (reducedMotion.matches) {
    scene.removeAttribute('style');
    title.inert = false;
  } else {
    scheduleDraw();
  }
}

window.addEventListener('scroll', scheduleDraw, { passive: true });
window.addEventListener('resize', scheduleDraw);
reducedMotion.addEventListener('change', setMotionPreference);
setMotionPreference();
