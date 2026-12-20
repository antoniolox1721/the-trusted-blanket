# Builds fonts/stitch.ttf + stitch.woff2 from the 5x7 stitch grid: the letterforms ARE the cross-stitch lettering.
import json, os
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
here = os.path.dirname(os.path.abspath(__file__))
g = json.load(open(os.path.join(here, 'glyphs.json')))
FONT, ACC, MARKS = g['FONT'], g['ACC'], g['MARKS']
CELL = 100
def cells_of(ch):
    if ch in ACC:
        base, mark = ACC[ch]; rows = FONT[base]
        cs = [(x, y) for y, r in enumerate(rows) for x, v in enumerate(r) if v == '#'] + [tuple(m) for m in MARKS[mark]]
        return cs, len(rows[0])
    rows = FONT[ch]
    return [(x, y) for y, r in enumerate(rows) for x, v in enumerate(r) if v == '#'], len(rows[0])
def draw(cs):
    pen = TTGlyphPen(None)
    for x, y in cs:
        x0, x1 = x * CELL, (x + 1) * CELL + 1            # +1 unit overlap hides seams between cells
        y1, y0 = (6 - y + 1) * CELL + 1, (6 - y) * CELL
        pen.moveTo((x0, y0)); pen.lineTo((x0, y1)); pen.lineTo((x1, y1)); pen.lineTo((x1, y0)); pen.closePath()
    return pen.glyph()
order, glyphs, adv, cmap = ['.notdef', 'space'], {}, {}, {}
glyphs['.notdef'] = draw([(x, y) for x in range(5) for y in range(7) if x in (0, 4) or y in (0, 6)]); adv['.notdef'] = 600
glyphs['space'] = TTGlyphPen(None).glyph(); adv['space'] = 300; cmap[32] = 'space'
for ch in list(FONT) + list(ACC):
    name = 'u%04X' % ord(ch); cs, w = cells_of(ch)
    order.append(name); glyphs[name] = draw(cs); adv[name] = (w + 1) * CELL; cmap[ord(ch)] = name
    if ch.isalpha() and ch.lower() != ch:                 # lowercase letters use the same stitched capitals
        cmap[ord(ch.lower())] = name
for a, b in {'’': "'", '‘': "'", '–': '-', '—': '-', '❤': '♥'}.items(): cmap[ord(a)] = cmap[ord(b)]
cmap[0xA0] = 'space'
fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap)
fb.setupGlyf(glyphs); fb.setupHorizontalMetrics({n: (adv[n], 0) for n in order})
fb.setupHorizontalHeader(ascent=950, descent=-300)
fb.setupNameTable({'familyName': 'Stitch', 'styleName': 'Regular'})
fb.setupOS2(sTypoAscender=950, sTypoDescender=-300, usWinAscent=950, usWinDescent=300, sxHeight=700, sCapHeight=700)
fb.setupPost()
out = os.path.join(here, 'fonts'); fb.font.save(os.path.join(out, 'stitch.ttf'))
fb.font.flavor = 'woff2'; fb.font.save(os.path.join(out, 'stitch.woff2'))
print('ok', len(order), 'glyphs')
