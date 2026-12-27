// Case, crystal, dial ring, hands, crown and strap.
import * as THREE from 'three';
import { TAU, D2R, polar, lerp, sd, curveSDF, field, toShape, plate, circlePts, facetedHand, turned, polarRing, mergeGeometries } from './geo.js';
import { canvas, texture, dialTexture, leather, lining, LINING, normalCanvas, sunray } from './materials.js';
import { bake } from './movement.js';

const NAME = 'Sohail'; // engraved at the top of the case back rim, and pressed into the lining of the upper strap

export function buildCase(M, root) {
  const layers = [], L = {};
  const layer = (ez, parent = root) => { const g = new THREE.Group(); g.userData = { ez }; parent.add(g); layers.push(g); return g; };
  const add = (g, geo, mat, dyn) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.userData.dyn = dyn; g.add(m); return m; };

  /* case middle and lugs */
  L.middle = layer(-26);
  add(L.middle, turned([[18.45, -3.7], [19.7, -3.7], [20.55, -3.1], [20.9, -1.8], [21, -.4], [20.9, 1.2], [20.6, 2.45], [20.2, 2.75], [18.45, 2.75], [18.45, -3.7]], 256, .3), M.caseS);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) add(L.middle, lug(sx), M.caseP).rotation.z = sy < 0 ? Math.PI : 0;

  /* bezel, crystals, case back */
  L.bezel = layer(46);
  add(L.bezel, turned([[18.42, 2.76], [20.25, 2.76], [20.5, 3.0], [20.35, 3.5], [19.95, 4.0], [19.45, 4.5], [19.1, 4.62], [18.9, 4.5], [18.42, 3.2], [18.42, 2.76]], 256, .3), M.caseP);
  L.glass = layer(54);
  const dome = []; for (let i = 0; i <= 14; i++) dome.push([18.9 * i / 14 + 1e-4, 5.05 - .55 * (i / 14) ** 2]);
  const gl = add(L.glass, turned([...dome.reverse(), [1e-4, 4.4]], 128, 1), M.glass, true); gl.castShadow = gl.receiveShadow = false; gl.renderOrder = 5;
  L.caseback = layer(-40);
  add(L.caseback, turned([[16.7, -4.7], [17.1, -4.95], [19.3, -4.95], [19.9, -4.5], [19.9, -3.72], [16.7, -3.72], [16.7, -4.7]], 256, .3), M.caseP);
  const engrave = (g, w, h) => { // name at 12 o'clock, where the strip wraps round, so it is drawn at both ends
    g.font = '74px Marcellus, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const put = (t, x) => { g.save(); g.translate(x, h / 2 + 4); g.scale((2 / h) / (TAU * 18.2 / w), 1); g.fillText(t, 0, 0); g.restore(); }; // undo the strip's squeeze round the ring
    ['Flying tourbillon', 'Minute repeater', 'Power reserve 72 hours', '18 000 vibrations per hour'].forEach((t, i) => put(t, w * (i + .5) / 4));
    for (const x of [0, w]) put(NAME, x);
  };
  const eng = texture(canvas(8192, 128, (g, w, h) => {
    g.fillStyle = '#c9cacb'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '90,90,95'},${Math.random() * .07})`; g.fillRect(x, 0, 1, h); }
    g.fillStyle = '#33363d'; engrave(g, w, h);
  }), { srgb: true, aniso: 16 });
  const cutBits = canvas(8192, 128, (g, w, h) => { g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.filter = 'blur(.9px)'; engrave(g, w, h); }).getContext('2d').getImageData(0, 0, 8192, 128).data;
  const depth = (x, y) => -cutBits[(Math.min(127, Math.max(0, y)) * 8192 + (x & 8191)) * 4] / 255 * 1.7; // in pixels, about .025 mm
  const engN = texture(normalCanvas(8192, 128, (x, y) => [(depth(x - 1, y) - depth(x + 1, y)) / 2, (depth(x, y - 1) - depth(x, y + 1)) / 2]), { aniso: 16 });
  add(L.caseback, polarRing(17.2, 19.2, -4.955, 256, true), new THREE.MeshStandardMaterial({ map: eng, normalMap: engN, metalness: .9, roughness: .3 }));
  const gb = add(L.caseback, turned([[1e-4, -4.6], [16.7, -4.5], [16.7, -4.3], [1e-4, -4.3]], 128, 1), M.glass, true); gb.castShadow = gb.receiveShadow = false; gb.renderOrder = 5;

  /* salmon chapter ring */
  L.dial = layer(34);
  add(L.dial, turned([[16.3, 2.3], [18.4, 2.3], [18.4, 2.52], [16.42, 2.52], [16.3, 2.4], [16.3, 2.3]], 256, .3), M.caseP);
  const ink = '#17213d';
  const tex = dialTexture(8192, 152, (g, w, h) => {
    const y = r => (1 - (r - 16.4) / 1.96) * h; g.fillStyle = ink;
    g.fillRect(0, y(18.12), w, 3); g.fillRect(0, y(17.62), w, 3);
    for (let i = 0; i < 300; i++) { const x = i / 300 * w, b = i % 25 === 0, m = i % 5 === 0, t = b ? 15 : m ? 6 : 3; for (const o of i ? [0] : [0, w]) g.fillRect(x + o - t / 2, y(18.12), t, y(m ? 17.62 : 17.9) - y(18.12)); }
  });
  add(L.dial, polarRing(16.4, 18.36, 2.526, 256), new THREE.MeshStandardMaterial({ map: tex, normalMap: sunray(), metalness: .62, roughness: .34 }));
  const bar = facetedHand([[15.0, .03], [15.12, .2], [17.36, .26], [17.42, .1]], .34, 2.53);
  for (let i = 0; i < 12; i++) for (const o of i ? [0] : [-1.15, 1.15]) add(L.dial, bar, M.blued).rotation.z = -i * 30 * D2R + o * D2R;
  for (let i = 0; i < 4; i++) { const m = add(L.dial, new THREE.BoxGeometry(1.6, .8, .5), M.steel); const p = polar(17.6, (45 + 90 * i) * D2R); m.position.set(...p, 2.05); m.rotation.z = (45 + 90 * i) * D2R; }

  /* faceted leaf hands in blued steel */
  L.hands = layer(41);
  const hourHand = new THREE.Group(), minuteHand = new THREE.Group(); L.hands.add(hourHand, minuteHand);
  add(hourHand, facetedHand([[-2.6, .06], [-1.7, .34], [-.6, .26], [0, .3], [1.2, .26], [5.6, .74], [10.1, .015]], .2, 3.14), M.hand); add(hourHand, turned([[.3, 3.1], [.95, 3.1], [.95, 3.3], [.85, 3.38], [.3, 3.38], [.3, 3.1]], 48), M.hand);
  add(minuteHand, facetedHand([[-3.4, .05], [-2.3, .28], [-.6, .2], [0, .24], [1.4, .2], [8.4, .56], [15.9, .012]], .18, 3.5), M.hand); add(minuteHand, turned([[1e-4, 3.46], [.74, 3.46], [.74, 3.64], [.62, 3.72], [1e-4, 3.72]], 48), M.hand); add(minuteHand, turned([[1e-4, 3.7], [.4, 3.7], [.4, 3.82], [.3, 3.9], [1e-4, 3.92]], 32), M.steel);

  /* crown with a sapphire cabochon */
  const crown = new THREE.Group(); crown.position.set(21, 0, -1.25); L.middle.add(crown);
  const flute = Array.from({ length: 360 }, (_, i) => polar(2.72 + .11 * Math.cos(36 * i / 360 * TAU), i / 360 * TAU));
  const turn = new THREE.Group(); turn.rotation.y = Math.PI / 2; crown.add(turn);
  const spin = new THREE.Group(); turn.add(spin);
  add(spin, plate([toShape(flute)], .35, 3.0, .16, .9), [M.caseP, M.caseP]);
  add(spin, turned([[1e-4, 0], [1.5, 0], [1.5, .4], [1e-4, .4]], 48), M.steel); add(spin, turned([[1e-4, 2.9], [2.3, 2.9], [2.1, 3.2], [1.5, 3.32], [1e-4, 3.32]], 64), M.caseP);
  const cab = add(spin, new THREE.SphereGeometry(1.42, 48, 20, 0, TAU, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#10309e', roughness: .02, clearcoat: 1, emissive: '#06145c', emissiveIntensity: .5 })); cab.rotation.x = Math.PI / 2; cab.scale.y = .55; cab.position.z = 3.28;
  const crownHit = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 7), new THREE.MeshBasicMaterial({ visible: false })); crownHit.rotation.z = Math.PI / 2; crownHit.position.x = 2; crown.add(crownHit);

  /* repeater slide on the left flank */
  const slide = new THREE.Group(); L.middle.add(slide);
  const sl = add(slide, plate(field((x, y) => Math.max(Math.abs(Math.hypot(x, y) - 21.1) - .75, (Math.abs(Math.atan2(y, -x)) * 21 - 2.6)) - .12, [-22.4, -3.4, -19.6, 3.4], .06), -1.3, .5, .22), [M.caseP, M.caseP], true);
  for (let i = -3; i <= 3; i++) { const b = add(slide, new THREE.BoxGeometry(.14, .3, 1.2), M.caseP, true); b.position.set(...polar(21.95, Math.PI + i * .028), -.4); b.rotation.z = i * .028; }
  const slideHit = new THREE.Mesh(new THREE.BoxGeometry(4, 9, 5), new THREE.MeshBasicMaterial({ visible: false })); slideHit.position.set(-21.6, 0, -.4); slide.add(slideHit);

  /* strap */
  L.strap = new THREE.Group(); L.middle.add(L.strap);
  const { normal, map, rough } = leather();
  const hide = new THREE.MeshStandardMaterial({ color: '#121b35', map, roughnessMap: rough, normalMap: normal, normalScale: new THREE.Vector2(.75, .75), roughness: .78, envMapIntensity: .75, transparent: true });
  const thread = new THREE.MeshStandardMaterial({ color: '#dba58d', roughness: .8, transparent: true }), strapGeo = strapHalf(), linings = [NAME, ''].map(n => new THREE.MeshStandardMaterial({ color: '#fff', metalness: 0, roughness: .8, normalScale: new THREE.Vector2(1, 1), transparent: true, ...lining(n, strapGeo.marked) }));
  const lower = linings[1].clone(); lower.color.set('#b8ab98'); linings.push(lower); // this half faces the lamp; toned to match the other
  for (const s of [1, -1]) {
    const g = new THREE.Group(); g.rotation.z = s > 0 ? 0 : Math.PI; L.strap.add(g);
    add(g, strapGeo.top, hide, true); for (const m of [add(g, s > 0 ? strapGeo.mark : strapGeo.near, linings[s > 0 ? 0 : 2], true), add(g, strapGeo.far, linings[s > 0 ? 1 : 2], true)]) m.receiveShadow = false; add(g, strapGeo.thread, thread, true);
  }
  L.strap.userData.mats = [hide, thread, ...linings];

  // One-sided dark grounds: seen through the openings from the front or back, invisible from behind
  const ground = new THREE.MeshStandardMaterial({ color: '#141317', roughness: .9, metalness: .2 }), disc = new THREE.CircleGeometry(18.45, 96);
  L.grounds = new THREE.Group(); root.add(L.grounds);
  for (const z of [-3.6, 4.2]) { const m = new THREE.Mesh(disc, ground); m.position.z = z; if (z > 0) m.rotation.y = Math.PI; m.receiveShadow = z < 0; L.grounds.add(m); }

  for (const g of [L.middle, L.bezel, L.caseback, L.dial, hourHand, minuteHand, spin]) bake(g);
  return { L, layers, glassBack: gb, crown, spin, crownHit, slide, slideHit, hourHand, minuteHand };
}

// a lug swept along its curve: full where it leaves the case, slim at the tip, inner face kept flat for the strap
function lug(side) {
  const P0 = [12.6, -.5], P1 = [21.6, 1.5], P2 = [24.1, -5.4], N = 48, Q = 56, p = [], uv = [], ix = [];
  for (let i = 0; i <= N; i++) {
    const t = 1 - (1 - i / N) ** 1.6, u = 1 - t, y = u * u * P0[0] + 2 * u * t * P1[0] + t * t * P2[0], z = u * u * P0[1] + 2 * u * t * P1[1] + t * t * P2[1];
    let dy = 2 * u * (P1[0] - P0[0]) + 2 * t * (P2[0] - P1[0]), dz = 2 * u * (P1[1] - P0[1]) + 2 * t * (P2[1] - P1[1]); const l = Math.hypot(dy, dz); dy /= l; dz /= l;
    const tip = Math.max(0, (t - .86) / .14), end = Math.sqrt(Math.max(0, 1 - tip * tip)), h = lerp(2.75, 1.0, t ** .85) * end, w = lerp(1.75, 1.05, t) * Math.max(.02, end);
    for (let j = 0; j <= Q; j++) {
      const a = j / Q * TAU, c = Math.cos(a), s = Math.sin(a), e = lerp(2 / 3.6, 1, tip), cx = Math.sign(c) * Math.abs(c) ** e * w, ch = Math.sign(s) * Math.abs(s) ** e * h;
      p.push(side * (11.0 + lerp(1.75, 1.05, t)) + cx, y - dz * ch, z + dy * ch); uv.push(j / Q, t);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < Q; j++) { const a = i * (Q + 1) + j, b = a + Q + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const v = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 20 * (Q + 1)); // j = 0 faces +x
  if (v.x < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; g.setIndex(ix); g.computeVertexNormals(); }
  return g;
}

function strapHalf() {
  const N = 90, len = 52, path = []; let y = 18.3, z = -1.2;
  for (let i = 0; i <= N; i++) { const s = i / N, psi = lerp(24, 112, Math.pow(s, .8)) * D2R; path.push([y, z, psi, s]); y += Math.cos(psi) * len / N; z -= Math.sin(psi) * len / N; }
  const hw = s => (lerp(10.85, 8.9, Math.min(1, s * 1.15))) * (s > .94 ? Math.sqrt(1 - ((s - .94) / .062) ** 2 * .55) : 1), th = s => lerp(2.3, 1.05, Math.min(1, s * 1.7));
  const at = (i, u, h) => { const [py, pz, a] = path[i]; return [u, py + Math.sin(a) * h, pz + Math.cos(a) * h]; };
  const grid = (cols, f) => {
    const p = [], uv = [], ix = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= cols; j++) { const [q, t] = f(i, j / cols); p.push(...q); uv.push(...t); }
    for (let i = 0; i < N; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + cols + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };
  const top = grid(56, (i, t) => { const s = path[i][3], c = Math.cos(Math.PI * (1 - t)), w = hw(s), e = Math.abs(c) ** .6 * Math.sign(c), h = th(s) * (.32 + .68 * Math.pow(Math.max(0, 1 - Math.abs(e) ** 5), .55)) * (Math.abs(e) > .999 ? 0 : 1); return [at(i, e * w, h), [(e + 1) / 2, s * 1.7]]; });
  // lining, mapped in millimetres; the third nearest the case can carry the mark
  const cut = 30, cols = 2, marked = len * cut / N, piece = (from, to, su, sv) => { const g = grid(cols, (i, t) => { const s = path[i][3], x = (1 - 2 * t) * hw(s); return [at(i, x, 0), [(LINING.w / 2 - x) / su, s * len / sv]]; }), ix = g.index.array; g.setIndex(new THREE.BufferAttribute(ix.slice(from * cols * 6, to * cols * 6), 1)); return g; };
  const st = [], c = new THREE.CapsuleGeometry(.11, .62, 2, 5);
  for (let k = 3; k < N - 5; k += 1.8) for (const sg of [-1, 1]) {
    const i = Math.floor(k), s = path[i][3], m = c.clone(); m.rotateX(-path[i][2]); m.translate(...at(i, sg * (hw(s) - 1.15), th(s) * .985)); st.push(m);
    const u = c.clone(); u.rotateX(-path[i][2]); u.translate(...at(i, sg * (hw(s) - 1.15), .02)); st.push(u); // the same stitch, coming out on the lining
  }
  return { top, marked, mark: piece(0, cut, LINING.w, marked), near: piece(0, cut, LINING.tile, LINING.tile), far: piece(cut, N, LINING.tile, LINING.tile), thread: mergeGeometries(st) };
}
