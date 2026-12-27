// Geometry toolkit: real gear profiles, and organic plates cut from signed distance fields.
import * as THREE from 'three';
import { toCreasedNormals, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;
export const D2R = Math.PI / 180;
export const polar = (r, a, cx = 0, cy = 0) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- signed distance helpers (negative = metal) ---------- */
export const sd = {
  circle: (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r,
  // a capsule whose radius tapers from ra to rb
  arm(x, y, ax, ay, bx, by, ra, rb = ra) {
    const dx = bx - ax, dy = by - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
    return Math.hypot(x - ax - dx * t, y - ay - dy * t) - lerp(ra, rb, t);
  },
  box: (x, y, cx, cy, hx, hy) => Math.max(Math.abs(x - cx) - hx, Math.abs(y - cy) - hy),
  min(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; },
  max(a, b, k) { return -sd.min(-a, -b, k); },
};
// quadratic curve flattened to tapered arms; radii given at start, middle, end
export function curveSDF(p0, p1, p2, r0, r1, r2, n = 14) {
  const P = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    P.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
      u * u * r0 + 2 * u * t * r1 + t * t * r2]);
  }
  return (x, y) => {
    let d = 1e9;
    for (let i = 0; i < n; i++) d = Math.min(d, sd.arm(x, y, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1], P[i][2], P[i + 1][2]));
    return d;
  };
}

/* ---------- marching squares: field -> closed loops, metal on the left ---------- */
export function contour(f, x0, y0, x1, y1, h) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1;
  const v = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[j * nx + i] = f(x0 + i * h, y0 + j * h) || 1e-9;
  const next = new Map();
  const T = { 1: ['BL'], 2: ['RB'], 4: ['TR'], 8: ['LT'], 3: ['RL'], 6: ['TB'], 12: ['LR'], 9: ['BT'], 7: ['TL'], 11: ['RT'], 13: ['BR'], 14: ['LB'], 5: ['BL', 'TR'], 10: ['RB', 'LT'] };
  const id = (e, i, j) => e === 'B' ? 2 * (j * nx + i) : e === 'T' ? 2 * ((j + 1) * nx + i) : e === 'L' ? 2 * (j * nx + i) + 1 : 2 * (j * nx + i + 1) + 1;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = (v[j * nx + i] < 0 ? 1 : 0) | (v[j * nx + i + 1] < 0 ? 2 : 0) | (v[(j + 1) * nx + i + 1] < 0 ? 4 : 0) | (v[(j + 1) * nx + i] < 0 ? 8 : 0);
    if (T[c]) for (const s of T[c]) next.set(id(s[0], i, j), id(s[1], i, j));
  }
  const point = e => {
    const k = e >> 1, i = k % nx, j = (k / nx) | 0, a = v[k], b = e & 1 ? v[k + nx] : v[k + 1], t = a / (a - b);
    return e & 1 ? [x0 + i * h, y0 + (j + t) * h] : [x0 + (i + t) * h, y0 + j * h];
  };
  const loops = [];
  while (next.size) {
    const start = next.keys().next().value; let e = start; const L = [];
    while (next.has(e)) { L.push(point(e)); const n = next.get(e); next.delete(e); e = n; }
    if (e === start && L.length > 6) loops.push(simplify(L, h * 0.035));
  }
  return loops;
}
function simplify(P, tol) {
  const out = [P[0]]; let a = 0;
  for (let i = 2; i < P.length; i++) {
    const [ax, ay] = P[a], [bx, by] = P[i], L = Math.hypot(bx - ax, by - ay) || 1;
    let bad = L > tol * 260;
    for (let k = a + 1; k < i && !bad; k++) bad = Math.abs((bx - ax) * (ay - P[k][1]) - (ax - P[k][0]) * (by - ay)) / L > tol;
    if (bad) { out.push(P[i - 1]); a = i - 1; }
  }
  return out;
}
const area = L => { let s = 0; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const inside = (p, L) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const a = L[i], b = L[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const V = L => L.map(p => new THREE.Vector2(p[0], p[1]));
export function toShape(outer, holes = []) {
  const s = new THREE.Shape(V(outer)); for (const h of holes) s.holes.push(new THREE.Path(V(h))); return s;
}
export function shapesFrom(loops) {
  const outer = loops.filter(l => area(l) > 0), holes = loops.filter(l => area(l) <= 0);
  return outer.map(o => toShape(o, holes.filter(h => inside(h[0], o))));
}
export const field = (f, box, h) => shapesFrom(contour(f, ...box, h));

/* ---------- extrusion with a polished bevel (anglage) ---------- */
export function plate(shapes, z0, z1, bevel = 0.05, crease = 0.5) {
  const g = new THREE.ExtrudeGeometry(shapes, { depth: z1 - z0 - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 48, steps: 1 });
  g.translate(0, 0, z0 + bevel);
  const n = toCreasedNormals(g, crease);
  n.groups = g.groups.map(x => ({ ...x }));
  return n;
}
export const circlePts = (r, n = 96, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => polar(r, i / n * TAU, cx, cy));

/* ---------- gears: tooth 0 is centred on angle 0 ---------- */
export function gearPts(Z, m, pinion = false) {
  const r = Z * m / 2, w = (pinion ? 0.37 : 0.47) * Math.PI / Z, tip = r + m * (pinion ? 0.72 : 1.18), root = r - m * (pinion ? 1.45 : 1.35), h = tip - r;
  const prof = [[root, 1.05], [r, 1], [r + h * .42, .84], [r + h * .76, .54], [r + h * .95, .24]];
  const P = [];
  for (let i = 0; i < Z; i++) {
    const a = i / Z * TAU;
    for (const [q, k] of prof) P.push(polar(q, a - w * k));
    P.push(polar(tip, a));
    for (let k = 4; k >= 0; k--) P.push(polar(prof[k][0], a + w * prof[k][1]));
    P.push(polar(root - m * .12, a + Math.PI / Z));
  }
  return P;
}
// angle of gear B so that its gap receives A's tooth; alpha = direction from A to B
export const mesh = (a, alpha, ZA, ZB) => alpha + Math.PI + Math.PI / ZB + (alpha - a) * ZA / ZB;

// Swiss lever escape wheel: 15 club teeth, undercut so only the tip meets the ruby. Turns clockwise.
export function escapePts(R, Z = 15) {
  const P = [], d = D2R, b = R * .78;
  for (let i = Z - 1; i >= 0; i--) {
    const a = -i / Z * TAU;
    P.push(polar(R, a), polar(R * 1.012, a + 1.2 * d), polar(R * .955, a + 3.2 * d), polar(R * .87, a + 5.6 * d), polar(R * .8, a + 9.5 * d), polar(b, a + 13 * d), polar(b, a + 22 * d), polar(R * .82, a + 24 * d + 4.2 * d), polar(R * .91, a + 24 * d + 2 * d));
  }
  return P;
}
// spoke openings, softened at the corners
export function openings(n, rIn, rOut, arm, twist = 0, k = rOut * .07) {
  const f = (x, y) => {
    const r = Math.hypot(x, y), a0 = Math.atan2(y, x) + twist * (r - rIn) / (rOut - rIn);
    const s = TAU / n, a = ((a0 + s / 2) % s + s) % s - s / 2;
    const spoke = r * Math.abs(Math.sin(clamp(a, -1.57, 1.57)));
    return sd.max(sd.max(rIn - r, r - rOut, k), arm / 2 - spoke, k);
  };
  const b = rOut * 1.05;
  return contour(f, -b, -b, b, b, rOut / 70);
}
// faceted leaf hand: two slopes meeting on a ridge. prof = [[y, halfWidth], ...]
export function facetedHand(prof, h, z = 0) {
  const p = [], tri = (...v) => { for (const q of v) p.push(...q); };
  for (let i = 0; i < prof.length - 1; i++) {
    const [y0, w0] = prof[i], [y1, w1] = prof[i + 1];
    const H0 = z + h * Math.min(1, w0 / .25), H1 = z + h * Math.min(1, w1 / .25);
    const L0 = [-w0, y0, z], L1 = [-w1, y1, z], R0 = [w0, y0, z], R1 = [w1, y1, z], C0 = [0, y0, H0], C1 = [0, y1, H1];
    tri(L0, C0, C1, L0, C1, L1, C0, R0, R1, C0, R1, C1, L0, L1, R1, L0, R1, R0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2));
  return g;
}
// flip the winding if a closed solid came out inside-out
function outward(g) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, a = new THREE.Vector3(), b = a.clone(), c = a.clone(); let v = 0;
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); v += a.dot(b.cross(c)); }
  if (v < 0) for (const at of [p, g.attributes.uv]) for (let i = 0; i < p.count; i += 3) for (let k = 0; k < at.itemSize; k++) { const q = at.array, u = (i + 1) * at.itemSize + k, w = (i + 2) * at.itemSize + k, t = q[u]; q[u] = q[w]; q[w] = t; }
  g.deleteAttribute("normal"); g.computeVertexNormals(); return g;
}
// lathe around the z axis from [r, z] points; hard creases are kept
export function turned(pts, seg = 160, crease = 0.45) {
  let g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
  g.rotateX(Math.PI / 2);
  return toCreasedNormals(outward(g), crease);
}
// flat ring with polar UVs: u runs clockwise from 12 o'clock, v from inside to outside
export function polarRing(r0, r1, z, seg = 240, flip = false) {
  const p = [], uv = [], ix = [];
  for (let i = 0; i <= seg; i++) for (const [r, v] of [[r0, 0], [r1, 1]]) {
    const a = Math.PI / 2 - (flip ? -1 : 1) * i / seg * TAU; p.push(r * Math.cos(a), r * Math.sin(a), z); uv.push(i / seg, v);
  }
  for (let i = 0; i < seg; i++) { const a = 2 * i; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}
// Share identical corners so the graphics card transforms each one once. Open-addressed hash, fast enough for load time
export function weld(g) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, n = P.length / 3;
  let size = 1; while (size < n * 2) size <<= 1; const table = new Int32Array(size).fill(-1), index = new Uint32Array(n), q = new Int32Array(n * 8), keep = new Uint32Array(n); let count = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 8; for (let k = 0; k < 3; k++) { q[o + k] = Math.round(P[i * 3 + k] * 5e3); q[o + 3 + k] = Math.round(N[i * 3 + k] * 120); } q[o + 6] = Math.round(U[i * 2] * 5e3); q[o + 7] = Math.round(U[i * 2 + 1] * 5e3);
    let h = 17; for (let k = 0; k < 8; k++) h = Math.imul(h ^ q[o + k], 0x9E3779B1) ^ (h >>> 13); h &= size - 1;
    for (;;) { const j = table[h]; if (j < 0) { table[h] = i; keep[count] = i; index[i] = count++; break; } let same = true; for (let k = 0; k < 8 && same; k++) same = q[j * 8 + k] === q[o + k]; if (same) { index[i] = index[j]; break; } h = (h + 1) & (size - 1); }
  }
  const out = new THREE.BufferGeometry(), pick = (A, s) => { const B = new Float32Array(count * s); for (let i = 0; i < count; i++) for (let k = 0; k < s; k++) B[i * s + k] = A[keep[i] * s + k]; return new THREE.BufferAttribute(B, s); };
  out.setAttribute('position', pick(P, 3)); out.setAttribute('normal', pick(N, 3)); out.setAttribute('uv', pick(U, 2)); out.setIndex(new THREE.BufferAttribute(index, 1)); return out;
}
export { mergeGeometries, toCreasedNormals };
