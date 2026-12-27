// The watch itself: scene, simulation and camera. Runs in a worker so the page never waits for it, or on the page
// where a browser cannot draw from a worker. It talks to the page only through post() and the returned receive().
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TAU, D2R, clamp, lerp } from './geo.js';
import { materials } from './materials.js';
import { patchShaders, studio, environment, interior } from './light.js';
import * as Mv from './movement.js';
import * as G from './geo.js';
import { buildCase } from './case.js';

const { buildMovement, escapement, SPEC, Z } = Mv;
const breathe = () => new Promise(r => setTimeout(r, 0));

// Stands in for the canvas element: OrbitControls listens here, the page forwards its pointer events
class Surface extends THREE.EventDispatcher {
  style = {}; clientWidth = 1; clientHeight = 1; get ownerDocument() { return this; }
  getRootNode() { return this; } setPointerCapture() {} releasePointerCapture() {} getBoundingClientRect() { return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight }; }
}

export async function start(canvas, { size, calm, font }, post) {
const surface = new Surface(), status = text => post({ say: text });

/* ---------- scene ---------- */
patchShaders();
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); 
const camera = new THREE.PerspectiveCamera(22, 1, 1, 900);
const sun = new THREE.DirectionalLight('#fff6ec', 1.15); sun.position.set(-26, 42, 62); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: 10, far: 180 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; sun.shadow.radius = .8;
const sky = new THREE.DirectionalLight('#fff', 0); sky.castShadow = true; sky.position.set(-5, 13, 74); sky.shadow.mapSize.set(1024, 1024); Object.assign(sky.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: 10, far: 180 }); sky.shadow.bias = -.0003; sky.shadow.normalBias = .03; sky.shadow.radius = 2.4;
const rim = new THREE.DirectionalLight('#eaf1ff', .8); rim.position.set(20, 25, -60);
scene.add(sun, sky, rim); // sky must stay the second shadow light: light.js reads it by index
const S0 = () => 36000;
const watch = new THREE.Group(); scene.add(watch);

const face = new FontFace('Marcellus', `url(${font})`), fonts = self.fonts || document.fonts; // the engraving needs its typeface before it is cut
await Promise.race([face.load().then(f => fonts.add(f)), new Promise(r => setTimeout(r, 4000))]).catch(() => {});
const M = materials(); await breathe();
const mv = buildMovement(M, watch); status('Casing the movement'); await breathe();
const cs = buildCase(M, watch);
const layers = [...mv.layers, ...cs.layers];

/* ---------- reflections ---------- */
status('Setting the lights'); await breathe();
const cube = studio(renderer), room = environment(renderer, cube), all = new Set();
scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial) all.add(m); });
for (const m of all) m.envMap = room;
mv.update({ steps: S0(), disp: S0(), wind: 0, reserve: .8, fork: 0, bal: 0, hammer: [0, 0], ring: [0, 0], now: 0 }); watch.updateMatrixWorld(true);
const inside = await interior(renderer, scene, cube, new THREE.Vector3(-2.6, 1.6, 3.05), [cs.L.glass, cs.L.grounds, cs.L.hands, cs.L.strap, cs.L.caseback, mv.L.motion]);
const INNER = ['main', 'bridge', 'edge', 'gilt', 'giltEdge', 'blued', 'ruby', 'spring', 'hair', 'black', 'ruth', 'hand', 'steel'].map(k => M[k]);
const reflect = map => { if (INNER[0].envMap !== map) for (const m of INNER) m.envMap = map; }; reflect(inside);

/* ---------- the watch as a machine ---------- */
const DAY = 86400, HALF = 43200;
const nowSec = () => { const d = new Date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000; };
const perTurn = SPEC.hoursPerBarrelTurn * 3600;
const S = { T: nowSec(), H: 0, wind: 0, speed: 1, pulled: false, setSpin: 0, amp: 285 * D2R, qb: 0, stopped: false, sync: null, turnRate: 0, setRate: 0, pull: 0 };
S.wind = S.T / perTurn + 58 / SPEC.hoursPerBarrelTurn;
const reserve = () => clamp((S.wind - S.T / perTurn) * SPEC.hoursPerBarrelTurn / SPEC.reserveHours);
const addWind = turns => { S.wind = Math.min(S.wind + Math.max(0, turns), S.T / perTurn + SPEC.reserveHours / SPEC.hoursPerBarrelTurn); };
const strikes = []; const ring = [0, 0], hammer = [0, 0];
let out = { steps: 0, fork: 0, bal: 0 }, lastBeat = 0, tickOn = false;

function advance(dt, now) {
  if (S.turnRate) addWind(S.turnRate * dt);
  if (S.setRate) { S.H += S.setRate * dt; S.setSpin += S.setRate * dt * .0016; }
  const r = reserve(), run = !S.pulled && r > 0;
  if (run) {
    if (S.stopped) S.stopped = false;
    S.T += dt * S.speed;
    const target = (r < .03 ? lerp(120, 236, r / .03) : lerp(236, 292, Math.pow(r, .5))) * D2R; S.amp += (target - S.amp) * (1 - Math.exp(-dt * 1.6));
    out = escapement(S.T * SPEC.beatsPerSecond, S.amp);
  } else {
    if (!S.stopped) { // coast to the end of this beat, where the pallet is locked
      const q = S.T * SPEC.beatsPerSecond, rest = Math.ceil(q - .5) + .5 - q; S.T += Math.min(rest / SPEC.beatsPerSecond, dt * Math.max(1, S.speed)); if (rest < .02 || rest / 5 <= dt) { S.T = (Math.round(q + rest - .5) + .5) / 5; S.stopped = true; S.qb = S.T * 5; }
    }
    if (S.stopped) { S.qb += dt * 5 * Math.min(1, S.speed); S.amp *= Math.exp(-dt * (S.pulled ? 14 : 1.1)); if (S.amp < .002) S.amp = 0; }
    out = escapement(S.T * SPEC.beatsPerSecond, S.stopped ? 0 : S.amp); if (S.stopped) out.bal = S.amp * Math.sin(Math.PI * S.qb);
  }
  if (S.sync) { const y = S.sync, k0 = ease(y.t); y.t = Math.min(1, y.t + dt / y.dur); const k = ease(y.t) - k0; S.T += y.dT * k; S.H += y.dH * k; if (y.t >= 1) S.sync = null; }
  const beat = Math.floor(out.steps + .5); if (tickOn && beat !== lastBeat && S.speed <= 1 && !S.sync && run) post({ tick: beat & 1 }); lastBeat = beat;
  hammer[0] = hammer[1] = 0;
  for (let i = 0; i < 2; i++) ring[i] *= Math.exp(-dt * 2.4);
  for (const e of strikes) { const d = now - e.t; if (d > -.2 && d < 0) hammer[e.i] = Math.min(hammer[e.i], -3.2 * Math.sin((d + .2) / .2 * Math.PI / 2)); else if (d >= 0) { if (!e.hit) { e.hit = 1; ring[e.i] = 1; } if (d < .09) hammer[e.i] = 1 - d / .09; } }
  while (strikes.length && now - strikes[0].t > .5) strikes.shift();
}
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
const shown = () => (((out.steps / 5 + S.H) % DAY) + DAY) % DAY;

function syncNow() {
  if (S.pulled) setPulled(false);
  setSpeed(1); const n = nowSec(), wrap = (v, m) => ((v % m) + m) % m;
  const dT = wrap(n - S.T, 60); let dH = wrap(n - (S.T + S.H) - dT + HALF / 2, HALF) - HALF / 2;
  dH = wrap(n - S.T - S.H - dT + DAY / 2, DAY) - DAY / 2; // also lands on the right half of the day
  if (reserve() < .02) addWind(1); S.sync = { t: 0, dur: 1.5, dT, dH }; say('Set to the current time');
}

/* ---------- repeater ---------- */
let chimeEnd = 0;
const word = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`;
function chime() {
  const now = performance.now() / 1000; if (now < chimeEnd) { strikes.length = 0; chimeEnd = 0; post({ quiet: true, chiming: false }); say('Chime stopped'); return; }
  const notes = [];
  const t = shown(), h = Math.floor(t / 3600) % 12 || 12, m = Math.floor(t / 60) % 60, q = Math.floor(m / 15), r = m % 15; let at = .55;
  const hit = (i, w) => { strikes.push({ t: now + w, i }); notes.push([w, i === 1]); };
  for (let i = 0; i < h; i++, at += .68) hit(0, at); if (q) at += .35;
  for (let i = 0; i < q; i++, at += .86) { hit(1, at); hit(0, at + .3); } if (r) at += .35;
  for (let i = 0; i < r; i++, at += .56) hit(1, at);
  strikes.sort((a, b) => a.t - b.t); chimeEnd = now + at; slideT = now;
  post({ gongs: notes, chiming: true }); say([word(h, 'hour'), q && word(q, 'quarter'), r && word(r, 'minute')].filter(Boolean).join(', '), at + 2);
}
let slideT = -9;

/* ---------- camera ---------- */
const orbit = new OrbitControls(camera, surface);
Object.assign(orbit, { enableDamping: true, dampingFactor: .07, minDistance: 16, maxDistance: 620, rotateSpeed: .75, zoomSpeed: .8, enablePan: false });
const VIEWS = {
  front: { dir: [-.2, .1, 1], at: [0, 0, 0], w: 48, h: 57 }, cage: { dir: [.36, .3, 1], at: [0, -9.1, 1.2], w: 14.5, h: 14.5 },
  back: { dir: [.2, -.1, -1], at: [0, 1.5, -1], w: 48, h: 60 }, strap: { dir: [.05, -.72, -.82], at: [0, 24.6, -4.9], w: 21, h: 18 }, apart: { dir: [1.05, .34, .72], at: [0, 0, 7], w: 106, h: 68 },
};
let view = 'front', fly = null, touched = false, e = 0, eTo = 0;
let W = 1, Hh = 1, free = { w: 1, h: 1, cx: 0, cy: 0 };
function fit(v) {
  const o = VIEWS[v]; frameFor(v); const t = Math.tan(camera.fov * D2R / 2), full = Hh / 2;
  const d = Math.max(o.h / 2 / t * (full / (free.h / 2)), o.w / 2 / t * (full / (free.w / 2)));
  return { target: new THREE.Vector3(...o.at), sph: new THREE.Spherical().setFromVector3(new THREE.Vector3(...o.dir).setLength(d)) };
}
let box = { hd: 0, bottom: 1, narrow: false };
function frameFor(v) { // the exploded view keeps clear of the title; the others may sit beside it
  const top = box.narrow || v === 'apart' ? box.hd : 14; free = { w: W - 16, h: Math.max(120, box.bottom - top), cy: (top + box.bottom) / 2 }; cyTo = free.cy;
}
let cy = 0, cyTo = 0;
function go(v, instant) {
  if (v !== view) post({ view: v }); view = v; const to = fit(v);
  if (instant || calm) { orbit.target.copy(to.target); camera.position.setFromSpherical(to.sph).add(to.target); orbit.update(); fly = null; return; }
  const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
  let dth = to.sph.theta - from.theta; dth = ((dth + Math.PI) % TAU + TAU) % TAU - Math.PI; to.sph.theta = from.theta + dth;
  fly = { t: 0, from, to, tg: orbit.target.clone() };
}
function layout() {
  W = surface.clientWidth = size.w; Hh = surface.clientHeight = size.h; const narrow = W <= 900;
  box = { hd: size.hd, bottom: size.ft - 8, narrow }; frameFor(view); cy = cyTo;
  renderer.setPixelRatio(Math.min(Math.max(size.dpr, 1.5), quality)); renderer.setSize(W, Hh, false); camera.aspect = W / Hh;
  camera.setViewOffset(W, Hh, 0, Hh / 2 - cy, W, Hh); camera.updateProjectionMatrix(); if (!touched) go(view, true);
}
let quality = 2; const floor = Math.max(1.25, Math.min(size.dpr, 1.5));

/* ---------- labels for the exploded view ---------- */
// Where each part is on screen; the page sets the words. Same order as TAGS and LOW in main.js
const TAGS = [[cs.L.glass, 18.9, 4.6], [cs.L.bezel, 20, 4], [cs.L.hands, 0, 3.5], [cs.L.dial, 18.3, 2.5], [mv.L.gongs, 15.8, 2], [mv.L.barrel, 15.3, 1.5], [mv.L.plate, 18.2, -1], [mv.L.wind, 13, -2.2], [cs.L.middle, 21, 0], [cs.L.caseback, 19.5, -4.3], [mv.L.cage, -5.6, 1.5], [mv.L.seconds, -15.4, 2.4]];
const v3 = new THREE.Vector3(); let tagsOn = 0;
function tags() {
  const on = clamp((e - .72) / .2); if (!on && !tagsOn) return; tagsOn = on;
  post({ tags: on, at: on ? TAGS.map(([g, y, z]) => { v3.set(0, y, z); g.localToWorld(v3); v3.project(camera); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * Hh]; }) : null });
}

/* ---------- pointer on the real crown and slide ---------- */
const ray = new THREE.Raycaster(), pt = new THREE.Vector2(); let grab = null;
const hit = ev => { pt.set(ev.clientX / W * 2 - 1, 1 - ev.clientY / Hh * 2); ray.setFromCamera(pt, camera); const h = ray.intersectObjects([cs.crownHit, cs.slideHit])[0]; return h && h.object; };
let cursor = '';
function pointer(ev) {
  if (ev.type === 'pointerdown') { const o = hit(ev); touched = true; fly = null; if (o) { grab = { o, y: ev.clientY, moved: 0 }; post({ grab: true }); return; } }
  if (ev.type === 'pointermove') {
    if (grab) {
      const dy = grab.y - ev.clientY; grab.y = ev.clientY; grab.moved += Math.abs(dy); if (grab.o !== cs.crownHit || grab.moved < 5) return;
      if (S.pulled) { S.H += dy * 22; S.setSpin += dy * .035; } else addWind(dy * .006); return;
    }
    if (ev.pointerType === 'mouse' && !ev.buttons) { const c = hit(ev) ? 'pointer' : 'grab'; if (c !== cursor) post({ cursor: cursor = c }); }
  }
  if ((ev.type === 'pointerup' || ev.type === 'pointercancel') && grab) { if (grab.moved < 5 && ev.type === 'pointerup') grab.o === cs.crownHit ? setPulled(!S.pulled) : chime(); grab = null; return; }
  ev.preventDefault = ev.stopPropagation = () => {}; surface.dispatchEvent(ev);
}

/* ---------- controls ---------- */
let sayT = 0; function say(t, secs = 3.5) { status(t); sayT = performance.now() / 1000 + secs; }
function setPulled(p) { S.pulled = p; S.setRate = S.turnRate = 0; post({ pulled: p }); say(p ? 'Balance stopped. Turn the crown to move the hands.' : 'Running'); }
function setSpeed(s) { S.speed = s; post({ speed: s }); }
const METAL = { pt: ['#dcdcdb', '#c3c4c5'], rg: ['#efb596', '#dfa283'] };
const DO = {
  pointer, chime, now: syncNow, pull: () => setPulled(!S.pulled),
  wind(on) { S.turnRate = on ? .5 : 0; if (on && reserve() > .999) say('Fully wound'); }, set(rate) { S.setRate = rate; }, tick(on) { tickOn = on; },
  speed(s) { setSpeed(s); say(s === 1 ? 'Real time' : s < 1 ? 'Watch the pallet fork lock and release' : 'One minute every second'); },
  view(v) { touched = false; eTo = 0; go(v); }, metal(k) { M.caseP.color.set(METAL[k][0]); M.caseS.color.set(METAL[k][1]); },
  apart(x) { const was = eTo; eTo = x; if (!was && eTo) { touched = false; go('apart'); } else if (was && !eTo) { touched = false; go('front'); } },
  size(s) { size = s; layout(); },
};

/* ---------- frame ---------- */
sun.shadow.autoUpdate = sky.shadow.autoUpdate = false; let beatF = 0; let last = performance.now(), slow = 0, frames = 0, uiT = 0;
function frame(ms) {
  const raw = (ms - last) / 1000, now = performance.now() / 1000; last = ms; step(Math.max(0, raw), now); draw();
  // drop resolution on slow machines rather than dropping frames
  if (raw < .25 && ++frames > 300) { slow = slow * .97 + raw * .03; if (slow > .03 && quality > floor) { quality = Math.max(floor, Math.min(quality, renderer.getPixelRatio()) - .25); slow = .012; frames = 60; const t = touched; touched = true; layout(); touched = t; } }
}
// Lay down depth first, so only the surfaces you can see pay for lighting
const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false }); renderer.autoClear = false;
function draw() {
  renderer.clear(); beatF++; // shadows are redrawn in turn, never both in one frame
  if (e < .2) { if (beatF % 3 === 1) sun.shadow.needsUpdate = true; if (beatF % 6 === 2) sky.shadow.needsUpdate = true; }
  const strap = cs.L.strap.visible; cs.L.glass.visible = false; cs.glassBack.visible = false; if (e > 0) cs.L.strap.visible = false;
  scene.overrideMaterial = depthOnly; renderer.render(scene, camera); scene.overrideMaterial = null;
  cs.L.glass.visible = cs.glassBack.visible = true; cs.L.strap.visible = strap; renderer.render(scene, camera);
}
function step(dt, now) {
  advance(Math.min(dt, 3600), now);
  mv.update({ steps: out.steps, disp: out.steps / 5 + S.H, wind: S.wind, reserve: reserve(), fork: out.fork, bal: out.bal, pulled: S.pulled, setSpin: S.setSpin, hammer, ring, now });
  const d = shown(); cs.minuteHand.rotation.z = -TAU * (d % 3600) / 3600; cs.hourHand.rotation.z = -TAU * (d % HALF) / HALF;
  S.pull += ((S.pulled ? 1 : 0) - S.pull) * (1 - Math.exp(-dt * 16)); cs.crown.position.x = 21 + S.pull * 1.5; mv.stem.position.x = S.pull * 1.5; cs.spin.rotation.z = mv.stem.rotation.x;
  const sl = now - slideT; cs.slide.rotation.z = -.13 * (sl < .35 ? Math.sin(sl / .35 * Math.PI / 2) : Math.max(0, 1 - (sl - .35) / 1.2));
  const de = Math.min(dt, .25); e += (eTo - e) * (calm ? 1 : 1 - Math.exp(-de * 7)); if (Math.abs(eTo - e) < 1e-4) e = eTo;
  for (const g of layers) g.position.z = g.userData.ez * e;
  mv.stem.position.z = -1.25 - 26 * e;
  const so = clamp(1 - e * 3); cs.L.strap.visible = so > 0; for (const m of cs.L.strap.userData.mats) { m.opacity = so; m.transparent = so < 1; m.depthWrite = so > .5; }
  reflect(e > .12 ? room : inside); sun.shadow.intensity = sky.shadow.intensity = clamp(1 - e * 5); sky.position.z = camera.position.z < 0 ? -74 : 74; cs.L.grounds.visible = e < .02; M.glass.opacity = lerp(.7, .1, Math.min(1, e * 3)); M.main.aoMapIntensity = .45 * (1 - e);
  if (fly) { fly.t = Math.min(1, fly.t + Math.min(dt, .25) / 1.5); const k = ease(fly.t), a = fly.from, b = fly.to.sph; orbit.target.lerpVectors(fly.tg, fly.to.target, k); camera.position.setFromSpherical(new THREE.Spherical(Math.exp(lerp(Math.log(a.radius), Math.log(b.radius), k)), lerp(a.phi, b.phi, k), lerp(a.theta, b.theta, k))).add(orbit.target); camera.lookAt(orbit.target); if (fly.t >= 1) fly = null; } else orbit.update();
  if (Math.abs(cyTo - cy) > .3) { cy += (cyTo - cy) * (1 - Math.exp(-de * 6)); camera.setViewOffset(W, Hh, 0, Hh / 2 - cy, W, Hh); }
  const near = camera.position.distanceTo(orbit.target) < fit0 * .8 || e > .5; if (near !== wasNear) post({ near: wasNear = near });
  const sway = !calm && !touched && view === 'front' && !eTo ? 1 : 0; swayK += (sway - swayK) * (1 - Math.exp(-de * 2)); watch.rotation.y = swayK * .16 * Math.sin(now * .45); watch.rotation.x = swayK * .05 * Math.sin(now * .31);
  watch.updateMatrixWorld(); tags();
  if (now > uiT) {
    uiT = now + .1; const p = n => String(Math.floor(n)).padStart(2, '0'), r = reserve();
    post({ time: `${p(d / 3600)}:${p(d / 60 % 60)}:${p(d % 60)}`, res: r, amp: Math.round(S.amp / D2R) });
    if (chimeEnd && now > chimeEnd) { chimeEnd = 0; post({ chiming: false }); }
    if (now > sayT) { sayT = Infinity; stopped = r <= 0; status(stopped ? 'Stopped. Wind the crown to start it.' : S.pulled ? 'Crown out, balance stopped' : ''); } else if (sayT === Infinity && stopped !== r <= 0) { stopped = r <= 0; if (stopped) status('Stopped. Wind the crown to start it.'); }
  }
}
let swayK = 0, wasNear = false, stopped = false;
layout(); const fit0 = fit('front').sph.radius; say('Drag to turn, scroll to zoom', 6);
step(0, performance.now() / 1000); await renderer.compileAsync(scene, camera).catch(() => {}); last = performance.now();
const late = nowSec() - S.T; if (late > 0) { S.T += late; S.wind += late / perTurn; } // start on time however long the build took
renderer.setAnimationLoop(frame); post({ ready: true });
const debug = { G, Mv, S, mv, cs, camera, orbit, go, step, draw, renderer, scene, M, set quality(q) { quality = q; layout(); }, escapement, Z, advance, info: () => renderer.info.render, setE: v => { e = eTo = v; } };
return { receive: ([what, value]) => DO[what](value), debug };
}

/* ---------- worker entry ---------- */
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let watch = null; const early = [];
  self.onmessage = async ({ data }) => {
    if (Array.isArray(data)) { watch ? watch.receive(data) : early.push(data); return; }
    try { watch = await start(data.canvas, data, m => self.postMessage(m)); for (const m of early.splice(0)) watch.receive(m); }
    catch (err) { self.postMessage({ failed: String(err?.message || err) }); }
  };
  let gl = null; try { gl = new OffscreenCanvas(1, 1).getContext('webgl2'); } catch { /* reported below */ }
  self.postMessage({ hello: !!gl }); gl?.getExtension('WEBGL_lose_context')?.loseContext();
}
