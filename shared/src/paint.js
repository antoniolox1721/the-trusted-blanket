import { wrap, lineCells, stitchCells, norm } from './font.js';

export const THEME = { felt: '#2B7A74', black: '#0E1514', tan: '#C9AD7A', cream: '#E2D1AE', thread: '#2A6F6A' };
const SIZE_K = { s: 1, m: 0.85, l: 0.7 };
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

let grain;
function grainPattern(ctx) {
  if (!grain) {
    grain = mk(256, 256);
    const g = grain.getContext('2d'), d = g.createImageData(256, 256);
    let s = 7;
    for (let i = 0; i < d.data.length; i += 4) {
      s = (s * 16807) % 2147483647;
      const v = 60 + ((s / 2147483647) * 150) | 0;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  }
  return ctx.createPattern(grain, 'repeat');
}

/** Paints the blanket's colour layer and height layer for any W x H. */
export class Paint {
  constructor(W, H, theme = {}) {
    this.W = W; this.H = H; this.t = { ...THEME, ...theme };
    this.col = mk(W, H); this.hgt = mk(W, H);
    const o = theme.readback ? { willReadFrequently: true } : undefined;
    this.c = this.col.getContext('2d', o); this.h = this.hgt.getContext('2d', o);
    this.geo = null;
  }

  layout(S) {
    const { W, H } = this, m = Math.min(W, H), portrait = H > W * 1.05;
    const lc = wrap(S.sentence || ' ').map(lineCells);
    const maxC = Math.max(10, ...lc.map((l) => l.w));
    const cs = Math.min(((portrait ? 0.78 : 0.34) * W) / maxC * SIZE_K[S.size], W * 0.024);
    const rows = lc.length, bw = maxC * cs, bh = (rows * 7 + (rows - 1) * 2) * cs;
    const ps = S.pos.sentence || (portrait ? [0.5, 0.07] : [0.9, 0.12]);
    const sentence = { lc, cs, x: ps[0] * (W - bw), y: ps[1] * (H - bh), w: bw, h: bh };

    const bl = (portrait ? ['THE TRUSTED', 'BLANKET'] : ['THE TRUSTED BLANKET']).map(lineCells);
    const bmax = Math.max(...bl.map((l) => l.w)), bcs = ((portrait ? 0.82 : 0.58) * W) / bmax;
    const brand = { lc: bl, cs: bcs, x: (portrait ? 0.09 : 0.07) * W, y: H * (portrait ? 0.8 : 0.86) - 7 * bcs };

    let addon = null;
    if (S.addon === 'heart') {
      const s = m * (portrait ? 0.24 : 0.19), p = S.pos.addon || (portrait ? [0.82, 0.5] : [0.1, 0.2]);
      addon = { type: 'heart', w: s, h: s, x: p[0] * (W - s), y: p[1] * (H - s) };
    } else if (S.addon === 'tag') {
      const w = portrait ? W * 0.58 : m * 0.62, h = w * 0.22, p = S.pos.addon || (portrait ? [0.5, 0.64] : [0.92, 0.76]);
      addon = { type: 'tag', w, h, x: p[0] * (W - w), y: p[1] * (H - h) };
    }
    return { m, portrait, sentence, brand, addon };
  }

  /** sp = how much of the sentence is stitched so far (0..1). Returns geometry + the last stitched cell. */
  draw(S, sp = 1) {
    const { W, H, c, h } = this, geo = this.layout(S), { m } = geo;
    this.geo = geo;
    c.fillStyle = this.t.felt; c.fillRect(0, 0, W, H);
    h.fillStyle = '#000'; h.fillRect(0, 0, W, H);

    if (S.addon === 'border') {
      const i = m * 0.045, d = m * 0.02;
      for (const [cx, col, lw] of [[c, this.t.tan, m * 0.005], [h, '#fff', m * 0.006]]) {
        cx.save(); cx.strokeStyle = col; cx.lineWidth = lw; cx.lineCap = 'round'; cx.setLineDash([d, d * 0.8]);
        cx.beginPath(); cx.roundRect ? cx.roundRect(i, i, W - 2 * i, H - 2 * i, m * 0.03) : cx.rect(i, i, W - 2 * i, H - 2 * i);
        cx.stroke(); cx.restore();
      }
    }

    // black felt sentence, letter by letter up to sp
    const s = geo.sentence, cells = [];
    s.lc.forEach((l, li) => l.cells.forEach(([x, y]) => cells.push([x, y + li * 9])));
    const n = Math.min(cells.length, Math.ceil(sp * cells.length));
    c.fillStyle = this.t.black; h.fillStyle = '#9a9a9a';
    for (let i = 0; i < n; i++) {
      const [x, y] = cells[i], px = s.x + x * s.cs - 0.4, py = s.y + y * s.cs - 0.4;
      c.fillRect(px, py, s.cs + 0.8, s.cs + 0.8); h.fillRect(px, py, s.cs + 0.8, s.cs + 0.8);
    }
    geo.last = n && n < cells.length ? { x: s.x + (cells[n - 1][0] + 0.5) * s.cs, y: s.y + (cells[n - 1][1] + 0.5) * s.cs } : null;
    geo.cells = cells.length;

    // hem: THE TRUSTED BLANKET in cross-stitch
    const b = geo.brand;
    b.lc.forEach((l, li) => stitchCells(c, l.cells.map(([x, y]) => [x, y + li * 9]), b.x, b.y, b.cs, { color: this.t.tan, hctx: h }));

    const a = geo.addon;
    if (a) {
      const r = m * 0.012;
      c.fillStyle = this.t.cream; h.fillStyle = '#7a7a7a';
      for (const cx of [c, h]) { cx.beginPath(); cx.roundRect ? cx.roundRect(a.x, a.y, a.w, a.h, r) : cx.rect(a.x, a.y, a.w, a.h); cx.fill(); }
      const ins = a.h * 0.09;
      for (const [cx, col] of [[c, this.t.thread], [h, '#fff']]) {
        cx.save(); cx.strokeStyle = col; cx.lineWidth = Math.max(1.5, a.h * 0.025); cx.setLineDash([a.h * 0.07, a.h * 0.05]);
        cx.strokeRect(a.x + ins, a.y + ins, a.w - 2 * ins, a.h - 2 * ins); cx.restore();
      }
      if (a.type === 'heart') {
        const hc = (a.w * 0.62) / 5, cells2 = [];
        FONT_HEART.forEach((row, y) => [...row].forEach((v, x) => v === '#' && cells2.push([x, y])));
        stitchCells(c, cells2, a.x + a.w / 2 - 2.5 * hc, a.y + a.h / 2 - 3 * hc, hc, { color: this.t.thread, edge: 'rgba(0,0,0,.28)', hctx: h });
      } else {
        const t = lineCells(norm('with love')), tc = (a.w * 0.8) / t.w;
        stitchCells(c, t.cells, a.x + (a.w - t.w * tc) / 2, a.y + (a.h - 7 * tc) / 2, tc, { color: this.t.thread, edge: 'rgba(0,0,0,.28)', hctx: h });
      }
    }

    // felt grain in the bump map
    h.save(); h.globalCompositeOperation = 'lighter'; h.globalAlpha = 0.16; h.fillStyle = grainPattern(h); h.fillRect(0, 0, W, H); h.restore();
    return geo;
  }

  hit(x, y) {
    const g = this.geo; if (!g) return null;
    const inb = (b) => b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    if (inb(g.addon)) return 'addon';
    if (inb(g.sentence)) return 'sentence';
    return null;
  }
}
const FONT_HEART = ['.#.#.', '#####', '#####', '#####', '.###.', '..#..', '.....'];
