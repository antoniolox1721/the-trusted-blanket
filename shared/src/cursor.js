import { needle, cross } from './thread.js';
import { RM } from './common.js';

/** The pointer becomes a needle everywhere on the page. Its thread is a real hanging chain: it swings when you move and is dragged when you scroll. */
export function needleCursor({ color = '#B8924A' } = {}) {
  if (!matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), root = document.documentElement;
  cv.setAttribute('aria-hidden', 'true'); cv.className = 'needle-cursor';
  Object.assign(cv.style, { position: 'fixed', left: 0, top: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 2147483000 });
  document.body.append(cv);
  const N = 18, SEG = 6, L = 50;
  let W = 0, H = 0, dpr = 1, mx = -99, my = -99, vx = 0, shown = 0, want = 0, press = 0, hover = 0, hoverT = 0, raf = 0, idle = 0, lastT = 0, started = false;
  const pts = Array.from({ length: N }, () => ({ x: 0, y: 0, px: 0, py: 0 })), marks = [];

  const size = () => { dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); };
  size(); addEventListener('resize', size);

  const wake = () => { idle = 0; if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); } };
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const t = e.target, own = t.closest && t.closest('input,textarea,select,[contenteditable],#big');
    vx += (e.clientX - mx) * 0.6; mx = e.clientX; my = e.clientY;
    want = own ? 0 : 1; hoverT = !own && t.closest && t.closest('a,button,[role=radio],[role=slider],label,.slide') ? 1 : 0;
    if (!started) { started = true; root.classList.add('needle'); }
    wake();
  }, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !want || RM) return; press = 1;
    marks.push({ x: e.clientX, y: e.clientY, t: performance.now() }); wake();
  });
  document.documentElement.addEventListener('mouseleave', () => { want = 0; wake(); });
  let lastY = scrollY;
  addEventListener('scroll', () => { // the thread is dragged through the cloth as the page moves
    const dy = scrollY - lastY; lastY = scrollY;
    if (!RM) for (let i = 1; i < N; i++) pts[i].py = pts[i].y + dy * 0.4 * (i / N + 0.3);
    wake();
  }, { passive: true });

  function strokeThread() {
    g.lineCap = 'round'; g.lineJoin = 'round';
    const path = () => { g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < N - 1; i++) g.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2); g.lineTo(pts[N - 1].x, pts[N - 1].y); };
    g.save(); g.translate(1.5, 2.2); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3; path(); g.stroke(); g.restore();
    g.strokeStyle = '#6b5326'; g.lineWidth = 3.2; path(); g.stroke();
    g.strokeStyle = color; g.lineWidth = 2.2; path(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 0.7; g.save(); g.translate(-0.4, -0.5); path(); g.stroke(); g.restore();
  }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000)), k = dt * 60; lastT = now;
    shown += (want - shown) * Math.min(1, dt * 14); press = Math.max(0, press - dt * 5); hover += (hoverT - hover) * Math.min(1, dt * 12); vx *= Math.exp(-dt * 9);
    const a = -0.9 - hover * 0.2 + Math.max(-0.28, Math.min(0.28, vx * 0.004)), dip = Math.sin(press * Math.PI) * 8; // press = the needle pokes in
    const ux = Math.cos(a), uy = Math.sin(a), tx = mx - ux * dip * 0.5 * 0, ty = my - uy * dip * 0.5 * 0;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    for (let i = marks.length - 1; i >= 0; i--) { // a tiny cross-stitch is left where you click, then fades
      const m = marks[i], age = (now - m.t) / 1000;
      if (age > 1) { marks.splice(i, 1); continue; }
      g.globalAlpha = (1 - age) * 0.9; cross(g, m.x - 7, m.y - 7, 14, color); g.globalAlpha = 1;
    }
    let energy = 0;
    if (shown > 0.02) {
      const eyeX = tx + ux * L * 0.88, eyeY = ty + uy * L * 0.88;
      if (!pts[0].x && !pts[0].y) pts.forEach((p, i) => { p.x = p.px = eyeX; p.y = p.py = eyeY + i * SEG; });
      pts[0].x = pts[0].px = eyeX; pts[0].y = pts[0].py = eyeY;
      if (RM) for (let i = 1; i < N; i++) { pts[i].x = pts[i].px = eyeX; pts[i].y = pts[i].py = eyeY + i * SEG; }
      else {
        for (let i = 1; i < N; i++) { const p = pts[i], vxp = (p.x - p.px) * 0.965, vyp = (p.y - p.py) * 0.965; p.px = p.x; p.py = p.y; p.x += vxp; p.y += vyp + 0.5 * k; energy += Math.abs(vxp) + Math.abs(vyp); }
        for (let it = 0; it < 6; it++) for (let i = 1; i < N; i++) {
          const A = pts[i - 1], B = pts[i], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1, f = (d - SEG) / d;
          if (i === 1) { B.x -= dx * f; B.y -= dy * f; } else { A.x += dx * f * 0.5; A.y += dy * f * 0.5; B.x -= dx * f * 0.5; B.y -= dy * f * 0.5; }
        }
      }
      g.globalAlpha = shown; strokeThread();
      needle(g, tx, ty, L, color, 0, shown, false, a);
    }
    // keep drawing while anything is still moving, then rest
    idle = energy > 0.4 || press > 0 || marks.length || Math.abs(shown - want) > 0.02 || Math.abs(vx) > 0.3 ? 0 : idle + dt;
    raf = idle > 0.4 ? 0 : requestAnimationFrame(frame);
  }
}
