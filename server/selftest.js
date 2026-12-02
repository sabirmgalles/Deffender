import assert from 'node:assert/strict';
import * as S from './sim.js';
const n = S.ASSETS.length;
for (const now of [30, S.NOW_START, S.NOW_MAX]) {
  const p = S.predict(now);
  for (const k of Object.keys(S.SCENARIOS)) {
    assert.equal(p[k].risk.length, S.H + 1);
    p[k].risk.forEach((row) => { assert.equal(row.length, n); row.forEach((v) => assert.ok(v >= 0 && v <= 1)); });
    assert.deepEqual(p[k].risk[0], S.getObserved(now)[now]); // continuity at NOW
  }
}
const mean = (k) => { const r = S.predict(S.NOW_START)[k].risk[S.H]; return r.reduce((a, b) => a + b, 0) / r.length; };
const m = Object.fromEntries(Object.keys(S.SCENARIOS).map((k) => [k, +mean(k).toFixed(3)]));
console.log('mean risk at +40 min:', m);
assert.ok(m.ai < m.baseline && m.segmentation < m.baseline && m.patch < m.baseline, 'mitigations must beat baseline');
const d = S.assetDetail('gnb-3', S.NOW_START, 'ai', S.NOW_START);
assert.ok(d && d.kind === 'observed' && d.recommendations.length && d.vulns.length && d.dna.baseline.length === 6);
assert.equal(S.assetDetail('gnb-3', S.NOW_START + 10, 'ai', S.NOW_START).kind, 'predicted');
assert.equal(S.assetDetail('nope', 1, 'ai', 60), null);
const snap = (now, k) => S.predict(now)[k].risk[S.H].map((v, i) => `${S.ASSETS[i].id}:${v}`).filter((x) => +x.split(':')[1] >= 0.75).length;
console.log('compromised (>=0.75) at +40 from now=60:', Object.fromEntries(Object.keys(S.SCENARIOS).map((k) => [k, snap(60, k)])));
console.log('observed compromised at now=60:', S.getObserved(60)[60].filter((v) => v >= 0.75).length, '| events:', S.eventsUpTo(60).length);
const rb = S.redteam(60, 'baseline', 'apt', 60), rb2 = S.redteam(100, 'baseline', 'apt', 60), ra = S.redteam(100, 'ai', 'apt', 60);
assert.equal(rb.stages.length, 9); assert.ok(rb.footholds.includes('gnb-3'));
assert.ok(rb2.stages.filter((x) => x.state === 'predicted' || x.state === 'observed').length > rb.stages.filter((x) => x.state === 'observed').length);
assert.ok(ra.stages.some((x) => x.state === 'blocked'), 'AI response must block some kill-chain stages');
const mean2 = (a) => { const r = S.predict(60, a).baseline.risk[S.H]; return r.reduce((x, y) => x + y, 0) / r.length; };
assert.ok(mean2('opportunist') < mean2('apt') && mean2('apt') < mean2('nation'), 'attacker profiles must be ordered');
console.log('red team OK:', rb2.paths.map((p) => `${p.target}:${Math.round(p.probability * 100)}%`).join(' '));
console.log('selftest OK');
