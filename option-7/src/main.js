import { initCommon, $, $$, RM, loop, clamp } from '../../shared/src/common.js';
import { stitchHeadings } from '../../option-6/src/headings.js';
import { pageThread } from '../../option-6/src/trail.js';
import { initCloth } from '../../option-6/src/cloth.js';
import { needleCursor } from '../../shared/src/cursor.js';

initCommon({ headings: false, theme: { black: '#EFE2BC', cream: '#E9D9AE', thread: '#B8924A' } });
stitchHeadings(); pageThread(); initCloth(); needleCursor({ color: '#B8924A' });

// the patches hang from the thread: scrolling or dragging the line makes them swing like pendulums, and they sway a little on their own
if (!RM) {
  const track = $('.track'), slides = $$('.slide'), a = slides.map(() => 0), w = slides.map(() => 0);
  let lastX = track.scrollLeft, v = 0;
  loop(track, (t, dt) => {
    const x = track.scrollLeft, nv = (x - lastX) / Math.max(dt, 0.001), acc = (nv - v) / Math.max(dt, 0.001); lastX = x; v += (nv - v) * 0.3;
    slides.forEach((s, i) => {
      const k = 55 + i * 7; // each patch hangs a little differently
      w[i] += (-k * a[i] - 4.5 * w[i] + clamp(acc * 0.03, -400, 400)) * dt; a[i] = clamp(a[i] + w[i] * dt, -11, 11);
      s.style.rotate = (a[i] + 0.7 * Math.sin(t * 0.9 + i * 1.9)).toFixed(2) + 'deg';
    });
  });
}
