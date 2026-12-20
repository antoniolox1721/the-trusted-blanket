// 5x7 pixel face used for every cross-stitched / felt letter on the site.
const g = (s) => s.split('/');
export const FONT = {
  A: g('.###./#...#/#...#/#####/#...#/#...#/#...#'), B: g('####./#...#/#...#/####./#...#/#...#/####.'),
  C: g('.####/#..../#..../#..../#..../#..../.####'), D: g('####./#...#/#...#/#...#/#...#/#...#/####.'),
  E: g('#####/#..../#..../####./#..../#..../#####'), F: g('#####/#..../#..../####./#..../#..../#....'),
  G: g('.####/#..../#..../#.###/#...#/#...#/.###.'), H: g('#...#/#...#/#...#/#####/#...#/#...#/#...#'),
  I: g('#####/..#../..#../..#../..#../..#../#####'), J: g('..###/...#./...#./...#./...#./#..#./.##..'),
  K: g('#...#/#..#./#.#../##.../#.#../#..#./#...#'), L: g('#..../#..../#..../#..../#..../#..../#####'),
  M: g('#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#'), N: g('#...#/##..#/#.#.#/#..##/#...#/#...#/#...#'),
  O: g('.###./#...#/#...#/#...#/#...#/#...#/.###.'), P: g('####./#...#/#...#/####./#..../#..../#....'),
  Q: g('.###./#...#/#...#/#...#/#.#.#/#..#./.##.#'), R: g('####./#...#/#...#/####./#.#../#..#./#...#'),
  S: g('.####/#..../#..../.###./....#/....#/####.'), T: g('#####/..#../..#../..#../..#../..#../..#..'),
  U: g('#...#/#...#/#...#/#...#/#...#/#...#/.###.'), V: g('#...#/#...#/#...#/#...#/#...#/.#.#./..#..'),
  W: g('#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#'), X: g('#...#/#...#/.#.#./..#../.#.#./#...#/#...#'),
  Y: g('#...#/#...#/.#.#./..#../..#../..#../..#..'), Z: g('#####/....#/...#./..#../.#.../#..../#####'),
  0: g('.###./#...#/#..##/#.#.#/##..#/#...#/.###.'), 1: g('..#../.##../..#../..#../..#../..#../.###.'),
  2: g('.###./#...#/....#/...#./..#../.#.../#####'), 3: g('####./....#/....#/.###./....#/....#/####.'),
  4: g('#...#/#...#/#...#/#####/....#/....#/....#'), 5: g('#####/#..../####./....#/....#/#...#/.###.'),
  6: g('.###./#..../#..../####./#...#/#...#/.###.'), 7: g('#####/....#/...#./..#../.#.../.#.../.#...'),
  8: g('.###./#...#/#...#/.###./#...#/#...#/.###.'), 9: g('.###./#...#/#...#/.####/....#/....#/.###.'),
  '.': ['..', '..', '..', '..', '..', '##', '##'], ',': ['..', '..', '..', '..', '.#', '.#', '#.'],
  '!': ['#', '#', '#', '#', '#', '.', '#'], '?': g('.###./#...#/....#/...#./..#../...../..#..'),
  "'": ['#', '#', '.', '.', '.', '.', '.'], '-': g('.../.../.../###/.../.../...'),
  ':': ['.', '#', '.', '.', '.', '#', '.'], '♥': g('.#.#./#####/#####/#####/.###./..#../.....'),
};
export const MARKS = {
  acute: [[3, -2], [2, -1]], grave: [[1, -2], [2, -1]], circ: [[2, -2], [1, -1], [3, -1]],
  tilde: [[1, -1], [2, -2], [3, -2], [4, -1]], diaer: [[1, -1], [3, -1]], cedil: [[2, 7], [1, 8]],
};
export const ACC = {
  Á: ['A', 'acute'], À: ['A', 'grave'], Â: ['A', 'circ'], Ã: ['A', 'tilde'], É: ['E', 'acute'], È: ['E', 'grave'], Ê: ['E', 'circ'],
  Í: ['I', 'acute'], Ó: ['O', 'acute'], Ò: ['O', 'grave'], Ô: ['O', 'circ'], Õ: ['O', 'tilde'], Ú: ['U', 'acute'], Ü: ['U', 'diaer'], Ç: ['C', 'cedil'],
};
const ALIAS = { '’': "'", '‘': "'", '❤': '♥', '–': '-', '—': '-' };

export const norm = (s) =>
  [...s.toUpperCase()].map((c) => (ALIAS[c] || c)).map((c) => (FONT[c] || ACC[c] || c === ' ' ? c : c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))).join('');

/** One line of text -> cells [[x,y],…] in cell units, plus width in cells. */
export function lineCells(line) {
  let x = 0;
  const cells = [];
  for (const ch of line) {
    if (ch === ' ') { x += 3; continue; }
    const acc = ACC[ch], gl = FONT[acc ? acc[0] : ch];
    if (!gl) continue;
    const w = gl[0].length;
    gl.forEach((row, y) => { for (let i = 0; i < w; i++) if (row[i] === '#') cells.push([x + i, y]); });
    if (acc) MARKS[acc[1]].forEach(([mx, my]) => cells.push([x + mx, my]));
    x += w + 1;
  }
  cells.sort((a, b) => a[0] - b[0]);
  return { cells, w: Math.max(0, x - 1) };
}

/** Greedy word wrap on character count; long words are split. */
export function wrap(text, max = 9, maxLines = 5) {
  const words = norm(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (let w of words) {
    while (w.length > max) {
      if (cur) { lines.push(cur); cur = ''; }
      lines.push(w.slice(0, max)); w = w.slice(max);
    }
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= max) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

/** Draw cells as cross-stitches. hctx (optional) gets the same strokes in white for a bump map. */
export function stitchCells(ctx, cells, ox, oy, c, o = {}) {
  const { color = '#C9AD7A', edge = 'rgba(96,70,28,.55)', shadow = false, hctx = null, hv = '#fff' } = o;
  const pass = (cx, col, lw) => {
    cx.beginPath();
    for (const [x, y] of cells) {
      const px = ox + x * c, py = oy + y * c, a = c * 0.13, b = c * 0.87;
      cx.moveTo(px + a, py + a); cx.lineTo(px + b, py + b);
      cx.moveTo(px + b, py + a); cx.lineTo(px + a, py + b);
    }
    cx.strokeStyle = col; cx.lineWidth = lw; cx.lineCap = 'round'; cx.stroke();
  };
  ctx.save();
  if (shadow) { ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = c * 0.35; ctx.shadowOffsetX = c * 0.1; ctx.shadowOffsetY = c * 0.22; }
  pass(ctx, edge, c * 0.42);
  ctx.restore();
  pass(ctx, color, c * 0.27);
  if (hctx) pass(hctx, hv, c * 0.3);
}
