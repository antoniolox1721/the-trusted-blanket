import { Paint } from './paint.js';
import { lineCells, norm, stitchCells } from './font.js';

export const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const sstep = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const css = (el, name, fallback) => getComputedStyle(el).getPropertyValue(name).trim() || fallback;

// ---------- state shared by the page, the big blanket and the thumbnail
export const S = {
  sentence: 'Mom is always with you', addon: 'border', size: 'm', mode: '',
  pos: { sentence: null, addon: null }, subs: new Set(),
  set(p) { Object.assign(this, p); this.subs.forEach((f) => f(Object.keys(p))); },
};
export const SIZES = { s: 'Small (90 × 130 cm)', m: 'Medium (110 × 150 cm)', l: 'Large (130 × 180 cm)' };
export const ADDONS = { border: 'Stitched border', heart: 'Heart patch', tag: 'Name tag' };

/** radio-style button groups: [data-<attr>] buttons drive S[key] */
export function bind(attr, key) {
  const btns = $$(`[data-${attr}]`);
  const sync = () => btns.forEach((b) => { const on = b.dataset[attr] === S[key]; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
  btns.forEach((b) => {
    b.addEventListener('click', () => S.set({ [key]: b.dataset[attr] }));
    b.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
      e.preventDefault();
      const grp = $$(`[data-${attr}]`, b.parentElement), n = grp[(grp.indexOf(b) + d + grp.length) % grp.length];
      n.focus(); n.click();
    });
  });
  S.subs.add((k) => k.includes(key) && sync()); sync();
}

// ---------- cross-stitched headings (canvas), coloured by CSS variables of the option
function stitchCanvas(cv) {
  const lines = cv.dataset.text.split('|').map((t) => lineCells(norm(t))), gap = +cv.dataset.gap || 2;
  const max = Math.max(...lines.map((l) => l.w)), rows = lines.length;
  const all = []; lines.forEach((l, li) => l.cells.forEach(([x, y]) => all.push([x, y + li * (7 + gap)])));
  let prog = 0;
  const draw = () => {
    const w = cv.parentElement.clientWidth || 400, c = Math.min(w / max, 18), dpr = Math.min(devicePixelRatio || 1, 2);
    const cssH = (rows * 7 + (rows - 1) * gap) * c + c;
    cv.width = Math.round(w * dpr); cv.height = Math.round(cssH * dpr); cv.style.height = cssH + 'px';
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const n = Math.ceil(prog * all.length);
    stitchCells(g, all.slice(0, n), 0, c * 0.3, c, { shadow: true, color: css(cv, '--stitch', '#C9AD7A'), edge: css(cv, '--stitch-edge', 'rgba(96,70,28,.55)') });
  };
  const play = () => {
    if (RM) { prog = 1; draw(); return; }
    const t0 = performance.now(), dur = 1400;
    const f = (now) => { prog = Math.min(1, (now - t0) / dur); draw(); if (prog < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  };
  if ('onView' in cv.dataset) new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); play(); } }, { threshold: 0.6 }).observe(cv);
  else if ('intro' in cv.dataset) play();
  else { prog = 1; draw(); }
  new ResizeObserver(draw).observe(cv.parentElement);
  document.fonts?.ready.then(draw);
}

function carousel() {
  const track = $('.track'), prev = $('[data-dir="-1"]'), next = $('[data-dir="1"]');
  const step = () => track.children[0].getBoundingClientRect().width + 10;
  const edge = () => { prev.disabled = track.scrollLeft < 4; next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4; };
  const go = (d) => track.scrollBy({ left: d * step(), behavior: RM ? 'auto' : 'smooth' });
  prev.addEventListener('click', () => go(-1)); next.addEventListener('click', () => go(1));
  track.addEventListener('scroll', edge, { passive: true }); new ResizeObserver(edge).observe(track); edge();
  track.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } });
  let x0 = 0, s0 = 0, down = false, moved = false;
  track.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; down = true; moved = false; x0 = e.clientX; s0 = track.scrollLeft; });
  addEventListener('pointermove', (e) => {
    if (!down) return;
    if (Math.abs(e.clientX - x0) > 4) { moved = true; track.classList.add('drag'); }
    if (moved) track.scrollLeft = s0 - (e.clientX - x0);
  });
  addEventListener('pointerup', () => { if (!down) return; down = false; track.classList.remove('drag'); });
}

function order() {
  $('#order').addEventListener('submit', (e) => {
    e.preventDefault();
    const body = ['Hello Maria,', '', 'I would like to order a Trusted Blanket.', '', `Sentence: ${S.sentence}`, `Add-on: ${ADDONS[S.addon]}`, `Size: ${SIZES[S.size]}`].join('\n');
    location.href = `mailto:thetrustedblanket@gmail.com?subject=${encodeURIComponent('My Trusted Blanket')}&body=${encodeURIComponent(body)}`;
  });
}

function thumb(theme) {
  const cv = $('#thumb'), g = cv.getContext('2d'), p = new Paint(360, 580, theme);
  cv.width = 360; cv.height = 580;
  const draw = () => {
    p.draw(S, 1);
    g.globalCompositeOperation = 'source-over'; g.drawImage(p.col, 0, 0);
    g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.55; g.drawImage(p.hgt, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  };
  let q = 0;
  S.subs.add((k) => { if (k.some((x) => ['sentence', 'addon', 'size', 'pos'].includes(x)) && !q) q = requestAnimationFrame(() => { q = 0; draw(); }); });
  draw();
}

/** Everything the five options have in common. */
export function initCommon({ theme = {}, mode = '', headings = true } = {}) {
  S.mode = mode;
  const menu = $('.menu'), nav = $('#nav');
  menu.addEventListener('click', () => { const o = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', o); });
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); } });
  if (headings) $$('canvas.stitch').forEach(stitchCanvas);
  carousel();
  bind('addon', 'addon'); bind('size', 'size'); bind('mode', 'mode');
  const inputs = $$('[data-sentence]');
  inputs.forEach((i) => { i.value = S.sentence; i.addEventListener('input', () => S.set({ sentence: i.value })); });
  S.subs.add((k) => k.includes('sentence') && inputs.forEach((i) => { if (i !== document.activeElement) i.value = S.sentence; }));
  thumb(theme); order();
}

/** size a canvas to its CSS box at device resolution (dpr capped); returns {w,h,dpr} in CSS px */
export function fit(cv, maxDpr = 2) {
  const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, maxDpr);
  cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
  return { w: r.width, h: r.height, dpr };
}
/** pointer position inside el, 0..1 */
export const ptr = (e, el) => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
/** run fn(t, dt) every frame only while el is on screen and the tab is visible */
export function loop(el, fn) {
  let vis = false, raf = 0, last = 0;
  const f = (now) => { if (!vis || document.hidden) { raf = 0; return; } try { fn(now / 1000, Math.max(0, Math.min((now - last) / 1000, 0.05))); } catch (err) { console.error(err); } last = now; raf = requestAnimationFrame(f); };
  const kick = () => { if (vis && !document.hidden && !raf) { last = performance.now(); raf = requestAnimationFrame(f); } };
  new IntersectionObserver((e) => { vis = e[0].isIntersecting; kick(); }).observe(el);
  document.addEventListener('visibilitychange', kick);
}
/** tint helper: composite a Paint's colour + height layers into one canvas */
export function flatten(p, g, w = p.W, h = p.H) {
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(p.col, 0, 0, w, h);
  g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.55; g.drawImage(p.hgt, 0, 0, w, h);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
