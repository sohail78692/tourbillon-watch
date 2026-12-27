// node build.mjs  ->  dist/ (the website) and tourbillon-watch.html (one file that opens with a double-click)
import { build } from 'esbuild'; import { createHash } from 'crypto'; import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
const pack = async (entry, define) => (await build({ entryPoints: [entry], bundle: true, format: 'esm', target: 'es2022', minify: true, write: false, legalComments: 'none', define })).outputFiles[0].text;
const engine = await pack('watch/js/engine.js'), name = `engine-${createHash('sha256').update(engine).digest('hex').slice(0, 8)}.js`;
const page = await pack('watch/js/main.js', { ENGINE: JSON.stringify(name) }), safe = js => js.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--');
const html = readFileSync('watch/index.html', 'utf8').replace(/^\s+/gm, ''), tag = '<script type="module" src="js/main.js"></script>', put = (h, a, b) => { if (!h.includes(a)) throw Error('missing ' + a); return h.replaceAll(a, () => b); };

rmSync('dist', { recursive: true, force: true }); mkdirSync('dist'); cpSync('watch/fonts', 'dist/fonts', { recursive: true }); cpSync('watch/static', 'dist', { recursive: true });
writeFileSync(`dist/${name}`, engine); writeFileSync('dist/index.html', put(html, tag, `<script type="module">${safe(page)}</script>`));

let one = put(html, tag, `<script type="text/plain" id="engine">${safe(engine)}</script><script type="module">${safe(page)}</script>`).replace(/<!--site-->[\s\S]*?<!--\/site-->/, '')
  .replace(/<link rel="preload"[^>]*data-face/, '<link rel="x-face" data-face').replace(/<link rel="preload"[^>]*>/, ''); // nothing to preload: the fonts travel inside
for (const f of ['marcellus', 'instrument-sans']) one = put(one, `fonts/${f}.woff2`, 'data:font/woff2;base64,' + readFileSync(`watch/fonts/${f}.woff2`, 'base64'));
writeFileSync('tourbillon-watch.html', one); for (const [n, s] of [['page', page], ['engine', engine], ['one file', one]]) console.log(n, (s.length / 1024).toFixed(0) + ' KB');
