// Procedural finishes and studio lighting. No image files.
import * as THREE from 'three';
import { TAU, clamp } from './geo.js';

export function canvas(w, h, draw) { const c = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h }) : new OffscreenCanvas(w, h); draw(c.getContext('2d'), w, h); return c; }
export function texture(c, { repeat, srgb = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
  if (repeat) t.repeat.set(...repeat); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function normalCanvas(w, h, fn) {
  return canvas(w, h, g => {
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [nx, ny] = fn(x, y), i = 4 * (y * w + x), l = 1 / Math.hypot(nx, ny, 1);
      im.data[i] = 127.5 + 127.5 * nx * l; im.data[i + 1] = 127.5 - 127.5 * ny * l; im.data[i + 2] = 127.5 + 127.5 * l; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  });
}
// Côtes de Genève: each stripe is a shallow tilt, so neighbouring stripes catch the light in turn
const geneva = () => {
  const n = Float32Array.from({ length: 256 }, () => Math.random() - .5);
  return normalCanvas(256, 128, (x, y) => { const s = y / 128; return [n[(x * 3 + y) & 255] * .012, (s - .5) * .5 + n[(y * 7) & 255] * .05]; });
};
// Perlage: overlapping brushed circles. Fine grooves tilt both ways, so each spot glints in a bow tie
const perlage = () => {
  const S = 768, c = 6, step = S / c, R = step * .74, n = Float32Array.from({ length: 512 }, () => Math.random() * 2 - 1);
  return normalCanvas(S, S, (x, y) => {
    let o = [0, 0];
    for (let j = Math.floor(y / step) - 1; j <= y / step + 1; j++) for (let i = Math.floor(x / step) - 1; i <= x / step + 1; i++) {
      const dx = x - (i + .5) * step, dy = y - (j + .5) * step; if (dx * dx + dy * dy > R * R) continue;
      const r = Math.hypot(dx, dy) + .01, rim = Math.max(0, r / R - .9) * .4, q = r * 1.6, f = q | 0, g = n[f & 511] + (n[(f + 1) & 511] - n[f & 511]) * (q - f);
      const k = .30 * g + rim; o = [dx / r * k, dy / r * k];
    }
    return o;
  });
};
// Frosted, hand-grained surface
const frost = () => normalCanvas(256, 256, () => [(Math.random() - .5) * .3, (Math.random() - .5) * .3]);
const brushed = () => {
  const n = Float32Array.from({ length: 512 }, () => Math.random() - .5);
  return normalCanvas(64, 512, (x, y) => [0, n[y] * .16]);
};
// Circular graining, centred on each wheel: turns with it and throws a rotating glint
const circular = () => { const n = Float32Array.from({ length: 1024 }, () => Math.random() * 2 - 1); return normalCanvas(1024, 1024, (x, y) => { const dx = x - 511.5, dy = y - 511.5, r = Math.hypot(dx, dy) + .01, q = r * 1.9, f = q | 0, g = n[f & 1023] + (n[(f + 1) & 1023] - n[f & 1023]) * (q - f); return [dx / r * g * .3, dy / r * g * .3]; }); };
// Snailing: a spiral of shallow arcs, the classic finish for ratchet wheels
const snail = () => normalCanvas(768, 768, (x, y) => { const dx = x - 383.5, dy = y - 383.5, r = Math.hypot(dx, dy) + .01, k = Math.sin(r * 1.0 + Math.atan2(dy, dx) * 6) * .2 + (Math.random() - .5) * .1; return [dx / r * k, dy / r * k]; });
// Handling marks: polished metal is never perfectly even. Green channel drives roughness
const smudge = () => canvas(1024, 512, (g, w, h) => {
  g.fillStyle = 'rgb(150,150,150)'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { const x = Math.random() * w, y = Math.random() * h, r = 30 + Math.random() * 110, d = g.createRadialGradient(x, y, 0, x, y, r), c = Math.random() < .5 ? '205,205,205' : '120,120,120'; d.addColorStop(0, `rgba(${c},.2)`); d.addColorStop(1, `rgba(${c},0)`); g.fillStyle = d; g.fillRect(0, 0, w, h); }
  g.lineCap = 'round'; for (let i = 0; i < 260; i++) { const x = Math.random() * w, y = Math.random() * h, t = Math.random() * 6.3, l = 6 + Math.random() * 46; g.strokeStyle = `rgba(235,235,235,${.05 + Math.random() * .22})`; g.lineWidth = .5 + Math.random() * .6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(t) * l * .5 + 2, y + Math.sin(t) * l * .5, x + Math.cos(t) * l, y + Math.sin(t) * l); g.stroke(); }
});
export const sunray = () => { const n = Float32Array.from({ length: 2048 }, () => Math.random() - .5); return texture(normalCanvas(2048, 4, x => [n[x] * .1, 0]), { aniso: 16 }); };
export function materials() {
  const P = o => new (o.clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ metalness: 1, roughness: .2, ...o });
  const gen = geneva(), per = perlage(), br = brushed(), fr = frost(), sm = smudge();
  const centred = (c, mm) => { const t = texture(c, { repeat: [1 / mm, 1 / mm], aniso: 16 }); t.offset.set(.5, .5); return t; }, rough = (u, v) => texture(sm, { repeat: [u, v] });
  const M = {
    steel: P({ color: '#d4d6d9', roughness: .13 }),
    satin: P({ color: '#b9bcc0', roughness: .34, normalMap: texture(br, { repeat: [.3, .22] }), normalScale: new THREE.Vector2(.7, .7) }),
    black: P({ color: '#d0d2d6', roughness: .22, normalMap: texture(br, { repeat: [.3, .3] }), normalScale: new THREE.Vector2(.45, .45) }),                   // black-polished steel
    bridge: P({ color: '#d2cfc9', roughness: .3, roughnessMap: rough(.05, .1), normalMap: texture(gen, { repeat: [.4, .62] }), normalScale: new THREE.Vector2(.28, .28) }),
    back: P({ color: '#bcbab6', roughness: .25, normalMap: texture(gen, { repeat: [.4, .42] }), normalScale: new THREE.Vector2(.3, .3) }),
    main: P({ color: '#6b6c72', roughness: .3, normalMap: texture(per, { repeat: [.185, .185], aniso: 16 }), normalScale: new THREE.Vector2(.6, .6) }),
    hand: P({ color: '#f6c19c', roughness: .24 }),
    ruth: P({ color: '#43454b', roughness: .38, normalMap: texture(fr, { repeat: [.5, .5] }), normalScale: new THREE.Vector2(.5, .5) }),
    edge: P({ color: '#eae8e4', roughness: .07 }),
    gilt: P({ color: '#ecc07a', roughness: .27, normalMap: centred(circular(), 16), normalScale: new THREE.Vector2(.13, .13) }),
    snail: P({ color: '#c6c8cc', roughness: .22, normalMap: centred(snail(), 12), normalScale: new THREE.Vector2(.55, .55) }),
    giltEdge: P({ color: '#eec079', roughness: .13 }),
    blued: P({ color: '#2542a6', roughness: .17, clearcoat: .5, clearcoatRoughness: .05 }),
    ruby: P({ color: '#c30f35', metalness: 0, roughness: .03, clearcoat: 1, emissive: '#7a0018', emissiveIntensity: .45, ior: 1.77 }),
    spring: P({ color: '#c9ced6', roughness: .2, side: THREE.DoubleSide }),
    hair: P({ color: '#3f62cf', roughness: .2, side: THREE.DoubleSide }),
    dark: P({ color: '#17181b', roughness: .5 }),
    caseP: P({ color: '#dfdfde', roughness: .16, roughnessMap: rough(6, 2) }),
    caseS: P({ color: '#c3c4c5', roughness: .33, normalMap: texture(br, { repeat: [.25, .18] }), normalScale: new THREE.Vector2(.5, .5) }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#000', metalness: 0, roughness: .01, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, ior: 1.77, specularColor: '#9fb4ff', envMapIntensity: .3 }),
  };
  return M;
}
// Dial metal: salmon with a fine sunray grain. `print` draws the numerals and track in ring space.
export function dialTexture(w, h, print) {
  return texture(canvas(w, h, g => {
    g.fillStyle = '#e3a288'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) { g.fillStyle = Math.random() < .5 ? `rgba(255,232,215,${Math.random() * .055})` : `rgba(120,50,30,${Math.random() * .04})`; g.fillRect(x, 0, 2, h); }
    print(g, w, h);
  }), { srgb: true, aniso: 16 });
}
// Alligator leather: broad rectangular scales in staggered rows, soft creases, fine pores
export function leather() {
  const W = 512, H = 1024, cells = [], rows = 18, cols = 6;
  const rnd = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s) - .5; };
  for (let j = -1; j <= rows; j++) for (let i = -1; i <= cols; i++) { const jy = (j + rows) % rows; (cells[j + 1] ??= []).push([(i + .5 + (jy % 2 ? .25 : -.25) + rnd(i, jy) * .3) / cols * W, (j + .5 + rnd(i + 9, jy) * .26) / rows * H]); }
  const ht = new Float32Array(W * H), sx = cols / W, sy = rows / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let a = 1e9, b = 1e9; const wx = x + Math.sin(y * .05) * 3, wy = y + Math.sin(x * .045) * 3;
    const row = Math.floor(wy * sy) + 1;
    for (let r = Math.max(0, row - 1); r <= Math.min(rows + 1, row + 1); r++) for (const [cx, cy] of cells[r]) { const u = Math.abs(wx - cx) * sx, v = Math.abs(wy - cy) * sy; if (u > 1.6 || v > 1.6) continue; const d = Math.cbrt(u * u * u + v * v * v); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    const e = clamp((b - a) / .2); ht[y * W + x] = e * e * (3 - 2 * e) + (Math.random() - .5) * .07 + Math.sin(x * .55 + Math.sin(y * .13 + x * .02) * 2.4) * Math.sin(y * .37 + Math.sin(x * .09) * 2) * .035;
  }
  const at = (x, y) => ht[((y + H) % H) * W + (x + W) % W];
  const n = normalCanvas(W, H, (x, y) => [(at(x - 1, y) - at(x + 1, y)) * 1.7, (at(x, y - 1) - at(x, y + 1)) * 1.7]);
  const shade = (lo, hi) => canvas(W, H, g => { const im = g.createImageData(W, H); for (let i = 0; i < W * H; i++) { const k = 255 * (lo + (hi - lo) * clamp(ht[i])); im.data.set([k, k, k, 255], i * 4); } g.putImageData(im, 0, 0); });
  return { normal: texture(n), map: texture(shade(.66, 1), { srgb: true }), rough: texture(shade(1, .74)) };
}
// Contact shadows on the plate: the soft dark under every wheel, bridge and ring
export function contactMap(draw) {
  const S = 1024, mm = S / 37.2;
  const t = texture(canvas(S, S, g => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.translate(S / 2, S / 2); g.scale(mm, -mm); g.lineCap = 'round';
    const soft = (blur, alpha, fn) => { g.save(); g.shadowColor = `rgba(0,0,0,${alpha})`; g.shadowBlur = blur * mm; g.shadowOffsetX = 4 * S; g.translate(-4 * S / mm, 0); g.fillStyle = g.strokeStyle = '#000'; g.beginPath(); fn(g); g.restore(); };
    draw(soft);
  }), { repeat: [1 / 37.2, 1 / 37.2] }); t.offset.set(.5, .5); return t;
}
// Strap lining. Everything is a height map in millimetres at 100 px/mm: calf grain and pores, and on the piece nearest the
// case a maker's mark. The mark is blind-stamped: no ink or foil, only leather pushed down with a slightly raised lip
export const LINING = { px: 100, tile: 10.24, w: 22 };
export function lining(name, length) {
  const T = 1024, G = new Float32Array(T * T), tone = new Float32Array(T * T);
  const noise = (cell, amp, out) => {
    const n = T / cell, v = Float32Array.from({ length: n * n }, () => Math.random() * 2 - 1);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const i = x / cell | 0, j = y / cell | 0; let u = x / cell - i, w = y / cell - j; u *= u * (3 - 2 * u); w *= w * (3 - 2 * w); const i1 = (i + 1) % n, j1 = (j + 1) % n;
      out[y * T + x] += amp * ((v[j * n + i] * (1 - u) + v[j * n + i1] * u) * (1 - w) + (v[j1 * n + i] * (1 - u) + v[j1 * n + i1] * u) * w);
    }
  };
  noise(8, .002, G); noise(16, .0036, G); noise(32, .0032, G); noise(16, .012, tone); noise(256, .01, tone);
  for (let k = 0; k < 420; k++) { const cx = Math.random() * T | 0, cy = Math.random() * T | 0, r = 1.3 + Math.random() * 1.1; for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) { const i = ((cy + y + T) % T) * T + (cx + x + T) % T, q = Math.exp(-(x * x + y * y) / (r * r)); G[i] -= .0045 * q; tone[i] -= .035 * q; } }
  const W = name ? LINING.w * LINING.px : T, H = name ? Math.round(length * LINING.px) : T, blur = (src, r) => {
    let p = src; for (let pass = 0; pass < 2; pass++) for (const [n, m, sn, sm] of [[W, H, 1, W], [H, W, W, 1]]) { const o = new Float32Array(W * H), k = 1 / (2 * r + 1); for (let j = 0; j < m; j++) { let sum = 0; for (let i = 0; i < n + r; i++) { if (i < n) sum += p[j * sm + i * sn]; if (i > 2 * r) sum -= p[j * sm + (i - 2 * r - 1) * sn]; if (i >= r) o[j * sm + (i - r) * sn] = sum * k; } } p = o; }
    return p;
  };
  let sunk = null, lip = null;
  if (name) {
    const line = (g, text, em, track, up) => { // letter by letter, so the spacing is the same in every browser
      g.font = `${em * LINING.px}px Marcellus, serif`; const w = [...text].map(c => g.measureText(c).width), gap = track * em * LINING.px; let x = (W - w.reduce((p, c) => p + c, 0) - gap * (w.length - 1)) / 2;
      [...text].forEach((c, i) => { g.fillText(c, x, H - up * LINING.px); x += w[i] + gap; });
    };
    const d = canvas(W, H, g => { g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; line(g, name.toUpperCase(), 2, .2, 9.1); line(g, 'ALLIGATOR', .92, .26, 7.5); }).getContext('2d').getImageData(0, 0, W, H).data;
    const m = new Float32Array(W * H); for (let i = 0; i < m.length; i++) m[i] = d[i * 4] / 255; sunk = blur(m, 2); lip = blur(m, 12);
  }
  const h = new Float32Array(W * H), wrap = T - 1; // both pieces read the grain from the same corner, so they join without a seam
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, q = ((y - H) & wrap) * T + (x & wrap); h[i] = sunk ? G[q] * (1 - .6 * sunk[i]) - .1 * (1.12 * sunk[i] - .3 * lip[i]) : G[q]; }
  const at = (x, y) => name ? h[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))] : h[(y & wrap) * W + (x & wrap)], sl = LINING.px / 2;
  const normal = normalCanvas(W, H, (x, y) => [(at(x - 1, y) - at(x + 1, y)) * sl, (at(x, y - 1) - at(x, y + 1)) * sl]);
  const paint = fn => canvas(W, H, g => { const im = g.createImageData(W, H), o = im.data; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; fn(o, i * 4, tone[((y - H) & wrap) * T + (x & wrap)], sunk ? sunk[i] : 0); o[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); });
  const map = paint((o, i, t, f) => { const k = (1 + t) * (1 - .4 * f); o[i] = 164 * k; o[i + 1] = 103 * k * (1 - .05 * f); o[i + 2] = 73 * k * (1 - .08 * f); }), rough = paint((o, i, t, f) => { o[i + 1] = 235 * (1 - .28 * f) - 200 * t; });
  return { map: texture(map, { srgb: true, aniso: 16 }), roughnessMap: texture(rough, { aniso: 16 }), normalMap: texture(normal, { aniso: 16 }) };
}
