import { $, clamp, RM } from '../../shared/src/common.js';

/** A running stitch sews itself down the left edge as you scroll; the needle leads and the loose thread sways with your speed. */
export function pageThread() {
  const svg = $('.thread'), guide = $('.guide', svg), paths = ['.t-shadow', '.t-body', '.t-hi'].map((s) => $(s, svg));
  const nd = $('.needle', svg), tail = $('.tail', svg), knot = $('.knot', svg);
  let docH = 1, len = 1, segs = [], starts = [], shown = -1, sway = 0, aim = 0, lastY = scrollY, raf = 0;

  function trace() {
    const narrow = innerWidth < 640, w = narrow ? 20 : 28, amp = narrow ? 4.5 : 10, cx = w / 2;
    svg.style.display = 'none'; docH = document.documentElement.scrollHeight; svg.style.display = ''; // measure without the thread itself holding the page open
    svg.setAttribute('width', w); svg.setAttribute('height', docH); svg.setAttribute('viewBox', `0 0 ${w} ${docH}`);
    let d = `M${cx} 0`;
    const n = Math.max(1, Math.round(docH / 170)), h = docH / n; // whole waves, so the thread ends exactly at the footer
    for (let k = 0; k < n; k++) { const y = k * h; d += ` C ${cx + (k % 2 ? -amp : amp)} ${y + h * 0.32}, ${cx + (k % 2 ? amp : -amp)} ${y + h * 0.68}, ${cx} ${y + h}`; }
    guide.setAttribute('d', d); len = guide.getTotalLength(); segs = []; starts = [];
    for (let s = 0; s < len; s += 22) {
      const p = guide.getPointAtLength(s), q = guide.getPointAtLength(Math.min(len, s + 13));
      segs.push(`M${p.x.toFixed(1)} ${p.y.toFixed(1)}L${q.x.toFixed(1)} ${q.y.toFixed(1)}`); starts.push(s);
    }
    shown = -1; update();
  }
  function update() {
    const p = clamp((scrollY + innerHeight * 0.55) / docH), at = len * p;
    let lo = 0, hi = starts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (starts[m] <= at) lo = m + 1; else hi = m; }
    if (lo !== shown) { shown = lo; const d = segs.slice(0, lo).join(''); paths.forEach((el) => el.setAttribute('d', d)); }
    const a = guide.getPointAtLength(at), b = guide.getPointAtLength(Math.min(len, at + 4)), end = guide.getPointAtLength(len);
    nd.setAttribute('transform', `translate(${a.x} ${a.y}) rotate(${Math.atan2(b.y - a.y, b.x - a.x) * 57.3 - 90})`);
    tail.setAttribute('d', `M0 -28 C ${sway * 0.1} -46, ${sway * 0.7} -62, ${sway} -82`);
    const tied = p > 0.992; knot.setAttribute('cx', end.x); knot.setAttribute('cy', end.y - 8); knot.style.opacity = tied ? 1 : 0; nd.style.opacity = tied ? 0 : 1;
  }
  function settle() { // the tail trails behind fast scrolling and swings back
    sway += (aim - sway) * 0.22; aim *= 0.8; update();
    raf = Math.abs(sway) > 0.15 || Math.abs(aim) > 0.15 ? requestAnimationFrame(settle) : 0;
  }
  addEventListener('scroll', () => {
    const v = scrollY - lastY; lastY = scrollY;
    if (!RM) { aim = clamp(-v * 1.4, -26, 26); if (!raf) raf = requestAnimationFrame(settle); } else update();
    if (!RM) update();
  }, { passive: true });
  new ResizeObserver(trace).observe(document.body); trace();
}
