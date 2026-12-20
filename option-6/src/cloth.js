import { S, $, $$, RM, clamp, fit, ptr, loop } from '../../shared/src/common.js';
import { FONT, lineCells, norm, wrap } from '../../shared/src/font.js';
import { cross, thread, holes, needle } from '../../shared/src/thread.js';

const COL = { sentence: '#F2E6C2', hem: '#C9AD7A', addon: '#E3B866' };

/** The big blanket: cloth on a grid. Your sentence and add-on are sewn by a needle; drag to stitch your own. */
export function initCloth() {
  const cv = $('#big'), g = cv.getContext('2d'), stage = $('#studio'), mk = () => document.createElement('canvas');
  const cloth = mk(), fixed = mk(), fg = fixed.getContext('2d');
  let W = 0, dpr = 1, cs = 10, cols = 0, rows = 0, thr = COL.sentence;
  let auto = new Map(), done = new Set(), queued = new Set(), queue = [], cur = null;
  let strokes = [], pops = [], mine = new Map(), stroke = null, last = null;
  let ptrP = null, down = false, tipS = null, na = 0, sway = 0, key = [2, 2], focusOn = false;

  // ---- what should be sewn, in cell units
  function compute() {
    const m = new Map(), narrow = W < 700, cvTop = cv.getBoundingClientRect().top, toCells = (px) => Math.ceil(px * dpr / cs);
    const pad = toCells($('.dock').offsetHeight + 30), top = toCells($('.tools').getBoundingClientRect().bottom - cvTop + 10); // keep the sewing clear of the controls
    const X = (i, j, c) => { if (i >= 1 && j >= 1 && i < cols - 1 && j < rows - 1) m.set('x' + i + ',' + j, { t: 'x', key: 'x' + i + ',' + j, i, j, c }); };
    const S1 = (x1, y1, x2, y2, c) => { const key = `s${x1},${y1},${x2},${y2}`; m.set(key, { t: 's', key, x1, y1, x2, y2, c }); };
    const text = (str, x, y, c, k = 1) => { const l = lineCells(norm(str)); for (const [cx, cy] of l.cells) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) X(x + cx * k + a, y + cy * k + b, c); return l.w * k; };
    const maxC = Math.max(4, Math.floor((cols - 6) / 6));
    const lines = wrap(S.sentence || ' ', Math.min(maxC, 10), Math.max(1, Math.floor((rows - pad - 12) / 9)));
    const sx = Math.round(cols * (narrow ? 0.08 : 0.07)), sy = Math.max(top, Math.round(rows * (narrow ? 0.16 : 0.12))) + 2;
    lines.forEach((ln, i) => text(ln, sx, sy + i * 9, COL.sentence));
    const fits = (t) => lineCells(t).w <= cols - 10, hem = fits('THE TRUSTED BLANKET') ? ['THE TRUSTED BLANKET'] : fits('THE TRUSTED') ? ['THE TRUSTED', 'BLANKET'] : ['THE', 'TRUSTED', 'BLANKET'];
    hem.forEach((ln, i) => text(ln, Math.round(cols * 0.07), rows - pad - (hem.length - i) * 9 + 2, COL.hem));
    if (S.addon === 'border') {
      const a = 2, b = cols - 3, c = 2, d = rows - 3, e = COL.addon;
      for (let i = a; i + 2 <= b; i += 4) S1(i + 0.5, c + 0.5, i + 2.5, c + 0.5, e);
      for (let j = c; j + 2 <= d; j += 4) S1(b + 0.5, j + 0.5, b + 0.5, j + 2.5, e);
      for (let i = b; i - 2 >= a; i -= 4) S1(i + 0.5, d + 0.5, i - 1.5, d + 0.5, e);
      for (let j = d; j - 2 >= c; j -= 4) S1(a + 0.5, j + 0.5, a + 0.5, j - 1.5, e);
    } else if (S.addon === 'heart') {
      const k = narrow ? 3 : 5, hx = Math.round(cols * (narrow ? 0.55 : 0.74)), hy = Math.round(rows * (narrow ? 0.4 : 0.2));
      FONT['♥'].forEach((row, y) => [...row].forEach((v, x) => { if (v === '#') for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) X(hx + x * k + a, hy + y * k + b, COL.addon); }));
    } else {
      const t = cols > 70 ? 'WITH LOVE' : 'LOVE', tw = lineCells(t).w, bw = tw + 8, bx = Math.round(cols * (narrow ? 0.1 : 0.62)), by = Math.round(rows * (narrow ? 0.5 : 0.56));
      for (let i = 0; i + 2 <= bw; i += 4) { S1(bx + i + 0.5, by + 0.5, bx + i + 2.5, by + 0.5, COL.addon); S1(bx + i + 0.5, by + 12.5, bx + i + 2.5, by + 12.5, COL.addon); }
      for (let j = 0; j + 2 <= 12; j += 4) { S1(bx + 0.5, by + j + 0.5, bx + 0.5, by + j + 2.5, COL.addon); S1(bx + bw - 0.5, by + j + 0.5, bx + bw - 0.5, by + j + 2.5, COL.addon); }
      text(t, bx + 4, by + 3, COL.addon);
    }
    return m;
  }
  function sync() { // keep what is already sewn, unpick what went away, queue what is new
    const next = compute(); let removed = false;
    for (const k of auto.keys()) if (!next.has(k)) { if (done.delete(k)) removed = true; }
    queue = queue.filter((u) => next.has(u.key)); queued = new Set(queue.map((u) => u.key));
    if (cur && !next.has(cur.u.key)) cur = null;
    for (const [k, u] of next) if (!done.has(k) && !queued.has(k) && !(cur && cur.u.key === k)) { queue.push(u); queued.add(k); }
    auto = next; if (removed) rebake();
  }
  const drawUnit = (c, u, k1 = 1, k2 = 1) => {
    if (u.t === 'x') return cross(c, u.i * cs, u.j * cs, cs, u.c, k1, k2);
    const x1 = u.x1 * cs, y1 = u.y1 * cs, x2 = u.x2 * cs, y2 = u.y2 * cs, ex = x1 + (x2 - x1) * k1, ey = y1 + (y2 - y1) * k1;
    holes(c, [[x1, y1], [x2, y2]], cs * 0.1); if (k1 > 0) thread(c, x1, y1, ex, ey, cs * 0.22, u.c); return [ex, ey];
  };
  function rebake() {
    fg.setTransform(1, 0, 0, 1, 0, 0); fg.clearRect(0, 0, fixed.width, fixed.height);
    for (const k of done) { const u = auto.get(k); if (u) drawUnit(fg, u); }
    for (const s of strokes) for (const u of s) drawUnit(fg, u);
  }
  function paintCloth() {
    const c = cloth.getContext('2d'), w = cloth.width, h = cloth.height;
    c.fillStyle = '#2B7A74'; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.028)'; for (let j = 0; j < rows; j++) for (let i = (j & 1); i < cols; i += 2) c.fillRect(i * cs, j * cs, cs, cs);
    c.fillStyle = 'rgba(0,0,0,.26)'; for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { c.beginPath(); c.arc(i * cs, j * cs, cs * 0.07, 0, 6.3); c.fill(); }
    const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.38)');
    c.fillStyle = v; c.fillRect(0, 0, w, h);
  }
  function layout() {
    ({ w: W, dpr } = fit(cv)); cloth.width = fixed.width = cv.width; cloth.height = fixed.height = cv.height;
    cs = { s: 15, m: 13, l: 11 }[S.size] * (W < 700 ? 0.55 : 1) * dpr;
    const c2 = Math.floor(cv.width / cs), r2 = Math.floor(cv.height / cs), same = c2 === cols && r2 === rows; cols = c2; rows = r2;
    paintCloth();
    if (!same) { done.clear(); queue = []; queued.clear(); cur = null; auto = new Map(); }
    rebake(); if (!same) sync();
  }

  // ---- the frame
  function frame(t, dt) {
    const T = Math.min(0.045, Math.max(0.006, 2.4 / (queue.length + 1)));
    let budget = RM ? 1e9 : dt;
    while (budget > 0 && (cur || queue.length)) {
      if (!cur) { cur = { u: queue.shift(), p: 0 }; queued.delete(cur.u.key); }
      const need = (1 - cur.p) * T;
      if (budget >= need) { budget -= need; drawUnit(fg, cur.u); done.add(cur.u.key); cur = null; } else { cur.p += budget / T; budget = 0; }
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(cloth, 0, 0); g.drawImage(fixed, 0, 0);
    const now = performance.now();
    for (let i = pops.length - 1; i >= 0; i--) {
      const u = pops[i], a = RM ? 1 : (now - u.born) / 150;
      if (a >= 1) { drawUnit(fg, u); drawUnit(g, u); pops.splice(i, 1); } else drawUnit(g, u, Math.min(1, a * 2), Math.max(0, a * 2 - 1));
    }
    let target = null, col = thr;
    if (cur) { col = cur.u.c; target = cur.u.t === 'x' ? drawUnit(g, cur.u, Math.min(1, cur.p * 2), Math.max(0, cur.p * 2 - 1)) : drawUnit(g, cur.u, cur.p, 0); }
    else if (ptrP) target = ptrP;
    na += ((target && !RM ? 1 : 0) - na) * (1 - Math.exp(-dt * 12));
    if (target) { const k = 1 - Math.exp(-dt * (cur ? 38 : 28)); const px = tipS ? tipS[0] : 0; tipS = tipS && na > 0.05 ? [tipS[0] + (target[0] - tipS[0]) * k, tipS[1] + (target[1] - tipS[1]) * k] : target.slice(); sway += ((-(tipS[0] - px) * 3) - sway) * 0.25; }
    const L = cs * 5.4; sway = clamp(sway, -L * 0.6, L * 0.6);
    if (focusOn) { g.strokeStyle = '#fff'; g.lineWidth = 2 * dpr; g.strokeRect(key[0] * cs + 1, key[1] * cs + 1, cs - 2, cs - 2); }
    if (na > 0.02 && tipS) needle(g, tipS[0], tipS[1], L, col, sway, na);
  }

  // ---- your own stitches
  const cellOf = (e) => { const [u, v] = ptr(e, cv); return [Math.floor(u * cols), Math.floor(v * rows)]; };
  function add(i, j) {
    if (i < 1 || j < 1 || i >= cols - 1 || j >= rows - 1) return;
    const k = i + ',' + j; if (mine.get(k) === thr) return;
    const u = { t: 'x', i, j, c: thr, key: 'u' + k, born: performance.now() }; stroke.push(u); mine.set(k, thr); pops.push(u); $('#hint').hidden = true;
  }
  function line(a, b) {
    let [x0, y0] = a; const [x1, y1] = b, dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (;;) { add(x0, y0); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  const px = (e) => { const [u, v] = ptr(e, cv); return [u * cv.width, v * cv.height]; };
  cv.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && stage.dataset.draw !== 'on') return;
    down = true; cv.setPointerCapture(e.pointerId); stroke = []; strokes.push(stroke); ptrP = px(e); last = cellOf(e); line(last, last);
  });
  cv.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || down) ptrP = px(e);
    if (down) { const c = cellOf(e); line(last, c); last = c; }
  });
  const up = () => { down = false; if (stroke && !stroke.length) strokes.pop(); stroke = null; last = null; };
  cv.addEventListener('pointerup', (e) => { up(); if (e.pointerType === 'touch') ptrP = null; });
  cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { if (!down) ptrP = null; });
  const remap = () => { mine.clear(); strokes.flat().forEach((u) => mine.set(u.i + ',' + u.j, u.c)); };
  $$('.sw').forEach((b) => {
    b.addEventListener('click', () => { thr = b.dataset.thread; $$('.sw').forEach((x) => x.setAttribute('aria-checked', x === b)); });
    b.setAttribute('aria-checked', b.dataset.thread === thr);
  });
  $('#undo').addEventListener('click', () => { const s = strokes.pop(); if (!s) return; pops = pops.filter((u) => !s.includes(u)); remap(); rebake(); });
  $('#clear').addEventListener('click', () => { strokes = []; pops = []; mine.clear(); rebake(); });
  $('#draw').addEventListener('click', (e) => { const on = stage.dataset.draw !== 'on'; if (on) stage.dataset.draw = 'on'; else delete stage.dataset.draw; e.currentTarget.setAttribute('aria-pressed', on); });
  cv.addEventListener('focus', () => { focusOn = cv.matches(':focus-visible'); }); cv.addEventListener('blur', () => { focusOn = false; });
  cv.addEventListener('keydown', (e) => {
    const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (d) { e.preventDefault(); key = [clamp(key[0] + d[0], 1, cols - 2), clamp(key[1] + d[1], 1, rows - 2)]; ptrP = [(key[0] + 0.5) * cs, (key[1] + 0.5) * cs]; }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); stroke = []; strokes.push(stroke); add(key[0], key[1]); stroke = null; }
  });

  S.subs.add((k) => { if (k.includes('size')) layout(); else if (k.some((x) => x === 'sentence' || x === 'addon')) sync(); });
  new ResizeObserver(layout).observe(cv);
  new ResizeObserver(() => { if (cols) sync(); }).observe($('.dock')); // the dock wraps once fonts load; re-place what sits above it
  loop(cv, frame);
}
