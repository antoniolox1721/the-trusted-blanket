import { initCommon, S, $, $$, RM, clamp, fit, ptr, flatten } from '../../shared/src/common.js';
import { Paint } from '../../shared/src/paint.js';

initCommon({});

// ---- the thread that sews itself down the page, ending in a needle
const svg = $('.thread'), line = $('.thread-line'), needle = $('.needle');
let docH = 0, len = 1;
function trace() {
  docH = document.documentElement.scrollHeight;
  svg.setAttribute('height', docH); svg.setAttribute('viewBox', `0 0 26 ${docH}`);
  let d = 'M13 0';
  for (let y = 0, k = 0; y < docH; y += 160, k++) d += ` C ${k % 2 ? 3 : 23} ${y + 50}, ${k % 2 ? 23 : 3} ${y + 110}, 13 ${y + 160}`;
  line.setAttribute('d', d); len = line.getTotalLength(); line.style.strokeDasharray = len; update();
}
function update() {
  const p = clamp((scrollY + innerHeight * 0.55) / docH);
  line.style.strokeDashoffset = len * (1 - p);
  const a = line.getPointAtLength(len * p), b = line.getPointAtLength(Math.min(len, len * p + 3));
  needle.setAttribute('transform', `translate(${a.x} ${a.y}) rotate(${Math.atan2(b.y - a.y, b.x - a.x) * 57.3 - 90})`);
}
new ResizeObserver(trace).observe(document.body);
addEventListener('scroll', update, { passive: true }); trace();

// ---- the embroidery canvas
const cv = $('#big'), g = cv.getContext('2d'), loom = $('#studio'), base = document.createElement('canvas');
let W, H, dpr, cell, thread = '#EFE2BC', strokes = [], cur = null, born = new Map(), raf = 0, key = [0, 0], focusOn = false;
const stitchedAt = new Map();

function size() {
  ({ w: W, h: H, dpr } = fit(cv));
  cell = Math.max(14, Math.round(W / 64)) * dpr;
  base.width = cv.width; base.height = cv.height; paintBase(); redraw();
}
let paint;
function paintBase() {
  if (!paint || paint.W !== cv.width || paint.H !== cv.height) paint = new Paint(cv.width, cv.height);
  paint.draw(S, 1); flatten(paint, base.getContext('2d'));
}
function cross(x, y, c, s = 1) {
  const m = cell * 0.16, r = (cell - m * 2) * s, cx = x + cell / 2, cy = y + cell / 2, h = r / 2;
  g.lineCap = 'round'; g.lineWidth = cell * 0.2 * s;
  g.strokeStyle = 'rgba(0,0,0,.38)'; g.beginPath(); g.moveTo(cx - h + 1.5, cy - h + 2); g.lineTo(cx + h + 1.5, cy + h + 2); g.moveTo(cx + h + 1.5, cy - h + 2); g.lineTo(cx - h + 1.5, cy + h + 2); g.stroke();
  g.strokeStyle = c; g.beginPath(); g.moveTo(cx - h, cy - h); g.lineTo(cx + h, cy + h); g.stroke();
  g.beginPath(); g.moveTo(cx + h, cy - h); g.lineTo(cx - h, cy + h); g.stroke();
}
function redraw() {
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(base, 0, 0);
  const now = performance.now(); let hot = false;
  for (const s of strokes.flat()) {
    const age = (now - (born.get(s) || 0)) / 180, k = age >= 1 ? 1 : 0.4 + 0.6 * (1 - Math.pow(1 - age, 3));
    if (age < 1) hot = true;
    cross(s.i * cell, s.j * cell, s.c, k);
  }
  if (focusOn) { g.strokeStyle = '#fff'; g.lineWidth = 2 * dpr; g.strokeRect(key[0] * cell + 1, key[1] * cell + 1, cell - 2, cell - 2); }
  raf = hot ? requestAnimationFrame(redraw) : 0;
}
const kick = () => { if (!raf) raf = requestAnimationFrame(redraw); };
function add(i, j) {
  if (i < 0 || j < 0 || i * cell >= cv.width || j * cell >= cv.height) return;
  const k = i + ',' + j; if (stitchedAt.get(k) === thread && cur.some((s) => s.i === i && s.j === j)) return;
  const s = { i, j, c: thread }; cur.push(s); stitchedAt.set(k, thread); born.set(s, RM ? 0 : performance.now()); kick();
}
function line2(a, b) { // Bresenham between two cells so fast drags leave no gaps
  let [x0, y0] = a; const [x1, y1] = b, dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
  for (;;) { add(x0, y0); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
}
const cellOf = (e) => { const [u, v] = ptr(e, cv); return [Math.floor((u * cv.width) / cell), Math.floor((v * cv.height) / cell)]; };
let last = null;
cv.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' && loom.dataset.draw !== 'on') return;
  cv.setPointerCapture(e.pointerId); cur = []; strokes.push(cur); last = cellOf(e); line2(last, last); $('#hint').hidden = true;
});
cv.addEventListener('pointermove', (e) => { if (!last) return; const c = cellOf(e); line2(last, c); last = c; });
const end = () => { if (cur && !cur.length) strokes.pop(); last = null; cur = null; };
cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

$$('.sw').forEach((b) => {
  b.addEventListener('click', () => { thread = b.dataset.thread; $$('.sw').forEach((x) => x.setAttribute('aria-checked', x === b)); });
  b.setAttribute('aria-checked', b.dataset.thread === thread);
});
$('#undo').addEventListener('click', () => { const s = strokes.pop(); if (s) { s.forEach((x) => born.delete(x)); rebuildMap(); redraw(); } });
$('#clear').addEventListener('click', () => { strokes = []; stitchedAt.clear(); redraw(); });
function rebuildMap() { stitchedAt.clear(); strokes.flat().forEach((s) => stitchedAt.set(s.i + ',' + s.j, s.c)); }
$('#draw').addEventListener('click', (e) => { const on = loom.dataset.draw !== 'on'; if (on) loom.dataset.draw = 'on'; else delete loom.dataset.draw; e.currentTarget.setAttribute('aria-pressed', on); });

// keyboard: arrows move a cell cursor, Space/Enter stitches
cv.addEventListener('focus', () => { focusOn = cv.matches(':focus-visible'); redraw(); }); cv.addEventListener('blur', () => { focusOn = false; redraw(); });
cv.addEventListener('keydown', (e) => {
  const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
  if (d) { e.preventDefault(); key = [clamp(key[0] + d[0], 0, Math.floor(cv.width / cell) - 1), clamp(key[1] + d[1], 0, Math.floor(cv.height / cell) - 1)]; redraw(); }
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); cur = []; strokes.push(cur); add(key[0], key[1]); cur = null; redraw(); }
});

S.subs.add((k) => { if (k.some((x) => ['sentence', 'addon', 'size'].includes(x))) { paintBase(); redraw(); } });
new ResizeObserver(() => { size(); }).observe(cv);
document.fonts?.ready.then(() => { paintBase(); redraw(); });
