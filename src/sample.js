// Shared per-frame state: filled by the Driver, read by every 3D component (no React re-render per frame).
export const frame = { risk: new Float32Array(64), base: new Float32Array(64), delta: new Float32Array(64), iso: new Float32Array(64), predicted: false, conf: 1, n: 0 };
export const clock = { t: 0 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function at(tl, scn, s, i) {
  if (s <= tl.now) return [tl.observed[s][i], 0];
  const k = s - tl.now, p = tl.pred[scn];
  return [p.risk[k][i], p.iso[k][i]];
}
export function sample(tl, t, view, scn) {
  const max = tl.now + tl.H; t = clamp(t, 0, max);
  const t0 = Math.floor(t), t1 = Math.min(t0 + 1, max), f = t - t0, n = tl.observed[0].length;
  frame.n = n;
  for (let i = 0; i < n; i++) {
    const a = at(tl, scn, t0, i), b = at(tl, scn, t1, i), c = at(tl, 'baseline', t0, i), d = at(tl, 'baseline', t1, i);
    const rs = a[0] + (b[0] - a[0]) * f, rb = c[0] + (d[0] - c[0]) * f;
    frame.base[i] = rb; frame.delta[i] = rs - rb;
    if (view === 'baseline') { frame.risk[i] = rb; frame.iso[i] = c[1] * (1 - f) + d[1] * f; }
    else { frame.risk[i] = rs; frame.iso[i] = a[1] * (1 - f) + b[1] * f; }
  }
  frame.predicted = t > tl.now + 0.02;
  frame.conf = frame.predicted ? 0.96 * Math.exp(-(t - tl.now) / 38) : 1;
}
