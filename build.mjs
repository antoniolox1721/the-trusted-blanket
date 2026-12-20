// Assembles each option: template + option-N/{meta.json,blanket.html,decor.html} -> index.html, and bundles src/main.js -> app.js
// Run:  node options/build.mjs   (needs ~/tools/web-build with three + esbuild)
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'fs';
import { createRequire } from 'module';
import { homedir } from 'os';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
const here = dirname(fileURLToPath(import.meta.url));
const esbuild = createRequire(join(homedir(), 'tools/web-build/'))('esbuild');
const tpl = readFileSync(join(here, 'shared/template.html'), 'utf8');
const dirs = readdirSync(here).filter((d) => /^option-\d$/.test(d)).sort();
for (const d of dirs) {
  const n = d.slice(-1), meta = JSON.parse(readFileSync(join(here, d, 'meta.json'), 'utf8'));
  const read = (f) => (existsSync(join(here, d, f)) ? readFileSync(join(here, d, f), 'utf8') : '');
  const sw = dirs.map((x) => `<a href="../${x}/index.html"${x === d ? ' aria-current="page"' : ''} aria-label="Option ${x.slice(-1)}">${x.slice(-1)}</a>`).join('');
  const html = tpl.replace('{{NAME}}', meta.name).replace('{{THEME_COLOR}}', meta.themeColor).replace('{{BODY_CLASS}}', meta.bodyClass || '')
    .replace('{{DECOR}}', read('decor.html')).replace('{{BLANKET}}', read('blanket.html')).replace('{{SWITCH}}', sw);
  writeFileSync(join(here, d, 'index.html'), html);
  await esbuild.build({ entryPoints: [join(here, d, 'src/main.js')], bundle: true, minify: true, format: 'iife', target: 'es2020', outfile: join(here, d, 'app.js'), nodePaths: [join(homedir(), 'tools/web-build/node_modules')], logLevel: 'warning' });
  console.log('built', d, meta.name);
}
