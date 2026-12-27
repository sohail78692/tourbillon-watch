// node src/lighthouse.mjs [mobile|desktop ...]  ->  scores for dist/, or for LH_URL
import { createServer } from 'http'; import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'fs'; import { gzipSync } from 'zlib';
import lighthouse, { desktopConfig } from 'lighthouse'; import * as launcher from 'chrome-launcher';
const type = { html: 'text/html; charset=utf-8', js: 'text/javascript', woff2: 'font/woff2', txt: 'text/plain' }, kept = {};
const server = createServer((q, r) => { // dist/, gzipped with ten-minute caching, as GitHub Pages serves it
  const f = 'dist' + (q.url.split('?')[0] === '/' ? '/index.html' : q.url.split('?')[0]), t = type[f.split('.').pop()]; if (!t || !existsSync(f)) { r.writeHead(404, { 'content-type': 'text/plain' }); return r.end('not found'); }
  const zip = !f.endsWith('woff2'); kept[f] ??= zip ? gzipSync(readFileSync(f)) : readFileSync(f); r.writeHead(200, { 'content-type': t, 'cache-control': 'max-age=600', ...(zip && { 'content-encoding': 'gzip' }) }); r.end(kept[f]);
}).listen(0, '127.0.0.1'); await new Promise(r => server.on('listening', r));
const url = process.env.LH_URL || `http://localhost:${server.address().port}/`, out = process.env.LH_OUT || '.lighthouse'; if (!existsSync(out)) mkdirSync(out, { recursive: true });
// Brave, Chrome or Edge: same engine. The launcher uses a blank temporary profile, never your own
process.env.CHROME_PATH ||= ['C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => existsSync(p)) || '';
for (const form of process.argv.slice(2).length ? process.argv.slice(2) : ['mobile', 'desktop']) {
  const chrome = await launcher.launch({ chromeFlags: (process.env.LH_FLAGS || '--headless=new --use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist').split(' ') });
  const r = await lighthouse(url, { port: chrome.port, output: 'json', logLevel: 'error' }, form === 'desktop' ? desktopConfig : undefined); try { await chrome.kill(); } catch { /* Windows may still hold the profile folder */ }
  const { lhr } = r; writeFileSync(`${out}/${form}.json`, r.report);
  console.log(`\n${form}:`, Object.values(lhr.categories).map(c => `${c.title} ${c.score === null ? 'n/a' : Math.round(c.score * 100)}`).join(' | '), lhr.runtimeError?.message || '');
  for (const id of ['first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift', 'speed-index', 'interactive']) console.log('  ', id, lhr.audits[id]?.displayValue, lhr.audits[id]?.score);
  for (const c of Object.values(lhr.categories)) for (const a of c.auditRefs) { const x = lhr.audits[a.id]; if (x.score !== null && x.score < .9 && (a.weight || a.group === 'insights')) console.log(`   [${c.title}] ${a.id}: ${x.title} ${x.displayValue || ''}`); }
}
server.close(); process.exit(0);
