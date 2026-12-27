// The page: buttons, labels and sound. The watch is drawn by engine.js in a worker, so the page is usable at once
import { audio, gong, tick, quiet } from './sound.js';

const $ = id => document.getElementById(id), stage = $('stage'), press = (group, on) => { for (const b of $(group).children) b.setAttribute('aria-pressed', on(b.dataset)); };
let send = m => queue.push(m), tickOn = false, pulled = false, grabbed = false; const queue = [];

/* ---------- labels for the exploded view, in the order engine.js reports them ---------- */
const TAGS = ['Sapphire crystal', 'Bezel', 'Hands', 'Dial ring', 'Gongs and hammers', 'Barrel, 72 hours', 'Main plate', 'Winding wheels', 'Platinum case', 'Case back'], LOW = ['Flying tourbillon', 'Seconds ring'];
const tags = [...TAGS, ...LOW].map((n, i) => { const s = document.createElement('span'); s.textContent = n; $('tags').append(s); return { s, low: i >= TAGS.length, w: 0 }; });
function place(on, at) {
  $('tags').style.opacity = on; if (!at) return; const W = innerWidth;
  for (const t of tags) t.w ||= t.s.offsetWidth + 10; // measure once, before anything is written
  at.forEach(([x, y], i) => { tags[i].x = x; tags[i].y = y; });
  for (const low of [false, true]) {
    const L = tags.filter(t => t.low === low).sort((a, b) => b.x - a.x), rows = [];
    // place right to left into the lowest free row above the part
    const base = low ? Math.max(...L.map(t => t.y)) + 46 : Math.min(...L.map(t => t.y)) - 26;
    for (const t of L) { let r = 0; while (rows[r] !== undefined && t.x + t.w > rows[r]) r++; rows[r] = t.x; const y = low ? base + r * 22 : base - r * 22, c = t.s.style; c.height = Math.abs(t.y - y) + 'px'; c.display = t.x < 4 || t.x + t.w > W ? 'none' : low ? 'flex' : 'block'; c.alignItems = 'flex-end'; c.transform = `translate(${t.x}px,${low ? t.y : y}px)`; }
  }
}

/* ---------- what the watch reports ---------- */
const text = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
function heard(m) {
  if (m.time) { text('time', m.time); text('res', `${Math.round(m.res * 72)} h`); text('amp', `${m.amp}°`); $('bar').firstChild.style.transform = `scaleX(${m.res})`; }
  if ('tags' in m) place(m.tags, m.at);
  if ('say' in m) text('say', m.say);
  if ('tick' in m && tickOn) tick(m.tick);
  if ('near' in m) document.body.classList.toggle('near', m.near);
  if (m.cursor) stage.style.cursor = m.cursor;
  if (m.grab) grabbed = true;
  if (m.view) press('views', d => d.v === m.view);
  if (m.speed) press('speeds', d => +d.s === m.speed);
  if (m.quiet) { quiet(); if (tickOn) audio(); }
  if (m.gongs) try { audio(); for (const g of m.gongs) gong(...g); } catch { /* silent device: the hammers still strike */ }
  if ('chiming' in m) text('chime', m.chiming ? 'Stop chime' : 'Chime the time');
  if ('pulled' in m) { pulled = m.pulled; $('pull').setAttribute('aria-pressed', pulled); text('pull', pulled ? 'Push crown in' : 'Pull crown'); $('wind').hidden = pulled; $('back').hidden = $('fwd').hidden = !pulled; resized(); }
  if (m.ready) document.body.classList.add('ready');
  if (m.failed) text('say', 'The watch could not start here');
}

/* ---------- buttons ---------- */
const hold = (id, what, on, off) => {
  const b = $(id), start = () => send([what, on]), stop = () => send([what, off]); b.addEventListener('pointerdown', ev => { b.setPointerCapture(ev.pointerId); start(); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(n, stop);
  b.addEventListener('keydown', ev => { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); if (!ev.repeat) start(); } }); b.addEventListener('keyup', stop);
};
hold('wind', 'wind', true, false); hold('fwd', 'set', 2400, 0); hold('back', 'set', -2400, 0);
const wake = () => { try { audio(); } catch { /* no audio on this device */ } }; // sound may only start from a press
$('pull').onclick = () => send(['pull']); $('now').onclick = () => send(['now']); $('chime').onclick = () => { wake(); send(['chime']); };
$('tick').onclick = ev => { tickOn = !tickOn; ev.currentTarget.setAttribute('aria-pressed', tickOn); if (tickOn) wake(); send(['tick', tickOn]); };
$('speeds').onclick = ev => { const s = ev.target.dataset?.s; if (s) send(['speed', +s]); };
$('views').onclick = ev => { const v = ev.target.dataset?.v; if (v) { $('apart').value = 0; press('views', d => d.v === v); send(['view', v]); } };
$('apart').oninput = ev => send(['apart', +ev.target.value]);
$('metals').onclick = ev => { const k = ev.target.dataset?.m; if (!k) return; press('metals', d => d.m === k); const t = tags[8]; t.s.textContent = k === 'rg' ? 'Rose gold case' : 'Platinum case'; t.w = 0; send(['metal', k]); };

/* ---------- dragging and zooming the watch ---------- */
const plain = ev => ({ type: ev.type, pointerId: ev.pointerId, pointerType: ev.pointerType, button: ev.button, buttons: ev.buttons, clientX: ev.clientX, clientY: ev.clientY, pageX: ev.pageX, pageY: ev.pageY, deltaY: ev.deltaY, deltaMode: ev.deltaMode, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, shiftKey: ev.shiftKey });
for (const n of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'contextmenu']) stage.addEventListener(n, ev => {
  if (n === 'pointerdown') { stage.setPointerCapture(ev.pointerId); grabbed = false; } if (n === 'pointerup' && grabbed) wake();
  if (n === 'wheel' || n === 'contextmenu') ev.preventDefault(); if (document.body.classList.contains('ready')) send(['pointer', plain(ev)]);
}, { passive: false });

const measure = () => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio, hd: document.querySelector('header').getBoundingClientRect().bottom, ft: document.querySelector('footer').getBoundingClientRect().top });
let rt; function resized() { clearTimeout(rt); rt = setTimeout(() => send(['size', measure()]), 30); } addEventListener('resize', resized);

/* ---------- start ---------- */
const packed = $('engine'), url = packed ? URL.createObjectURL(new Blob([packed.textContent], { type: 'text/javascript' })) : new URL(ENGINE, location.href).href; // one-file build carries the engine inside
const canvas = document.createElement('canvas'); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'A mechanical watch in three dimensions. Drag to turn it, scroll or pinch to zoom.'); stage.append(canvas);
const setup = () => ({ size: measure(), calm: matchMedia('(prefers-reduced-motion: reduce)').matches, font: new URL(document.querySelector('link[data-face]').href, location.href).href });
const flush = to => { send = to; for (const m of queue.splice(0)) to(m); };
let started = false;
async function here() { // no drawing from a worker: run the same engine on the page
  if (started) return; started = true;
  if (!document.createElement('canvas').getContext('webgl2')) { text('say', 'This browser cannot show 3D. Turn on graphics acceleration to see the watch.'); return; }
  try { const w = await (await import(url)).start(canvas, setup(), heard); window.__watch = w.debug; flush(w.receive); } catch (err) { heard({ failed: String(err) }); }
}
if (new URLSearchParams(location.search).has('page') || !canvas.transferControlToOffscreen) here(); // ?page keeps everything on the page, for src/check.js
else {
  const w = new Worker(url, { type: 'module' }); w.onerror = here;
  w.onmessage = ({ data }) => {
    if (!('hello' in data)) return heard(data);
    if (!data.hello) { w.terminate(); return here(); }
    started = true; const surface = canvas.transferControlToOffscreen(); w.postMessage({ canvas: surface, ...setup() }, [surface]); flush(m => w.postMessage(m));
  };
}
