// Real-looking thread: a shadow, a dark edge, the body colour and a highlight, so a stroke reads as twisted floss lying on cloth.
const cache = new Map();
export function tone(hex) {
  let t = cache.get(hex);
  if (!t) {
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const mix = (k, to) => `rgb(${Math.round(r + (to - r) * k)},${Math.round(g + (to - g) * k)},${Math.round(b + (to - b) * k)})`;
    t = { dark: mix(0.45, 0), light: mix(0.55, 255) }; cache.set(hex, t);
  }
  return t;
}
export function thread(g, x1, y1, x2, y2, w, col) {
  const t = tone(col); g.lineCap = 'round';
  const seg = (dx, dy, wd, c) => { g.strokeStyle = c; g.lineWidth = wd; g.beginPath(); g.moveTo(x1 + dx, y1 + dy); g.lineTo(x2 + dx, y2 + dy); g.stroke(); };
  seg(w * 0.16, w * 0.32, w * 1.15, 'rgba(0,0,0,.32)');
  seg(0, 0, w * 1.1, t.dark); seg(0, 0, w * 0.78, col); seg(-w * 0.1, -w * 0.13, w * 0.2, t.light);
}
export function holes(g, pts, r) { g.fillStyle = 'rgba(0,0,0,.42)'; for (const [x, y] of pts) { g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); } }
/** One cross-stitch in the cell at (x,y) of size c. k1/k2 = how far each diagonal has been pulled through. Returns the needle tip. */
export function cross(g, x, y, c, col, k1 = 1, k2 = 1) {
  const m = c * 0.16, w = c * 0.22, A = [x + m, y + m], B = [x + c - m, y + c - m], C = [x + c - m, y + m], D = [x + m, y + c - m];
  holes(g, [A, B, C, D], w * 0.42);
  const pt = (P, Q, k) => [P[0] + (Q[0] - P[0]) * k, P[1] + (Q[1] - P[1]) * k];
  if (k1 > 0) { const e = pt(A, B, k1); thread(g, A[0], A[1], e[0], e[1], w, col); }
  if (k2 > 0) { const e = pt(C, D, k2); thread(g, C[0], C[1], e[0], e[1], w, col); return e; }
  return pt(A, B, k1);
}
/** Steel needle, tip at (x,y), eye up and to the right (angle a, radians). Returns the eye position so a thread can hang from it. */
export function needle(g, x, y, L, col, sway = 0, alpha = 1, tail = true, a = -0.9) {
  const ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux, wm = L * 0.04;
  const P = (t, s) => [x + ux * L * t + nx * s, y + uy * L * t + ny * s];
  const outline = (ox, oy) => { // pointed tip, straight shank, rounded head
    const pt = (t, s) => { const p = P(t, s); return [p[0] + ox, p[1] + oy]; };
    g.beginPath(); g.moveTo(...pt(0, 0)); g.quadraticCurveTo(...pt(0.12, wm * 0.3), ...pt(0.27, wm));
    g.lineTo(...pt(0.96, wm)); g.quadraticCurveTo(...pt(1.05, 0), ...pt(0.96, -wm));
    g.lineTo(...pt(0.27, -wm)); g.quadraticCurveTo(...pt(0.12, -wm * 0.3), ...pt(0, 0)); g.closePath();
  };
  const eye = P(0.88, 0);
  g.save(); g.globalAlpha = alpha; g.lineCap = 'round';
  if (tail) { // loose end of thread, used where the needle isn't dragging a physical thread
    const qx = eye[0], qy = eye[1];
    g.strokeStyle = tone(col).dark; g.lineWidth = L * 0.06; g.beginPath(); g.moveTo(qx, qy); g.bezierCurveTo(qx + L * 0.02 + sway * 0.1, qy - L * 0.6, qx + L * 0.2 + sway * 0.7, qy - L * 1.1, qx + L * 0.55 + sway, qy - L * 1.5); g.stroke();
    g.strokeStyle = col; g.lineWidth = L * 0.04; g.stroke();
  }
  g.fillStyle = 'rgba(0,0,0,.26)'; outline(L * 0.05, L * 0.09); g.fill();
  const m = P(0.55, 0), gr = g.createLinearGradient(m[0] - nx * wm, m[1] - ny * wm, m[0] + nx * wm, m[1] + ny * wm);
  gr.addColorStop(0, '#6f797d'); gr.addColorStop(0.32, '#f6f9f9'); gr.addColorStop(0.62, '#c0c8ca'); gr.addColorStop(1, '#5d676b');
  g.fillStyle = gr; outline(0, 0); g.fill(); g.strokeStyle = 'rgba(40,48,50,.55)'; g.lineWidth = Math.max(0.6, L * 0.008); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = Math.max(0.7, L * 0.01); g.beginPath(); g.moveTo(...P(0.3, -wm * 0.38)); g.lineTo(...P(0.8, -wm * 0.38)); g.stroke();
  g.fillStyle = '#323a3c'; g.beginPath(); g.ellipse(eye[0], eye[1], L * 0.055, wm * 0.42, a, 0, 6.3); g.fill();
  g.strokeStyle = col; g.lineWidth = Math.max(1.2, L * 0.032); g.beginPath(); g.moveTo(...P(0.84, 0)); g.lineTo(...P(0.925, 0)); g.stroke(); // the thread through the eye
  g.restore(); return eye;
}
