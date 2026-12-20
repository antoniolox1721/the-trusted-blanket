import { initCommon, S, $, RM, fit, ptr, loop } from '../../shared/src/common.js';
import { FONT, lineCells, norm, wrap } from '../../shared/src/font.js';

initCommon({});
const cv = $('#big'), g = cv.getContext('2d');
const CS = { s: 16, m: 13, l: 10.5 };                        // bigger blanket = more, finer stitches on the same wall
const COL = ['#2A7C75', '#F3E2B0', '#C9AD7A', '#E8B05C', '#FFF1C4', '#7FB3A0'];  // base, sentence, hem, add-on, lit, warming
let W, H, dpr, cs, cols, rows, mask = new Map(), waves = [], wake = { x: -9, y: -9, a: 0 }, lastWake = -9;

function put(i, j, k) { if (i >= 1 && j >= 1 && i < cols - 1 && j < rows - 1) mask.set(j * cols + i, k); }
function text(str, x, y, k, scale = 1) {
  const l = lineCells(norm(str));
  for (const [cx, cy] of l.cells) for (let a = 0; a < scale; a++) for (let b = 0; b < scale; b++) put(x + cx * scale + a, y + cy * scale + b, k);
  return l.w * scale;
}
function build() {
  ({ w: W, h: H, dpr } = fit(cv)); cs = CS[S.size] * (W < 700 ? 0.8 : 1);
  cols = Math.floor(W / cs); rows = Math.floor(H / cs); mask.clear();
  const maxC = Math.max(4, Math.floor((cols - 8) / 6)), lines = wrap(S.sentence || ' ', Math.min(maxC, 10), Math.floor((rows - 22) / 9) || 1);
  const sx = Math.round(cols * (W < 700 ? 0.06 : 0.07)), sy = Math.round(rows * (W < 700 ? 0.2 : 0.14));
  lines.forEach((ln, i) => text(ln, sx, sy + i * 9, 1));
  const hem = lineCells(norm('THE TRUSTED BLANKET')).w > cols - 10 ? ['THE TRUSTED', 'BLANKET'] : ['THE TRUSTED BLANKET'];
  hem.forEach((ln, i) => text(ln, Math.round(cols * 0.07), rows - 4 - (hem.length - i) * 9 + 2, 2));
  if (S.addon === 'border') {
    for (let i = 2; i < cols - 2; i++) if (i % 4 < 2) { put(i, 2, 3); put(i, rows - 3, 3); }
    for (let j = 2; j < rows - 2; j++) if (j % 4 < 2) { put(2, j, 3); put(cols - 3, j, 3); }
  } else if (S.addon === 'heart') {
    const k = W < 700 ? 3 : 5, hx = Math.round(cols * (W < 700 ? 0.55 : 0.74)), hy = Math.round(rows * (W < 700 ? 0.42 : 0.2));
    FONT['♥'].forEach((row, y) => [...row].forEach((v, x) => { if (v === '#') for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) put(hx + x * k + a, hy + y * k + b, 3); }));
  } else {
    const t = cols > 70 ? 'WITH LOVE' : 'LOVE', tw = lineCells(t).w, bw = tw + 8, bx = Math.round(cols * (W < 700 ? 0.1 : 0.62)), by = Math.round(rows * (W < 700 ? 0.5 : 0.62));
    for (let i = 0; i < bw; i++) { put(bx + i, by, 3); put(bx + i, by + 12, 3); }
    for (let j = 0; j <= 12; j++) { put(bx, by + j, 3); put(bx + bw - 1, by + j, 3); }
    text(t, bx + 4, by + 3, 3);
  }
}
const wave = (x = cols * 0.3, y = rows * 0.4) => { if (!RM) waves.push({ x, y, t: performance.now() / 1000 }); };

function frame(t) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  waves = waves.filter((w) => t - w.t < 3.6);
  const sig = 5.5, paths = COL.map(() => new Path2D());
  const idle = RM ? 0 : 1, wa = wake.a * (RM ? 0 : 1);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    let f = idle * 0.1 * (0.5 + 0.5 * Math.sin(t * 0.9 - (i + j) * 0.2));
    if (wa > 0.01) { const d2 = (i - wake.x) ** 2 + (j - wake.y) ** 2; if (d2 < 900) f += wa * 0.95 * Math.exp(-d2 / (2 * sig * sig)); }
    for (const w of waves) {
      const a = t - w.t, d = Math.hypot(i - w.x, j - w.y), rad = 24 * a, z = (d - rad) / 3.4;
      if (z > -3 && z < 3) f += 0.95 * Math.exp(-a / 1.3) * Math.exp(-z * z);
    }
    const k = mask.get(j * cols + i) || 0, b = f > 0.45 ? 4 : f > 0.2 && !k ? 5 : k;
    const h = cs * 0.3 * (1 + 0.9 * Math.min(f, 1.2)), th = 0.785 + f * 0.55, dx = Math.cos(th) * h, dy = Math.sin(th) * h;
    const cx = (i + 0.5) * cs, cy = (j + 0.5) * cs, p = paths[b];
    p.moveTo(cx - dx, cy - dy); p.lineTo(cx + dx, cy + dy); p.moveTo(cx + dy, cy - dx); p.lineTo(cx - dy, cy + dx);
  }
  g.lineCap = 'round';
  paths.forEach((p, n) => { g.strokeStyle = COL[n]; g.lineWidth = cs * (n === 0 ? 0.15 : 0.19); g.stroke(p); });
  wake.a *= 0.97;
}
function point(e) { const [u, v] = ptr(e, cv); wake.x = u * cols; wake.y = v * rows; wake.a = 1; }
cv.addEventListener('pointermove', point);
cv.addEventListener('pointerdown', (e) => { point(e); wave(wake.x, wake.y); $('#hint').hidden = true; });
cv.addEventListener('pointerleave', () => { wake.a = 0; });
S.subs.add((k) => { if (!k.some((x) => ['sentence', 'addon', 'size'].includes(x))) return; build(); wave(cols * 0.35, rows * 0.35); if (RM) frame(0); });
new ResizeObserver(() => { build(); if (RM) frame(0); }).observe(cv);
document.fonts?.ready.then(() => { build(); if (RM) frame(0); });
new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); wave(cols * 0.5, rows * 0.5); } }, { threshold: 0.5 }).observe(cv);
if (!RM) loop(cv, (t) => frame(t));
