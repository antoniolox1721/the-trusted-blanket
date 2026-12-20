import { lineCells, norm } from '../../shared/src/font.js';
import { cross, needle } from '../../shared/src/thread.js';
import { $$, RM, css } from '../../shared/src/common.js';

/** Every cross-stitched heading is sewn in front of you: a needle walks the letters and leaves thread behind. */
export function stitchHeadings() { $$('canvas.stitch').forEach(make); }

function make(cv) {
  const lines = cv.dataset.text.split('|').map((t) => lineCells(norm(t))), gap = +cv.dataset.gap || 2;
  const cells = []; lines.forEach((l, li) => l.cells.forEach(([x, y]) => cells.push([x, y + 2 + li * (7 + gap)])));
  const maxW = Math.max(...lines.map((l) => l.w)), textRows = lines.length * 7 + (lines.length - 1) * gap + 3;
  const g = cv.getContext('2d'), fixed = document.createElement('canvas'), fg = fixed.getContext('2d');
  let c, dpr, padT, col, drawn = 0, state = 'idle', t0 = 0, last = 0, tip = null, leave = 0;

  const setup = () => {
    const w = cv.parentElement.clientWidth || 400; dpr = Math.min(devicePixelRatio || 1, 2);
    c = Math.min(w / (maxW + 4), 18); padT = c * 4.4;
    const h = textRows * c + padT;
    cv.width = fixed.width = Math.round(w * dpr); cv.height = fixed.height = Math.round(h * dpr);
    cv.style.height = h + 'px'; cv.style.marginTop = -padT + 'px';
    g.setTransform(dpr, 0, 0, dpr, 0, 0); fg.setTransform(dpr, 0, 0, dpr, 0, 0);
    col = css(cv, '--stitch', '#C9AD7A'); drawn = 0;
  };
  const flush = () => { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(fixed, 0, 0); g.restore(); };
  const finish = () => { fg.clearRect(0, 0, cv.width / dpr, cv.height / dpr); for (const [x, y] of cells) cross(fg, x * c, padT + y * c, c, col); drawn = cells.length; flush(); state = 'done'; };

  function frame(now) {
    if (state === 'done') return;
    try { step(now); } catch (err) { console.error(err); finish(); } // a title must never stay blank
  }
  function step(now) {
    const n = cells.length, T = Math.min(26, Math.max(5, 1700 / n)), dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; // rAF timestamps can predate t0 by a hair
    const P = Math.max(0, Math.min(n, (now - t0) / T)), i = Math.floor(P), f = P - i, L = c * 5;
    while (drawn < i) { const [x, y] = cells[drawn++]; cross(fg, x * c, padT + y * c, c, col); }
    flush();
    let target = null;
    if (i < n) { const [x, y] = cells[i]; target = cross(g, x * c, padT + y * c, c, col, Math.min(1, f * 2), Math.max(0, f * 2 - 1)); }
    if (target) { tip = tip ? [tip[0] + (target[0] - tip[0]) * (1 - Math.exp(-dt * 38)), tip[1] + (target[1] - tip[1]) * (1 - Math.exp(-dt * 38))] : target; needle(g, tip[0], tip[1], L, col, 0, 1); }
    else if (tip) { // the last stitch is in: the needle lifts away
      leave += dt / 0.5; const e = Math.min(1, leave), k = e * e;
      if (e < 1) needle(g, tip[0] + L * 0.9 * k, tip[1] - L * 1.6 * k, L, col, 0, 1 - e);
    }
    if (i >= n && leave >= 1) { finish(); return; }
    requestAnimationFrame(frame);
  }
  const start = () => {
    if (state !== 'idle') return; if (RM) { finish(); return; }
    state = 'run'; t0 = last = performance.now(); requestAnimationFrame(frame);
    setTimeout(() => { if (state !== 'done') finish(); }, Math.min(26, Math.max(5, 1700 / cells.length)) * cells.length + 2500); // backstop: timers still fire when rAF is throttled
  };

  setup();
  new ResizeObserver(() => { const was = state; setup(); if (was === 'done') finish(); }).observe(cv.parentElement);
  if ('onView' in cv.dataset) new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); start(); } }, { threshold: 0.15 }).observe(cv);
  else setTimeout(start, 350);
}
