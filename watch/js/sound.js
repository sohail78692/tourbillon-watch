// Synthesised gongs and escapement tick (Web Audio, no samples).
let ctx, out;
export function audio() {
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createDynamicsCompressor(); out.connect(ctx.destination); }
  if (ctx.state === 'suspended') ctx.resume(); return ctx;
}
export function gong(when, high) {
  const f0 = high ? 1318 : 988, t = ctx.currentTime + when;
  [[1, .34, 2.6], [2.02, .16, 1.7], [2.74, .1, 1.2], [4.08, .06, .7], [5.43, .05, .4], [8.2, .03, .15]].forEach(([k, g, d]) => {
    for (const det of [-1.1, 1.1]) { const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.value = f0 * k + det; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g * .4, t + .003); a.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(a).connect(out); o.start(t); o.stop(t + d + .05); }
  });
}
let noise;
export function tick(even) {
  if (!noise) { noise = ctx.createBuffer(1, 1200, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 130); }
  [[0, .10], [.011, .22]].forEach(([dt, g]) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = even ? 4300 : 3700; f.Q.value = 2.2; a.gain.value = g; s.connect(f).connect(a).connect(out); s.start(ctx.currentTime + dt); });
}
export const quiet = () => { if (ctx) { ctx.close(); ctx = null; noise = null; } };
