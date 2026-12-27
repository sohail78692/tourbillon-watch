// run in the page opened with ?page: gear tooth and escapement interference, ratios, timekeeping
const { G, Mv } = window.__watch; const { Z, POS, SPEC, escapement } = Mv, { gearPts, mesh, D2R, TAU } = G;
const inP = (p, L) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const a = L[i], b = L[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const segD = (p, L) => { let d = 1e9; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length], x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y))); d = Math.min(d, Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t)); } return d; };
const place = (L, a, c) => L.map(([x, y]) => [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a)]);
const clash = (A, B) => { let m = 0; for (const [P, Q] of [[A, B], [B, A]]) for (const p of P) if (inP(p, Q)) m = Math.max(m, segD(p, Q)); return m; };
const dir = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), out = {};
const E = window.__watch.mv.esc, MW = [2.4 * Math.cos(172 * D2R), 2.4 * Math.sin(172 * D2R)], ID = [7.96, 4.85];
const pairs = { barrel_centre: [POS.B, 96, false, POS.C, 12, true, .15], centre_third: [POS.C, 80, false, POS.T, 10, true, .14], third_cage: [POS.T, 75, false, POS.K, 10, true, .15], fixed_escape: [[0, 0], 80, false, [0, -E.EA], 8, true, E.FM], cannon_minute: [POS.C, 12, true, MW, 36, false, .1], minute_hour: [MW, 10, true, POS.C, 40, false, .096], ratchet_idler: [POS.B, 50, false, ID, 36, false, .2], idler_crown: [ID, 36, false, POS.CW, 24, false, .2] };
for (const [n, [a, za, pa, b, zb, pb, m]] of Object.entries(pairs)) { let w = 0; const A = gearPts(za, m, pa), B = gearPts(zb, m, pb); for (let i = 0; i < 24; i++) { const t = i / 24 * TAU / za; w = Math.max(w, clash(place(A, t, a), place(B, mesh(t, dir(a, b), za, zb), b))); } out[n] = { overlap_mm: +w.toFixed(3), module: +m.toFixed(3), centreError: +(Math.hypot(a[0] - b[0], a[1] - b[1]) - (za + zb) * m / 2).toFixed(3) }; }
{ const A = gearPts(80, .14), B = gearPts(10, .14, true); out.control_wrongPhase = +clash(place(A, 0, POS.C), place(B, mesh(0, dir(POS.C, POS.T), 80, 10) + Math.PI / 10, POS.T)).toFixed(3); }
// escapement through two beats, in the cage frame
const wheel = G.escapePts(E.ER); let worst = 0, at = 0, gap = 1e9; const amp = 285 * D2R;
for (let i = 0; i <= 4000; i++) { const q = 10.5 + i / 2000, s = escapement(q, amp), W = place(wheel, (137.25 - 12 * (s.steps % 30)) * D2R, [0, -E.EA]); if (Math.abs(q - Math.round(q)) > .06 && i % 40) continue; for (const st of E.stones) { const c = clash(W, place(st, s.fork, [0, -E.FD])); if (c > worst) { worst = c; at = q; } } }
out.escapement = { worstOverlap_mm: +worst.toFixed(4), atBeat: at };
for (const q of [10.6, 11.6]) { const s = escapement(q, amp), W = place(wheel, (137.25 - 12 * (s.steps % 30)) * D2R, [0, -E.EA]); out['lock' + q] = E.stones.map(st => { const P = place(st, s.fork, [0, -E.FD]); return +Math.min(...W.map(p => segD(p, P))).toFixed(4); }); }
for (const u of [1, -1]) out['curve' + u] = E.CONTACT[u].filter((_, i) => i % 8 === 0).map(x => +x.toFixed(3)).join(' ');
out.ratios = { cagePerHour: Z.centre / Z.thirdPinion * Z.third / Z.cagePinion, hoursPerBarrelTurn: Z.barrel / Z.centrePinion, minuteToHour: Z.minute / Z.cannon * Z.hour / Z.minutePinion, beatsPerCageTurn: Z.fixed / Z.escapePinion * Z.escape * 2, springTurns: SPEC.reserveHours / SPEC.hoursPerBarrelTurn };
return JSON.stringify(out, null, 1);
