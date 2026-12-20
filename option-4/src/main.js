import { initCommon, S, $, RM, clamp, fit, ptr, flatten, loop } from '../../shared/src/common.js';
import { Paint } from '../../shared/src/paint.js';

initCommon({ theme: { felt: '#2E8279' } });
const cv = $('#big'), g = cv.getContext('2d'), hint = $('#hint'), tog = $('#toggle'), base = document.createElement('canvas');
const css = (n) => getComputedStyle(document.body).getPropertyValue(n).trim();
let W, H, dpr, paint, x0, y0, Lc, hc, r0, rc, u = 0, ut = 0, touched = false, drag = false, dirty = true;
const INK = '#17302E';

function size() {
  ({ w: W, h: H, dpr } = fit(cv));
  const pad = W * 0.06; r0 = Math.min(H * 0.17, W * 0.085); rc = r0 * 0.22;
  x0 = pad; Lc = W - pad * 2 - r0 * 2; hc = H * (W < 700 ? 0.5 : 0.56); y0 = H * 0.2 + (H * 0.56 - hc) / 2;
  const pw = Math.round(Lc * dpr * 1.2), ph = Math.round(hc * dpr * 1.2);
  paint = new Paint(pw, ph, { felt: '#2E8279', black: '#122523' });
  base.width = pw; base.height = ph; bake(); dirty = true;
}
function bake() { if (!paint) return; paint.draw(S, 1); flatten(paint, base.getContext('2d')); dirty = true; }
const radius = (v) => Math.sqrt(rc * rc + (1 - v) * (r0 * r0 - rc * rc));

function spiral(cx, cy, rx, ry, turns = 3) {
  g.beginPath();
  for (let i = 0; i <= 60; i++) { const a = (i / 60) * turns * 6.283, k = 0.12 + 0.88 * (i / 60); const px = cx + Math.cos(a) * rx * k, py = cy + Math.sin(a) * ry * k; i ? g.lineTo(px, py) : g.moveTo(px, py); }
  g.stroke();
}
function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 4;
  const xe = x0 + u * Lc, r = radius(u), ry = r * 0.3;
  // ground shadow
  g.fillStyle = 'rgba(23,48,46,.16)'; g.beginPath(); g.ellipse((x0 + xe + 2 * r) / 2 + r * 0.2, y0 + hc + ry * 1.15, (xe + 2 * r - x0) / 2 + 12, ry * 0.9, 0, 0, 6.3); g.fill();
  // flat cloth, unrolled so far
  if (u > 0.002) {
    g.save(); g.beginPath(); g.rect(x0, y0, xe - x0 + 2, hc); g.clip();
    g.drawImage(base, x0, y0, Lc, hc);
    const sh = g.createLinearGradient(xe - 60, 0, xe + 4, 0); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.28)');
    g.fillStyle = sh; g.fillRect(xe - 60, y0, 64, hc); g.restore();
    g.beginPath(); g.moveTo(xe, y0); g.lineTo(x0, y0); g.lineTo(x0, y0 + hc); g.lineTo(xe, y0 + hc); g.stroke();
  }
  // the roll
  const felt = '#2E8279', body = g.createLinearGradient(xe, 0, xe + 2 * r, 0);
  body.addColorStop(0, '#2A7A72'); body.addColorStop(0.42, '#3C9A90'); body.addColorStop(1, '#1D5953');
  g.fillStyle = body; g.beginPath(); g.moveTo(xe, y0); g.lineTo(xe, y0 + hc); g.ellipse(xe + r, y0 + hc, r, ry, 0, Math.PI, 0, true); g.lineTo(xe + 2 * r, y0); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(23,48,46,.5)'; g.lineWidth = 2.5;
  for (const f of [0.34, 0.62]) { g.beginPath(); g.moveTo(xe + 2 * r * f, y0 + ry * 0.7); g.quadraticCurveTo(xe + 2 * r * f - r * 0.12, y0 + hc / 2, xe + 2 * r * f, y0 + hc + ry * 0.7); g.stroke(); }
  g.strokeStyle = INK; g.lineWidth = 4;
  g.fillStyle = '#4DB1A5'; g.beginPath(); g.ellipse(xe + r, y0, r, ry, 0, 0, 6.3); g.fill(); g.stroke();
  g.lineWidth = 2.5; spiral(xe + r, y0, r * 0.82, ry * 0.8);
  g.fillStyle = '#E6CF97'; g.font = `${Math.max(14, r * 0.34)}px Stitch`; g.textAlign = 'center';
  if (u < 0.5 && r > 40) { g.save(); g.beginPath(); g.rect(xe + 3, y0 + ry, 2 * r - 6, hc - ry); g.clip(); g.fillText('THE', xe + r, y0 + hc * 0.45); g.fillText('TRUSTED', xe + r, y0 + hc * 0.45 + r * 0.42); g.fillText('BLANKET', xe + r, y0 + hc * 0.45 + r * 0.84); g.restore(); }
  cv.setAttribute('aria-valuenow', Math.round(u * 100));
  tog.textContent = ut > 0.5 ? 'Roll up' : 'Unroll';
}
function frame(t, dt) {
  const k = 1 - Math.exp(-dt * (drag ? 22 : 7));
  if (Math.abs(ut - u) > 0.0004) { u += (ut - u) * k; dirty = true; } else if (u !== ut) { u = ut; dirty = true; }
  if (dirty) { draw(); dirty = false; }
}
const set = (v) => { ut = clamp(v); touched = true; hint.hidden = true; if (RM) { u = ut; dirty = true; draw(); } };
cv.addEventListener('pointerdown', (e) => { drag = true; cv.setPointerCapture(e.pointerId); move(e); });
const move = (e) => { if (!drag) return; const px = ptr(e, cv)[0] * W; set((px - x0 - r0 * 0.7) / Lc); };
cv.addEventListener('pointermove', move);
cv.addEventListener('pointerup', () => { drag = false; }); cv.addEventListener('pointercancel', () => { drag = false; });
cv.addEventListener('keydown', (e) => { const d = { ArrowRight: 0.1, ArrowUp: 0.1, ArrowLeft: -0.1, ArrowDown: -0.1 }[e.key]; if (d) { e.preventDefault(); set(ut + d); } if (e.key === 'Home') set(0); if (e.key === 'End') set(1); });
tog.addEventListener('click', () => set(ut > 0.5 ? 0 : 1));
S.subs.add((k) => { if (k.some((x) => ['sentence', 'addon', 'size'].includes(x))) { bake(); if (RM) draw(); } });
new ResizeObserver(() => { size(); if (RM) draw(); }).observe(cv);
document.fonts?.ready.then(() => { bake(); dirty = true; if (RM) draw(); });
// first time it scrolls into view the blanket rolls part-way out, to show it can
new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); setTimeout(() => { if (!touched) { ut = RM ? 0 : 0.4; if (RM) { u = ut; draw(); } } }, 400); } }, { threshold: 0.5 }).observe(cv);
loop(cv, frame);
