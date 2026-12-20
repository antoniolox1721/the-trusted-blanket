// Dumps the pixel glyphs (shared/src/font.js) as JSON for build-font.py.
import { FONT, ACC, MARKS } from './src/font.js';
import { writeFileSync } from 'fs';
writeFileSync(new URL('./glyphs.json', import.meta.url), JSON.stringify({ FONT, ACC, MARKS }));
console.log('glyphs', Object.keys(FONT).length, 'accented', Object.keys(ACC).length);
