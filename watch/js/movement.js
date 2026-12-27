// The calibre. Every wheel sits at the true centre distance for its tooth count,
// and every angle in update() follows from the escapement through those counts.
import * as THREE from 'three';
import { TAU, D2R, polar, clamp, lerp, sd, curveSDF, field, contour, toShape, plate, circlePts, gearPts, mesh, escapePts, openings, facetedHand, turned, polarRing, mergeGeometries, weld } from './geo.js';
import { dialTexture, contactMap, sunray } from './materials.js';

/* ---------- specification ---------- */
export const SPEC = { beatsPerSecond: 5, reserveHours: 72, hoursPerBarrelTurn: 8 };
export const Z = { barrel: 96, centrePinion: 12, centre: 80, thirdPinion: 10, third: 75, cagePinion: 10, fixed: 80, escapePinion: 8, escape: 15,
  cannon: 12, minute: 36, minutePinion: 10, hour: 40, ratchet: 50, idler: 36, crownWheel: 24, windingPinion: 16 };
const C = [0, 0], B = [0, 8.1], K = [0, -9.1], T = [4.411, -4.498];          // centre, barrel, cage, third
const MW = [2.4 * Math.cos(172 * D2R), 2.4 * Math.sin(172 * D2R)];           // minute wheel
const CW = [11.5, 0], ID = [7.96, 4.85];                                      // crown wheel, idler
const PR = [-8.7, -2.3];                                                      // power reserve
export const POS = { C, B, K, T, PR, CW };
const dir = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);

/* ---------- escapement geometry (Swiss lever, in line) ---------- */
const EA = 3.8, ER = 1.62, PD = ER / Math.cos(30 * D2R), FD = EA - PD, RP = .169 * FD, LIFT = 26 * D2R;
const forkFor = th => -Math.atan(RP * Math.sin(th) / (FD - RP * Math.cos(th)));
const FMAX = -forkFor(LIFT);
// Pallet stones, drawn where they lock a tooth and rotated back to the fork's neutral position
const travel = 2 * FMAX * ER * Math.tan(30 * D2R), LOCK = .2 * travel, LET = .88 * travel;
function stone(a0, sgn) { // a0 = locking angle on the wheel
  const a1 = a0 - 9.3, am = (a0 + a1) / 2 * D2R, up = polar(.62, am);
  const p = [polar(ER - LOCK, a0 * D2R), polar(ER - LET, a1 * D2R)]; p.push([p[1][0] + up[0], p[1][1] + up[1]], [p[0][0] + up[0] * .86, p[0][1] + up[1] * .86]);
  const c = Math.cos(-sgn * FMAX), s = Math.sin(-sgn * FMAX);
  return p.map(([x, y]) => { y -= PD; return [x * c - y * s, x * s + y * c]; });
}
const STONES = [stone(125.25, 1), stone(65.25, -1)];
// The wheel is driven forward until steel meets ruby. Solving that contact for each fork
// position gives recoil, impulse and drop from the shapes themselves. One table per pallet.
const CONTACT = (() => {
  const N = 96, wheel = escapePts(ER), inP = (x, y, L) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const a = L[i], b = L[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const rot = (L, a, dy) => { const c = Math.cos(a), s = Math.sin(a); return L.map(([x, y]) => [x * c - y * s, x * s + y * c + dy]); };
  const solve = up => { let prev = 0; return Array.from({ length: N + 1 }, (_, i) => {
    const S = STONES.map(st => rot(st, FMAX * (1 - 2 * i / N) * up, PD));
    const hits = t => { const W = rot(wheel, (137.25 - 12 * ((up > 0 ? 1 : 0) + t)) * D2R, 0).filter(p => p[1] > 0); // the upper half holds every tooth in reach
      for (const st of S) { for (const [x, y] of W) if (inP(x, y, st)) return true; for (const [x, y] of st) if (Math.hypot(x, y) < ER && inP(x, y, W)) return true; } return false; };
    let t = prev; while (t > prev - .06 && hits(t)) t -= .002; if (hits(t)) { t = prev; while (t < 1.03 && hits(t)) t += .002; }
    while (t < 1.03 && !hits(t + .004)) t += .004; let lo = t, hi = t + .004; for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2; hits(m) ? hi = m : lo = m; } return prev = lo;
  }); };
  return { 1: solve(1), '-1': solve(-1), N };
})();
const advance = (p, up) => { const L = CONTACT[up], x = p * CONTACT.N, i = Math.min(CONTACT.N - 1, Math.floor(x)); if (L[i + 1] - L[i] > .05 && x < i + 1) return L[i]; return lerp(L[i], L[i + 1], x - i); };
export function escapement(q, amp) {           // q = elapsed beats
  const k = Math.round(q), up = k % 2 === 0 ? 1 : -1, bal = amp * Math.sin(Math.PI * q), x = bal * up;
  const p = amp > LIFT && Math.abs(x) < LIFT ? clamp(.5 - forkFor(x) / (2 * FMAX)) : q > k ? 1 : 0;
  return { steps: k - 1 + advance(p, up), fork: FMAX * (1 - 2 * p) * up, bal };
}

export function buildMovement(M, root) {
  const layers = [];
  const layer = (ez, parent = root, x = 0, y = 0) => { const g = new THREE.Group(); g.position.set(x, y, 0); g.userData = { ez }; parent.add(g); layers.push(g); return g; };
  const add = (g, geo, mat, dyn) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.userData.dyn = dyn; g.add(m); return m; };
  const at = (m, x, y, z = 0) => { m.position.set(x, y, z); return m; };
  const cyl = (r, z0, z1, b = .03) => turned([[1e-4, z0], [r - b, z0], [r, z0 + b], [r, z1 - b], [r - b, z1], [1e-4, z1]], r > 1 ? 96 : 32);
  const tube = (r0, r1, z0, z1, b = .04, n = 160) => turned([[r0, z0 + b], [r0 + b, z0], [r1 - b, z0], [r1, z0 + b], [r1, z1 - b], [r1 - b, z1], [r0 + b, z1], [r0, z1 - b], [r0, z0 + b]], n);
  const slotG = new THREE.BoxGeometry(1, 1, 1);
  function screw(g, x, y, z, r = .42, d = 1, mat = M.blued) {
    at(add(g, turned([[1e-4, 0], [r, 0], [r, .16 * d], [r * .86, .24 * d], [1e-4, .24 * d]], 28), mat), x, y, z);
    const s = at(add(g, slotG, M.dark), x, y, z + .235 * d); s.scale.set(r * 1.75, r * .24, .03); s.rotation.z = x * 7 + y * 3;
  }
  function jewel(g, x, y, z, r = .42, d = 1) {
    at(add(g, turned([[r * .2, 0], [r, 0], [r, .1 * d], [r * .86, .16 * d], [r * .5, .12 * d], [r * .2, .03 * d], [r * .2, 0]], 40), M.ruby), x, y, z);
    at(add(g, turned([[r, 0], [r * 1.36, 0], [r * 1.36, .1 * d], [r * 1.24, .17 * d], [r * 1.02, .17 * d], [r, .1 * d], [r, 0]], 40), M.giltEdge), x, y, z);
    at(add(g, cyl(r * .19, -.02, .1), M.steel), x, y, z + (d < 0 ? -.1 : 0));
  }
  const wheel = (g, Zn, m, z0, z1, o = {}) => {
    const r = Zn * m / 2, root = r - 1.35 * m;
    const holes = o.n ? openings(o.n, o.hub ?? r * .2, root - (o.rim ?? .42), o.arm ?? .42, o.twist ?? 0) : [];
    if (!o.n) holes.push(circlePts(.2, 24));
    return add(g, plate([toShape(gearPts(Zn, m), holes)], z0, z1, .025), o.mat ?? [M.gilt, M.giltEdge]);
  };
  const pinion = (g, Zn, m, z0, z1, mat = [M.steel, M.steel]) => add(g, plate([toShape(gearPts(Zn, m, true))], z0, z1, .02), mat);

  const sun = sunray();
  /* ---------- main plate ---------- */
  const L = {};
  L.plate = layer(-6);
  const ann = (x, y, c, r0, r1, spokes, w, k = .5) => {
    const dx = x - c[0], dy = y - c[1], r = Math.hypot(dx, dy); let d = sd.max(r0 - r, r - r1, k);
    for (const a of spokes) { const u = dx * Math.cos(a) + dy * Math.sin(a), v = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a)); if (u > 0) d = sd.max(d, w - v, k); }
    return d;
  };
  const plateF = (x, y) => {
    let d = Math.hypot(x, y) - 18.25;
    const hole = h => { d = Math.max(d, -h); };
    hole(ann(x, y, K, 1.7, 5.3, [165 * D2R, 285 * D2R, dir(K, T)], .62));
    hole(sd.max(ann(x, y, C, 1.5, 5.0, [dir(C, T), 90 * D2R, 200 * D2R], .55), 6.15 - Math.hypot(x - K[0], y - K[1]), .5));
    hole(sd.max(sd.max(9.4 - Math.hypot(x, y), Math.hypot(x, y) - 15, .8), Math.abs(Math.atan2(y, -x) + .02) * 12 - 3.6, .9));
    hole(sd.box(x, y, 15.4, 0, 2.6, 1.0) - .15);
    return d;
  };
  const plateShape = field(plateF, [-18.6, -18.6, 18.6, 18.6], .13);
  M.main.aoMap = contactMap(soft => {
    const disc = (p, r) => g => g.arc(...p, r, 0, TAU), ring = (p, r, w) => g => { g.lineWidth = w; g.arc(...p, r, 0, TAU); g.stroke(); };
    const fill = f => g => { f(g); g.fill(); };
    soft(1.6, .95, fill(disc(B, 7.1))); soft(1.3, .8, fill(disc(C, 5.4))); soft(.9, .9, fill(disc(T, 5.4))); soft(1.4, .75, fill(disc(K, 6.2)));
    soft(1.2, .85, ring(PR, 2.45, 1.1)); soft(2.4, 1, ring([0, 0], 17.6, 3)); soft(.8, .5, ring([0, 0], 15.75, .5));
    for (const s of [-1, 1]) {
      soft(1.5, .7, g => { g.lineWidth = 1.2; g.moveTo(...C); g.quadraticCurveTo(s * 7.6, .4, s * 11.7, 7.5); g.moveTo(...B); g.quadraticCurveTo(s * 6.2, 13.2, s * 11.7, 7.5); g.stroke(); });
      soft(.9, .8, g => { g.lineWidth = 1; g.moveTo(-s * 8, -10.6); g.lineTo(-s * 11.4, -8.9); g.stroke(); }); soft(.9, .9, fill(disc([s * 11.7, 7.5], 1)));
    }
    soft(.6, .9, g => { g.lineWidth = 1.2; g.moveTo(...T); g.quadraticCurveTo(8.2, -5.6, 12.6, -4.3); g.stroke(); });
  });
  add(L.plate, plate(plateShape, -1.12, -.7, .08), [M.main, M.edge]);
  L.back = layer(-10);
  add(L.back, plate(plateShape, -1.65, -1.13, .1), [M.back, M.edge]);
  for (const a of [28, 62, 118, 152, 214, 236, 304, 326]) screw(L.back, ...polar(16.9, a * D2R), -1.65, .55, -1);
  jewel(L.back, ...C, -1.65, .5, -1); jewel(L.back, ...T, -1.65, .5, -1); jewel(L.back, ...K, -1.65, .62, -1);
  for (const [r, a] of [[3.2, 165], [3.2, 285]]) at(add(L.plate, cyl(.42, -.7, .35), M.steel), ...polar(r, a * D2R, ...K));

  /* ---------- keyless works, seen through the back ---------- */
  L.wind = layer(-16);
  const steelCap = [M.satin, M.edge], snailCap = [M.snail, M.edge];
  const ratchet = layer(0, L.wind, ...B); wheel(ratchet, Z.ratchet, .2, -2.4, -2.02, { mat: snailCap });
  add(ratchet, tube(1.5, 1.9, -2.46, -2.38, .03), M.steel); screw(ratchet, 0, 0, -2.4, 1.05, -1);
  const idler = layer(0, L.wind, ...ID); wheel(idler, Z.idler, .2, -2.4, -2.02, { mat: snailCap }); screw(idler, 0, 0, -2.4, .75, -1);
  const crownW = layer(0, L.wind, ...CW); wheel(crownW, Z.crownWheel, .2, -2.4, -2.02, { mat: snailCap }); screw(crownW, 0, 0, -2.4, .62, -1);
  for (const [p, r] of [[B, 1.2], [ID, .9], [CW, .8]]) at(add(L.wind, cyl(r, -2.02, -1.64), M.steel), ...p);
  // click: its nose rides the ratchet teeth
  const clickP = polar(6.75, 150 * D2R, ...B), click = layer(0, L.wind, ...clickP);
  const nose = [polar(5.08, 128 * D2R, ...B)].map(p => [p[0] - clickP[0], p[1] - clickP[1]])[0];
  add(click, plate(field((x, y) => sd.min(sd.circle(x, y, 0, 0, .62), sd.arm(x, y, 0, 0, nose[0], nose[1], .42, .07), .3), [-1.2, -1.2, 3.4, 3.2], .04), -2.36, -2.06, .04), steelCap);
  screw(click, 0, 0, -2.36, .4, -1);
  const cs = curveSDF([-11.2, 5.2], [-9.6, 11.4], [clickP[0] + .8, clickP[1] + .95], .24, .1, .09);
  add(L.wind, plate(field((x, y) => Math.min(cs(x, y), sd.circle(x, y, -11.2, 5.2, .62)), [-12.2, 4.2, -4, 13], .06), -2.3, -2.06, .03), steelCap);
  screw(L.wind, -11.2, 5.2, -2.3, .42, -1);
  const stem = new THREE.Group(); stem.position.z = -1.25; root.add(stem);
  { const p = pinion(stem, Z.windingPinion, .1, 0, .9); p.rotation.y = Math.PI / 2; p.position.x = 13.05; const c = add(stem, cyl(.3, 0, 7.4), M.steel); c.rotation.y = Math.PI / 2; c.position.x = 13.8; }

  /* ---------- going train ---------- */
  L.centre = layer(4);
  const centre = layer(0, L.centre, ...C);
  wheel(centre, Z.centre, .14, 0, .2, { n: 5, hub: 1.15, arm: .4, rim: .5 });
  add(centre, cyl(.95, .18, .5), M.steel); pinion(centre, Z.centrePinion, .15, .46, 1.05); add(centre, cyl(.26, -1.2, 3.1), M.steel);
  L.third = layer(0);
  const third = layer(0, L.third, ...T);
  wheel(third, Z.third, .15, -.47, -.29, { n: 5, hub: 1.0, arm: .4, rim: .5 });
  pinion(third, Z.thirdPinion, .14, -.29, .26); add(third, cyl(.2, -1.1, .6), M.steel);
  L.thirdCock = layer(8);
  const tc = curveSDF([...T], [8.2, -5.6], [12.6, -4.3], .55, .5, .95);
  add(L.thirdCock, plate(field((x, y) => sd.min(tc(x, y), sd.circle(x, y, ...T, .98), .6), [3, -7, 14, -3], .06), .34, .64, .07), [M.bridge, M.edge]);
  jewel(L.thirdCock, ...T, .64, .42); screw(L.thirdCock, 12.5, -4.32, .64, .5);
  at(add(L.thirdCock, cyl(.7, -.7, .36), M.steel), 12.5, -4.32);

  /* ---------- barrel with its mainspring ---------- */
  L.barrel = layer(10);
  const barrel = layer(0, L.barrel, ...B), arbor = layer(0, L.barrel, ...B);
  add(barrel, plate([toShape(gearPts(Z.barrel, .15), [circlePts(.6, 40)])], .5, .84, .03), [M.gilt, M.giltEdge]);
  add(barrel, cyl(6.4, .84, .87, .005), M.ruth);
  add(barrel, tube(6.42, 6.78, .84, 2.0, .07), M.steel);
  add(arbor, tube(.5, 1.45, .88, 1.95, .06, 64), M.steel); add(arbor, cyl(.5, .3, 2.2), M.steel);
  const main = spiral(1500, .062, .98, 1.86, M.spring); barrel.add(main.mesh);

  /* ---------- barrel and centre bridge ---------- */
  L.bridge = layer(17);
  const AL = [-11.7, 7.5], AR = [11.7, 7.5];
  const arms = [AL, AR].flatMap(A => { const s = Math.sign(A[0]); return [curveSDF(B, [s * 6.2, 13.2], A, .62, .5, .8), curveSDF(C, [s * 7.6, .4], A, .7, .5, .8)]; });
  const bridgeF = (x, y) => {
    let d = 1e9; for (const f of arms) d = sd.min(d, f(x, y), 1.1);
    d = sd.min(d, sd.circle(x, y, ...B, 1.45), .9); d = sd.min(d, sd.circle(x, y, ...C, 1.3), .9); d = sd.min(d, sd.circle(x, y, ...MW, .75), .5);
    for (const A of [AL, AR]) d = sd.min(d, sd.circle(x, y, ...A, 1.15), .5);
    return d;
  };
  add(L.bridge, plate(field(bridgeF, [-13.6, -2, 13.6, 11.6], .09), 2.18, 2.58, .11), [M.bridge, M.edge]);
  jewel(L.bridge, ...B, 2.58, .72);
  for (const A of [AL, AR]) { screw(L.bridge, ...A, 2.58, .66); at(add(L.bridge, cyl(.85, -.7, 2.2), M.steel), ...A); }

  /* ---------- motion works ---------- */
  L.motion = layer(24);
  const cannon = layer(0, L.motion, ...C), minuteW = layer(0, L.motion, ...MW), hourW = layer(0, L.motion, ...C);
  pinion(cannon, Z.cannon, .1, 2.66, 2.82); add(cannon, cyl(.34, 2.6, 3.75), M.steel);
  wheel(minuteW, Z.minute, .1, 2.68, 2.8, { n: 4, hub: .5, arm: .22, rim: .2 }); pinion(minuteW, Z.minutePinion, .096, 2.8, 2.99); screw(minuteW, 0, 0, 2.95, .26);
  wheel(hourW, Z.hour, .096, 2.87, 2.98, { n: 4, hub: .62, arm: .24, rim: .22 }); add(hourW, tube(.36, .55, 2.9, 3.4, .03, 48), M.steel);

  /* ---------- power reserve ---------- */
  L.power = layer(20);
  const pr = layer(0, L.power, ...PR);
  add(pr, tube(1.86, 3.02, 2.12, 2.3, .06), M.caseP);
  const SW = 250 * D2R, A0 = Math.PI / 2 + SW / 2;
  const prTex = dialTexture(2048, 160, (g, w, h) => {
    const X = a => ((Math.PI / 2 - a) / TAU + 1) % 1 * w; g.fillStyle = '#17213d'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i <= 24; i++) { const x = X(A0 - SW * i / 24), big = i % 8 === 0; g.fillRect(x - (big ? 4 : 2), 8, big ? 8 : 4, big ? 40 : 26); }
    g.font = '58px Marcellus, serif'; for (const n of [0, 24, 48, 72]) g.fillText(n, X(A0 - SW * n / 72), 104);
  });
  add(pr, polarRing(1.92, 2.96, 2.305, 120), new THREE.MeshStandardMaterial({ map: prTex, normalMap: sun, metalness: .62, roughness: .36 }));
  add(pr, plate(field((x, y) => sd.min(sd.arm(x, y, -1.95, 0, 1.95, 0, .2), sd.circle(x, y, 0, 0, .5), .4), [-2.3, -1, 2.3, 1], .05), 2.12, 2.26, .04), [M.bridge, M.edge]);
  for (const a of [180, 0]) at(add(pr, cyl(.3, -.7, 2.14), M.steel), ...polar(2.4, a * D2R));
  const prHand = layer(0, pr); add(prHand, facetedHand([[-.7, .05], [-.45, .16], [0, .2], [1.0, .12], [2.35, .02]], .09, 2.42), M.blued); add(prHand, cyl(.27, 2.3, 2.56), M.blued);

  /* ---------- fixed wheel, seconds ring ---------- */
  L.fixed = layer(3);
  const FM = 2 * (EA / 1.1) / Z.fixed;
  at(wheel(L.fixed, Z.fixed, FM, .35, .54, { n: 6, hub: 1.0, arm: .5, rim: .5, mat: [M.satin, M.edge] }), ...K);
  for (const a of [165, 285]) screw(L.fixed, ...polar(3.05, a * D2R, ...K), .5, .24);
  L.seconds = layer(29);
  const sr = layer(0, L.seconds, ...K);
  add(sr, tube(5.68, 6.36, 2.28, 2.46, .05, 200), M.caseP);
  const secTex = dialTexture(4096, 80, (g, w, h) => {
    g.fillStyle = '#17213d';
    for (let i = 0; i < 60; i++) { const b = i % 5 === 0; g.fillRect((i / 60 * w - (b ? 5 : 2.5) + w) % w, 0, b ? 10 : 5, b ? 40 : 24); if (!i) g.fillRect(0, 0, 5, 40); }
  });
  add(sr, polarRing(5.73, 6.31, 2.465, 180), new THREE.MeshStandardMaterial({ map: secTex, normalMap: sun, metalness: .62, roughness: .36 }));
  for (const a of [200, 340]) at(add(sr, cyl(.2, -.7, 2.3), M.steel), ...polar(6.05, a * D2R));

  /* ---------- flying tourbillon ---------- */
  const cage = layer(6, root, ...K); L.cage = cage;
  const down = -90 * D2R, pil = [90, 210, 330].map(a => a * D2R);
  const ringF = (x, y) => Math.abs(Math.hypot(x, y) - 5.3) - .22;
  const cBot = layer(0, cage);
  add(cBot, plate(field((x, y) => {
    let d = ringF(x, y); for (const a of [...pil, down]) d = sd.min(d, sd.arm(x, y, 0, 0, ...polar(5.2, a), .34, .2), .5);
    d = sd.min(d, sd.circle(x, y, 0, 0, .8), .4); d = sd.min(d, sd.circle(x, y, 0, -EA, .5), .3); return d;
  }, [-5.8, -5.8, 5.8, 5.8], .07), .72, .87, .035), [M.steel, M.edge]);
  add(cBot, cyl(.36, -1.05, .74), M.steel); pinion(cBot, Z.cagePinion, .15, -.52, -.2).rotation.z = mesh(mesh(0, dir(C, T), Z.centre, Z.thirdPinion), dir(T, K), Z.third, Z.cagePinion);
  for (const a of pil) at(add(cBot, cyl(.2, .84, 2.74), M.steel), ...polar(5.3, a));
  // escape wheel
  const esc = layer(3, cage, 0, -EA);
  add(esc, plate([toShape(escapePts(ER), openings(5, .42, ER * .64, .15, .3))], 1.07, 1.2, .012), [M.steel, M.edge]);
  pinion(esc, Z.escapePinion, FM, .3, .7).rotation.z = mesh(0, down, Z.fixed, Z.escapePinion) - 137.25 * D2R; add(esc, cyl(.09, .25, 1.5, .01), M.steel); add(esc, cyl(.3, 1.0, 1.24, .02), M.giltEdge);
  // pallet fork, drawn in its engaged positions and rotated back to neutral
  const fork = layer(3, cage, 0, -FD);
  const [S1, S2] = STONES;
  for (const S of [S1, S2]) add(fork, plate([toShape(S)], 1.0, 1.27, .01), M.ruby);
  const mid = S => [(S[2][0] + S[3][0]) / 2, (S[2][1] + S[3][1]) / 2], m1 = mid(S1), m2 = mid(S2), tip = FD - RP;
  add(fork, plate(field((x, y) => {
    let d = sd.circle(x, y, 0, 0, .2);
    for (const m of [m1, m2]) d = sd.min(d, sd.arm(x, y, 0, .02, m[0] * 1.03, m[1] + .02, .11, .15), .12);
    d = sd.min(d, sd.arm(x, y, 0, 0, 0, tip - .16, .1, .075), .1); d = sd.min(d, sd.arm(x, y, -.13, tip - .02, .13, tip - .02, .11), .1);
    return sd.max(d, -(sd.box(x, y, 0, tip + .1, .062, .22)), .02);
  }, [-1.5, -1.0, 1.5, 2.0], .02), 1.05, 1.2, .015), [M.steel, M.edge]);
  add(fork, cyl(.07, .87, 1.5, .01), M.steel);
  // banking pins and the cock for escape wheel and fork
  const cock = layer(5, cage);
  const cockF = (x, y) => {
    let d = sd.min(sd.circle(x, y, 0, -EA, .42), sd.circle(x, y, 0, -FD, .36), .3);
    d = sd.min(d, sd.arm(x, y, 0, -EA, 0, -5.2, .16, .2), .3);
    for (const s of [-1, 1]) d = sd.min(d, curveSDFcache(s)(x, y), .3);
    return d;
  };
  const cc = {}; function curveSDFcache(s) { return cc[s] ??= curveSDF([0, -FD], [s * 2.5, -1.7], [s * 4.35, -3.02], .16, .14, .22, 8); }
  add(cock, plate(field(cockF, [-5, -5.8, 5, -1], .045), 1.42, 1.54, .025), [M.satin, M.edge]);
  jewel(cock, 0, -EA, 1.54, .2); jewel(cock, 0, -FD, 1.54, .17);
  for (const [x, y] of [[-4.35, -3.02], [4.35, -3.02], [0, -5.2]]) { at(add(cock, cyl(.17, .86, 1.44), M.steel), x, y); screw(cock, x, y, 1.53, .16); }
  // balance: gilt rim, four arms, timing screws, impulse jewel
  const bal = layer(9, cage);
  add(bal, plate([toShape(circlePts(3.5, 160), openings(4, .55, 3.12, .26, 0, .12))], 1.76, 2.04, .04), [M.gilt, M.giltEdge]);
  for (let i = 0; i < 16; i++) if (i % 4) { const a = i / 16 * TAU, c = add(bal, turned([[1e-4, 0], [.12, 0], [.12, .16], [.09, .2], [1e-4, .2]], 14), M.giltEdge); c.rotation.set(0, Math.PI / 2, 0); const h = new THREE.Group(); h.rotation.z = a; c.position.set(3.48, 0, 1.9); h.add(c); h.userData.bake = 1; bal.add(h); }
  add(bal, cyl(.11, .9, 2.7, .01), M.steel); add(bal, cyl(RP + .13, 1.27, 1.37, .02), M.steel); add(bal, cyl(.3, 2.04, 2.4, .03), M.giltEdge);
  at(add(bal, cyl(.055, 1.03, 1.28, .008), M.ruby), 0, -RP);
  const hsL = layer(13, cage), hair = spiral(620, .045, 2.2, 2.4, M.hair); hsL.add(hair.mesh);
  at(add(hsL, cyl(.13, 2.16, 2.74, .02), M.blued), ...polar(2.5, 30 * D2R));
  // upper cage bridge
  const cTop = layer(18, cage);
  add(cTop, plate(field((x, y) => {
    let d = ringF(x, y); for (const a of pil) d = sd.min(d, sd.arm(x, y, 0, 0, ...polar(5.2, a), .3, .17), .7);
    d = sd.min(d, sd.arm(x, y, 0, 0, ...polar(2.5, 30 * D2R), .16, .16), .4);
    return sd.min(d, sd.circle(x, y, 0, 0, .62), .5);
  }, [-5.8, -5.8, 5.8, 5.8], .06), 2.72, 2.88, .05), [M.black, M.edge]);
  jewel(cTop, 0, 0, 2.88, .36); for (const a of pil) screw(cTop, ...polar(5.3, a), 2.87, .19);
  add(cTop, facetedHand([[5.35, .3], [5.6, .2], [6.28, .015]], .1, 2.88), M.blued);

  /* ---------- minute repeater: two gongs, two hammers ---------- */
  L.gongs = layer(13);
  const gongs = [[15.62, 2.02], [15.9, 1.68]].map(([r, z], i) => { const g = new THREE.TorusGeometry(r, .12, 12, 260, TAU * .955); g.rotateZ((-90 + 10) * D2R); const m = at(add(L.gongs, g, M.steel, true), 0, 0, z); return m; });
  at(add(L.gongs, plate(field((x, y) => sd.box(x, y, 0, 0, .7, .45) - .15, [-1, -1, 1, 1], .05), 1.4, 2.25, .06), [M.satin, M.edge]), ...polar(15.72, -86 * D2R)).rotation.z = 4 * D2R;
  const hammers = [1, -1].map(s => {
    const mir = p => [p[0] * s, p[1]], P = mir(polar(13.3, 233 * D2R)), H = mir(polar(14.5, 218 * D2R)), h = layer(0, L.gongs, ...P);
    const q = [H[0] - P[0], H[1] - P[1]], cv = curveSDF([0, 0], [q[0] * .35 + s * .5, q[1] * .7], q, .42, .3, .5);
    add(h, plate(field((x, y) => sd.min(sd.min(cv(x, y), sd.circle(x, y, 0, 0, .72), .4), sd.circle(x, y, q[0], q[1], .78), .4), [-5, -2, 5, 5], .06), 1.55, 2.15, .1), [M.black, M.edge]);
    screw(h, 0, 0, 2.15, .4); at(add(L.gongs, cyl(.45, -.7, 1.56), M.steel), ...P); h.userData.s = s; return h;
  });

  /* ---------- merge static parts per layer: far fewer draw calls ---------- */
  root.updateMatrixWorld(true);
  for (const g of new Set(layers)) bake(g);

  /* ---------- constant phases ---------- */
  const aCT = dir(C, T), aTK = dir(T, K), aCM = dir(C, MW), aBI = dir(B, ID), aIC = dir(ID, CW);
  let lastN = -1;
  function update(s) {
    // s.steps: escape beats completed; s.disp: seconds shown by the hands; s.wind: arbor turns; s.reserve 0..1
    const sec = s.steps / SPEC.beatsPerSecond;
    cage.rotation.z = -TAU * (sec % 60) / 60;
    esc.rotation.z = (137.25 - 12 * (s.steps % 30)) * D2R;
    fork.rotation.z = s.fork; bal.rotation.z = s.bal;
    const a = -TAU * sec / 3600;
    centre.rotation.z = a % TAU; third.rotation.z = mesh(a, aCT, Z.centre, Z.thirdPinion) % TAU;
    const drum = mesh(a, Math.PI / 2, Z.centrePinion, Z.barrel); barrel.rotation.z = drum % TAU;
    const mh = -TAU * s.disp / 3600, mw = mesh(mh, aCM, Z.cannon, Z.minute);
    cannon.rotation.z = mh % TAU; minuteW.rotation.z = mw % TAU; hourW.rotation.z = mesh(mw, aCM + Math.PI, Z.minutePinion, Z.hour) % TAU;
    const ra = TAU * s.wind, ia = mesh(ra, aBI, Z.ratchet, Z.idler), ca = mesh(ia, aIC, Z.idler, Z.crownWheel);
    ratchet.rotation.z = ra % TAU; idler.rotation.z = ia % TAU; crownW.rotation.z = ca % TAU; stem.rotation.x = s.pulled ? s.setSpin : ca * Z.crownWheel / Z.windingPinion;
    const ph = ((s.wind * Z.ratchet) % 1 + 1) % 1; click.rotation.z = .1 * Math.max(0, Math.sin(Math.PI * ph)) ** 2;
    prHand.rotation.z = A0 - SW * s.reserve - Math.PI / 2;
    // mainspring: fixed length, 12 coils on the wall when empty, 21 on the arbor when full
    const n = 12 + s.reserve * 9; arbor.rotation.z = drum + TAU * n;
    if (Math.abs(n - lastN) > .002) {
      lastN = n; const na = lerp(.6, 20, Math.pow(s.reserve, .92)), nw = Math.max(.4, n - na - 1.2), pit = .148, r0 = 1.5, R = 6.36;
      main.set(i => { const c = i * n; let r; if (c < na) r = r0 + c * pit; else if (c > n - nw) r = R - (n - c) * pit; else { const t = (c - na) / (n - nw - na); r = lerp(r0 + na * pit, R - nw * pit, t * t * (3 - 2 * t)); } return [r, TAU * (n - c)]; });
    }
    hair.set(i => { const u = 1 - i; return [lerp(.3, 2.5, i) - .035 * s.bal * Math.sin(Math.PI * i), 30 * D2R - TAU * 11 * u + s.bal * u * u * (3 - 2 * u)]; });
    for (const h of hammers) h.rotation.z = h.userData.s * .085 * (h.userData.s > 0 ? s.hammer[0] : s.hammer[1]);
    gongs.forEach((g, i) => { g.position.x = s.ring[i] * .035 * Math.sin(s.now * 260); });
  }
  return { L, layers, update, stem, cage, esc: { ER, EA, FD, PD, stones: STONES, FM, CONTACT } };
}

// A coiled flat strip with real width and thickness, re-shaped in place
function spiral(N, th, z0, z1, mat) {
  const pos = new Float32Array(N * 8 * 3), nor = new Float32Array(N * 8 * 3), ix = [];
  for (let i = 0; i < N - 1; i++) for (let f = 0; f < 4; f++) { const a = i * 8 + f * 2, b = a + 8; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(ix);
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.userData.dyn = true;
  return { mesh: m, set(fn) {
    for (let i = 0; i < N; i++) {
      const [r, a] = fn(i / (N - 1)), c = Math.cos(a), s = Math.sin(a), ri = r - th / 2, ro = r + th / 2;
      const V = [[ri, z1, 0, 0, 1], [ro, z1, 0, 0, 1], [ro, z1, c, s, 0], [ro, z0, c, s, 0], [ro, z0, 0, 0, -1], [ri, z0, 0, 0, -1], [ri, z0, -c, -s, 0], [ri, z1, -c, -s, 0]];
      for (let k = 0; k < 8; k++) { const o = (i * 8 + k) * 3, v = V[k]; pos[o] = v[0] * c; pos[o + 1] = v[0] * s; pos[o + 2] = v[1]; nor[o] = v[2]; nor[o + 1] = v[3]; nor[o + 2] = v[4]; }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  } };
}

export function bake(group) {
  const buckets = new Map(), gone = [];
  const take = (m, mat4) => {
    const g0 = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, P = g0.attributes, mats = Array.isArray(m.material) ? m.material : [m.material];
    const parts = Array.isArray(m.material) ? g0.groups : [{ start: 0, count: P.position.count, materialIndex: 0 }];
    for (const { start, count, materialIndex } of parts) {
      const g = new THREE.BufferGeometry();
      for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(n, new THREE.BufferAttribute(P[n] ? P[n].array.slice(start * k, (start + count) * k) : new Float32Array(count * k), k));
      g.applyMatrix4(mat4); const mt = mats[materialIndex]; if (!buckets.has(mt)) buckets.set(mt, []); buckets.get(mt).push(g);
    }
  };
  for (const c of [...group.children]) {
    c.updateMatrix();
    if (c.isMesh && !c.userData.dyn) { take(c, c.matrix); gone.push(c); }
    else if (c.userData.bake) { for (const m of c.children) { m.updateMatrix(); take(m, c.matrix.clone().multiply(m.matrix)); } gone.push(c); }
  }
  gone.forEach(c => group.remove(c));
  for (const [mt, gs] of buckets) { const m = new THREE.Mesh(weld(mergeGeometries(gs)), mt); m.castShadow = m.receiveShadow = true; group.add(m); }
}
