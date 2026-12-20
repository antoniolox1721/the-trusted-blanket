import { initCommon, S, $, RM, clamp, fit, ptr, loop } from '../../shared/src/common.js';
import { Paint } from '../../shared/src/paint.js';

initCommon({});
const cv = $('#big'), g = cv.getContext('2d');
let W, H, paint, cr, cg, cb, gx, gy, img, down = false, lastMove = -9;
const lamp = { x: 0.3, y: 0.45, tx: 0.3, ty: 0.45, r: 0.3, tr: 0.3 };
const motes = Array.from({ length: 44 }, (_, i) => ({ x: (i * 0.618) % 1, y: (i * 0.377) % 1, s: 0.6 + ((i * 7) % 10) / 9, v: 0.004 + ((i * 3) % 7) / 1800, p: i }));

function build() {
  const { w, h } = fit(cv, 1), k = Math.min(0.5, 760 / w);
  W = cv.width = Math.max(240, Math.round(w * k)); H = cv.height = Math.max(240, Math.round(h * k));
  paint = new Paint(W, H, { black: '#0A100F', readback: true }); img = g.createImageData(W, H);
  bake();
}
function bake() {
  if (!paint) return;
  paint.draw(S, 1);
  const col = paint.c.getImageData(0, 0, W, H).data, hd = paint.h.getImageData(0, 0, W, H).data, n = W * H;
  cr = new Uint8Array(n); cg = new Uint8Array(n); cb = new Uint8Array(n); gx = new Float32Array(n); gy = new Float32Array(n);
  const hz = (x, y) => hd[(clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)) * 4] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; cr[i] = col[i * 4]; cg[i] = col[i * 4 + 1]; cb[i] = col[i * 4 + 2];
    gx[i] = (hz(x + 1, y) - hz(x - 1, y)) * 3.2; gy[i] = (hz(x, y + 1) - hz(x, y - 1)) * 3.2;
  }
}
function frame(t, dt) {
  if (!RM && t - lastMove > 2.2) { lamp.tx = 0.5 + 0.34 * Math.sin(t * 0.33); lamp.ty = 0.5 + 0.22 * Math.sin(t * 0.47 + 1); }
  const k = 1 - Math.exp(-dt * 9);
  lamp.x += (lamp.tx - lamp.x) * k; lamp.y += (lamp.ty - lamp.y) * k; lamp.r += (lamp.tr - lamp.r) * k;
  const lx = lamp.x * W, ly = lamp.y * H, R = lamp.r * Math.max(W, H * 1.4), R2 = R * R, hz0 = R * 0.5, d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, o = i * 4, dx = lx - x, dy = ly - y, d2 = dx * dx + dy * dy;
    let l = 0.05;
    if (d2 < R2) {
      const q = 1 - Math.sqrt(d2) / R, att = q * q * (3 - 2 * q), inv = 1 / Math.sqrt(d2 + hz0 * hz0);
      const nl = (-gx[i] * dx * inv - gy[i] * dy * inv + hz0 * inv) / Math.sqrt(gx[i] * gx[i] + gy[i] * gy[i] + 1);
      l += att * (0.32 + 0.95 * Math.max(0, nl));
    }
    d[o] = Math.min(255, cr[i] * l * 1.06); d[o + 1] = Math.min(255, cg[i] * l * 0.96); d[o + 2] = Math.min(255, cb[i] * l * 0.8 + 2); d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  if (!RM) for (const m of motes) { // dust only shows inside the beam
    m.y -= m.v * dt * 3; m.x += Math.sin(t * 0.6 + m.p) * 0.0006; if (m.y < 0) m.y = 1;
    const dx = m.x * W - lx, dy = m.y * H - ly, q = 1 - Math.hypot(dx, dy) / R;
    if (q > 0) { g.fillStyle = `rgba(255,236,190,${(q * q * 0.9).toFixed(3)})`; g.beginPath(); g.arc(m.x * W, m.y * H, m.s * W / 900 + 0.6, 0, 6.3); g.fill(); }
  }
}
cv.addEventListener('pointermove', (e) => { const [u, v] = ptr(e, cv); lamp.tx = u; lamp.ty = v; lastMove = performance.now() / 1000; });
cv.addEventListener('pointerdown', () => { down = true; lamp.tr = 0.44; });
addEventListener('pointerup', () => { down = false; lamp.tr = 0.3; });
cv.addEventListener('pointerleave', () => { lamp.tr = 0.3; });
S.subs.add((k) => { if (k.some((x) => ['sentence', 'addon', 'size'].includes(x))) { bake(); if (RM) frame(0, 1); } });
new ResizeObserver(() => { build(); if (RM) frame(0, 1); }).observe(cv);
document.fonts?.ready.then(() => { bake(); if (RM) frame(0, 1); });
if (!RM) loop(cv, frame);
