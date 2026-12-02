// SENTINEL-X simulation engine. Deterministic: same seed -> same history and same predictions.
export const H = 40, NOW_MAX = 100, NOW_START = 60, T_MAX = NOW_MAX + H;
export const START_ISO = '2026-12-01T08:00:00Z'; // 1 step = 1 simulated minute
export const ZONES = {
  RAN: { label: 'RAN · 5G access', color: '#38bdf8' },
  TRANSPORT: { label: 'Transport · backhaul', color: '#a78bfa' },
  CORE: { label: '5G core', color: '#2dd4bf' },
  MGMT: { label: 'Management · OAM', color: '#fbbf24' },
};

function hash(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rnd = (s) => mulberry32(hash(s))();
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const rd = (a) => Array.from(a, (v) => Math.round(v * 1000) / 1000);

const RAW = [
  ['tw-1', 'Tower Tunis-N', 'tower', 'RAN', -19, -9, 0.35], ['tw-2', 'Tower Ariana', 'tower', 'RAN', -20, -4.5, 0.4],
  ['tw-3', 'Tower La Marsa', 'tower', 'RAN', -20, 0, 0.5], ['tw-4', 'Tower Sfax-C', 'tower', 'RAN', -20, 4.5, 0.55],
  ['tw-5', 'Tower Sousse-E', 'tower', 'RAN', -19, 9, 0.4],
  ['gnb-1', 'gNodeB 1001', 'gnb', 'RAN', -15, -9, 0.45], ['gnb-2', 'gNodeB 1002', 'gnb', 'RAN', -15.5, -4.5, 0.45],
  ['gnb-3', 'gNodeB 1003', 'gnb', 'RAN', -15.5, 0, 0.8], ['gnb-4', 'gNodeB 1004', 'gnb', 'RAN', -15.5, 4.5, 0.5],
  ['gnb-5', 'gNodeB 1005', 'gnb', 'RAN', -15, 9, 0.45],
  ['sw-ran', 'RAN aggregation switch', 'switch', 'RAN', -10, 0, 0.4],
  ['er-1', 'Edge router 1', 'router', 'TRANSPORT', -6, -3.5, 0.45], ['er-2', 'Edge router 2', 'router', 'TRANSPORT', -6, 3.5, 0.5],
  ['cr-1', 'Core router 1', 'router', 'TRANSPORT', 0, -3.5, 0.35], ['cr-2', 'Core router 2', 'router', 'TRANSPORT', 0, 3.5, 0.35],
  ['sw-core', 'Core fabric switch', 'switch', 'CORE', 5, 0, 0.3],
  ['amf', 'AMF', 'server', 'CORE', 10, -4.5, 0.4], ['smf', 'SMF', 'server', 'CORE', 10, -1.5, 0.35],
  ['upf', 'UPF', 'server', 'CORE', 10, 1.5, 0.45], ['udm', 'UDM / UDR', 'server', 'CORE', 13.5, -3, 0.3],
  ['sw-mgmt', 'Management switch', 'switch', 'MGMT', 2, -10, 0.4], ['oss', 'OSS / NMS', 'server', 'MGMT', 6.5, -10, 0.7],
];
export const ASSETS = RAW.map(([id, name, type, zone, x, z, vuln], index) => ({ id, name, type, zone, pos: [x, 0, z], vuln, index }));
const N = ASSETS.length;
const IDX = Object.fromEntries(ASSETS.map((a) => [a.id, a.index]));

const LRAW = [];
for (let n = 1; n <= 5; n++) { LRAW.push([`tw-${n}`, `gnb-${n}`, 300, 0.9], [`gnb-${n}`, 'sw-ran', 700, 0.85]); }
LRAW.push(['sw-ran', 'er-1', 4000, 0.8], ['sw-ran', 'er-2', 4000, 0.8], ['er-1', 'cr-1', 8000, 0.6], ['er-1', 'cr-2', 8000, 0.6],
  ['er-2', 'cr-1', 8000, 0.6], ['er-2', 'cr-2', 8000, 0.6], ['cr-1', 'cr-2', 6000, 0.6], ['cr-1', 'sw-core', 8000, 0.65], ['cr-2', 'sw-core', 8000, 0.65],
  ['sw-core', 'amf', 3000, 0.7], ['sw-core', 'smf', 3000, 0.7], ['sw-core', 'upf', 3000, 0.7], ['sw-core', 'udm', 3000, 0.7],
  ['amf', 'smf', 1200, 0.7], ['smf', 'upf', 2000, 0.7], ['amf', 'udm', 600, 0.7],
  ['sw-mgmt', 'cr-1', 200, 0.5], ['sw-mgmt', 'oss', 100, 0.6], ['oss', 'sw-ran', 150, 0.6]);
export const LINKS = LRAW.map(([a, b, base, w]) => ({ id: `${a}~${b}`, a, b, ai: IDX[a], bi: IDX[b], base, w, cross: ASSETS[IDX[a]].zone !== ASSETS[IDX[b]].zone }));
const ADJ = ASSETS.map(() => []);
LINKS.forEach((l) => { ADJ[l.ai].push({ j: l.bi, w: l.w, cross: l.cross }); ADJ[l.bi].push({ j: l.ai, w: l.w, cross: l.cross }); });

// ---- propagation model --------------------------------------------------------------
const K = 0.12, D = 0.06, PIVOT = 1.8, TH = 0.25, ISO_AT = 0.55;
const FLOOR = ASSETS.map((a) => 0.05 + 0.08 * a.vuln);
const CAMPAIGN = [{ i: IDX['gnb-3'], start: 20, rate: 0.045 }, { i: IDX['oss'], start: 45, rate: 0.03 }];
export const ATTACKERS = {
  opportunist: { label: 'Opportunist', desc: 'Commodity tooling, noisy, slow to pivot.', rate: 0.6, k: 0.8 },
  apt: { label: 'APT crew', desc: 'Patient, targeted, living off the land (matches observed campaign).', rate: 1, k: 1 },
  nation: { label: 'Nation-state', desc: 'Well-resourced, fast lateral movement, custom implants.', rate: 1.4, k: 1.3 },
};

export const SCENARIOS = {
  baseline: { label: 'Do nothing', desc: 'Attack campaign continues unchecked.', cfg: () => ({ cross: 1, vm: () => 1, xd: 0, iso: false }) },
  segmentation: { label: 'Micro-segmentation', desc: 'Cuts cross-zone flows by 70% after 2 min.', cfg: (k) => ({ cross: k >= 2 ? 0.3 : 1, vm: () => 1, xd: 0, iso: false }) },
  patch: { label: 'Emergency patching', desc: 'Patches high-risk assets and purges persistence after 4 min.', cfg: (k) => ({ cross: 1, vm: (i) => (k >= 4 ? (ASSETS[i].vuln > 0.5 ? 0.4 : 0.75) : 1), xd: k >= 4 ? 0.03 : 0, iso: false }) },
  ai: { label: 'AI auto-response', desc: 'Isolates assets above 0.55, segments after 2 min, patches after 6 min.', cfg: (k) => ({ cross: k >= 2 ? 0.6 : 1, vm: () => (k >= 6 ? 0.7 : 1), xd: 0, iso: k >= 2 }) },
};

function stepOnce(risk, iso, t, c, rng, pm = ATTACKERS.apt) {
  if (c.iso) for (let i = 0; i < N; i++) if (!iso[i] && risk[i] > ISO_AT) iso[i] = 1;
  const next = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    let inflow = 0;
    if (!iso[i]) for (const e of ADJ[i]) {
      if (iso[e.j]) continue;
      const rj = risk[e.j];
      if (rj > TH) inflow += e.w * (e.cross ? c.cross : 1) * (rj > 0.7 ? PIVOT : 1) * (rj - TH);
    }
    const d = D + c.xd + (iso[i] ? 0.12 : 0);
    let r = risk[i] - d * (risk[i] - FLOOR[i]) + K * pm.k * ASSETS[i].vuln * c.vm(i) * inflow;
    for (const a of CAMPAIGN) if (a.i === i && t >= a.start && !iso[i]) r += a.rate * pm.rate;
    if (rng) r += (rng() - 0.5) * 0.012;
    next[i] = clamp(r);
  }
  return next;
}

const observed = [];
(function build() {
  const rng = mulberry32(hash('sentinel-x-observed'));
  let r = Float64Array.from(FLOOR); const iso = new Uint8Array(N); const c = SCENARIOS.baseline.cfg(0);
  observed.push(rd(r));
  for (let t = 1; t <= NOW_MAX; t++) { r = stepOnce(r, iso, t, c, rng); observed.push(rd(r)); }
})();
export const getObserved = (now) => observed.slice(0, now + 1);

const cache = new Map();
export function predict(now, att = 'apt') {
  const ck = now + ':' + att;
  if (cache.has(ck)) return cache.get(ck);
  const out = {};
  for (const [key, s] of Object.entries(SCENARIOS)) {
    let r = Float64Array.from(observed[now]); const iso = new Uint8Array(N);
    const R = [rd(r)], I = [Array.from(iso)];
    for (let k = 1; k <= H; k++) { r = stepOnce(r, iso, now + k, s.cfg(k), null, ATTACKERS[att] || ATTACKERS.apt); R.push(rd(r)); I.push(Array.from(iso)); }
    out[key] = { risk: R, iso: I };
  }
  cache.set(ck, out); return out;
}
export function riskVec(scn, s, now, att = 'apt') {
  s = Math.round(clamp(s, 0, now + H));
  if (s <= now) return observed[s];
  return predict(now, att)[scn || 'baseline'].risk[s - now];
}
const isoVec = (scn, s, now, att = 'apt') => (s <= now ? new Array(N).fill(0) : predict(now, att)[scn || 'baseline'].iso[s - now]);

// ---- events -------------------------------------------------------------------------
const THR = [[0.3, 'med', 'Elevated anomaly score'], [0.5, 'high', 'Active attack behaviour detected'], [0.75, 'crit', 'Asset likely compromised']];
const AMBIENT = ['Port scan from external range', 'Authentication failure burst', 'Configuration change outside window', 'Certificate expires within 14 days', 'Unusual SCTP association rate'];
const simEvents = (function () {
  const ev = [];
  ev.push({ step: 20, asset: 'gnb-3', sev: 'high', title: 'Rogue OAM login from unregistered address' });
  ev.push({ step: 45, asset: 'oss', sev: 'high', title: 'Admin session originating from RAN segment' });
  for (let i = 0; i < N; i++) THR.forEach(([th, sev, title]) => {
    for (let t = 1; t <= NOW_MAX; t++) if (observed[t][i] >= th && observed[t - 1][i] < th) { ev.push({ step: t, asset: ASSETS[i].id, sev, title }); break; }
  });
  for (let n = 0; n < 12; n++) ev.push({ step: Math.floor(5 + rnd('as' + n) * 90), asset: ASSETS[Math.floor(rnd('aa' + n) * N)].id, sev: 'low', title: AMBIENT[n % AMBIENT.length] });
  ev.sort((a, b) => a.step - b.step || a.asset.localeCompare(b.asset));
  return ev.map((e, i) => ({ ...e, id: `sim-${i}`, source: 'simulated' }));
})();
export const realEvents = [];
export function addRealEvent(asset, sev, title, step) {
  const e = { id: `real-${realEvents.length + 1}`, step, asset, sev, title, source: 'real' };
  realEvents.push(e); return e;
}
export const eventsUpTo = (now) => [...simEvents.filter((e) => e.step <= now), ...realEvents].sort((a, b) => a.step - b.step);

// ---- asset detail -------------------------------------------------------------------
export const DNA_AXES = ['Auth rhythm', 'Traffic cadence', 'Protocol mix', 'Session churn', 'Config stability', 'Patch hygiene'];
function dnaFor(a, risk) {
  const base = DNA_AXES.map((_, k) => +(0.55 + 0.35 * rnd(a.id + k)).toFixed(3));
  const cur = base.map((b, k) => +clamp(b - risk * (0.3 + 0.4 * rnd(a.id + 'd' + k))).toFixed(3));
  const drift = Math.sqrt(base.reduce((s, b, k) => s + (b - cur[k]) ** 2, 0) / base.length);
  const fp = 'DNA-' + hash(a.id).toString(16).toUpperCase().slice(0, 4) + '-' + hash(a.id + 'x').toString(16).toUpperCase().slice(0, 4);
  return { axes: DNA_AXES, baseline: base, current: cur, drift: +drift.toFixed(3), fingerprint: fp };
}
const VT = {
  tower: [['Default credentials on RRU maintenance port', 7.8], ['Unencrypted fronthaul management channel', 6.1], ['Weak firmware signature validation', 5.4]],
  gnb: [['Exposed OAM interface without mTLS', 8.6], ['SCTP INIT flood susceptibility', 7.5], ['Weak F1/E1 interface authentication', 7.2], ['Legacy RRC integrity fallback', 6.0]],
  router: [['SNMPv2 default community string', 7.4], ['BGP hijack exposure (no RPKI)', 8.1], ['Management-plane ACL gap', 6.3], ['Outdated TLS on telemetry exporter', 5.2]],
  switch: [['VLAN hopping via DTP', 6.8], ['STP root takeover', 6.2], ['Management VLAN exposure', 7.0]],
  server: [['SBI HTTP/2 rapid-reset DoS', 7.5], ['Container escape in NF runtime', 8.8], ['Weak OAuth2 token scope validation', 7.3], ['Unpatched libc in NF image', 6.5]],
};
const dia = (l, s) => 0.75 + 0.25 * Math.sin((2 * Math.PI * s) / 60 + (hash(l.id) % 7));
const linkLoad = (l, s, rv) => l.base * dia(l, s) * (1 + 2.2 * Math.pow(Math.max(rv[l.ai], rv[l.bi]), 1.3)) * (0.95 + 0.1 * rnd(l.id + s));
function assetTraffic(i, s, now, scn, att) {
  const rv = riskVec(scn, s, now, att); let cur = 0, exp = 0; const nb = [];
  LINKS.forEach((l) => { if (l.ai !== i && l.bi !== i) return; const m = linkLoad(l, s, rv); cur += m; exp += l.base * dia(l, s); nb.push({ id: ASSETS[l.ai === i ? l.bi : l.ai].id, mbps: Math.round(m) }); });
  return { cur, exp, nb };
}
export const statusOf = (r) => (r >= 0.75 ? 'COMPROMISED' : r >= 0.5 ? 'UNDER ATTACK' : r >= 0.3 ? 'SUSPICIOUS' : 'HEALTHY');
export const healthOf = (r, iso) => clamp(1 - 0.75 * r - (iso ? 0.2 : 0));

export function assetDetail(id, step, scn, now, att = 'apt') {
  const i = IDX[id]; if (i === undefined) return null;
  const a = ASSETS[i]; step = Math.round(clamp(step, 0, now + H)); scn = SCENARIOS[scn] ? scn : 'ai'; att = ATTACKERS[att] ? att : 'apt';
  const predicted = step > now, rv = riskVec(scn, step, now, att), risk = rv[i], iso = isoVec(scn, step, now, att)[i];
  const tNow = assetTraffic(i, step, now, scn, att), series = [];
  for (let s = Math.max(0, step - 29); s <= step; s++) { const t = assetTraffic(i, s, now, scn, att); series.push(Math.round(t.cur)); }
  const avg = series.reduce((x, y) => x + y, 0) / series.length;
  const predP = predict(now, att), pred = {};
  Object.keys(SCENARIOS).forEach((k) => { pred[k] = predP[k].risk.map((r) => r[i]); });
  const hist = []; for (let s = Math.max(0, now - 30); s <= now; s++) hist.push(observed[s][i]);
  const peak = (arr) => Math.max(...arr);
  const pB = peak(pred.baseline), pBest = Math.min(...['segmentation', 'patch', 'ai'].map((k) => peak(pred[k])));
  const eB = pred.baseline[H], eBest = Math.min(...['segmentation', 'patch', 'ai'].map((k) => pred[k][H]));
  const atRisk = ADJ[i].filter((e) => peak(predP.baseline.risk.map((r) => r[e.j])) >= 0.5).map((e) => ASSETS[e.j].id);
  const list = (VT[a.type] || []).slice(0, Math.min((VT[a.type] || []).length, 1 + Math.floor(a.vuln * 4)));
  const vulns = list.map(([title, cvss]) => ({ id: `SYN-2026-${1000 + (hash(a.id + title) % 9000)}`, cvss, title, exploited: risk > 0.5 && cvss >= 7 }));
  const recs = []; const pct = (v) => Math.round(v * 100) + '%';
  if (risk >= ISO_AT && !iso) recs.push({ action: `Isolate ${a.name} and revoke its OAM credentials`, why: `Risk is ${pct(risk)} and the asset is acting as a pivot${atRisk.length ? `; neighbours projected above 50%: ${atRisk.join(', ')}` : ''}.`, impact: `Risk in ${H} min: ${pct(eB)} without action, ${pct(eBest)} with the best scenario.`, confidence: 0.82 });
  if (a.vuln > 0.5) recs.push({ action: `Patch: ${vulns[0] ? vulns[0].title.toLowerCase() : 'known weaknesses'}`, why: `Vulnerability exposure ${pct(a.vuln)}, among the highest in the network.`, impact: 'Cuts infection pressure on this asset by about 60%.', confidence: 0.76 });
  if (atRisk.length && risk < ISO_AT) recs.push({ action: 'Pre-emptively segment this asset from its neighbours', why: `Baseline projection shows ${atRisk.join(', ')} crossing 50% risk.`, impact: `Risk in ${H} min: ${pct(eB)} without action, ${pct(eBest)} with the best scenario.`, confidence: 0.7 });
  if (dnaFor(a, risk).drift > 0.2 && !recs.length) recs.push({ action: 'Raise monitoring level and re-baseline Network DNA', why: 'Behavioural drift is above normal bounds.', impact: 'Earlier detection of lateral movement.', confidence: 0.6 });
  if (!recs.length) recs.push({ action: 'No action needed. Keep standard monitoring', why: 'Behaviour is within the expected DNA envelope.', impact: 'None.', confidence: 0.9 });
  recs.forEach((r) => { r.source = 'rule-based advisor on simulated model'; });
  return {
    id, name: a.name, type: a.type, zone: a.zone, step, kind: predicted ? 'predicted' : 'observed',
    confidence: predicted ? +(0.96 * Math.exp(-(step - now) / 38)).toFixed(2) : 1,
    risk, health: healthOf(risk, iso), status: statusOf(risk), isolated: !!iso, dna: dnaFor(a, risk),
    incidents: eventsUpTo(Math.min(step, now)).filter((e) => e.asset === id).reverse(),
    traffic: { inMbps: Math.round(tNow.cur * 0.45), outMbps: Math.round(tNow.cur * 0.55), avg: Math.round(avg), peak: Math.max(...series), anomalyPct: Math.round((tNow.cur / tNow.exp - 1) * 100), series, neighbours: tNow.nb },
    vulns, prediction: { now, horizon: H, history: hist, series: pred }, recommendations: recs,
  };
}

// ---- red team view (SIMULATION ONLY: abstract risk model, public ATT&CK taxonomy, no exploit code) ----
export const CROWN = ['udm', 'amf', 'upf'];
const cnt = (rv, th) => rv.filter((v) => v >= th).length;
const STAGES = [
  { id: 'recon', name: 'Reconnaissance', tactic: 'Reconnaissance', tech: 'T1595', desc: 'Active scanning of exposed RAN and OAM interfaces', fixed: 12 },
  { id: 'initial', name: 'Initial access', tactic: 'Initial Access', tech: 'T1078', desc: 'Rogue OAM login with valid credentials on gNodeB 1003', fixed: 20 },
  { id: 'persist', name: 'Persistence', tactic: 'Persistence', tech: 'T1098', desc: 'Foothold on the entry gNodeB is stable', when: (rv) => rv[IDX['gnb-3']] >= 0.5 },
  { id: 'discover', name: 'Discovery', tactic: 'Discovery', tech: 'T1046', desc: 'Network service discovery from the foothold', when: (rv) => cnt(rv, 0.3) >= 3 },
  { id: 'lateral', name: 'Lateral movement', tactic: 'Lateral Movement', tech: 'T1021', desc: 'Remote services used to reach neighbouring assets', when: (rv) => cnt(rv, 0.5) >= 3 },
  { id: 'mgmt', name: 'Management-plane takeover', tactic: 'Defense Evasion', tech: 'T1562', desc: 'OSS/NMS controlled, monitoring can be impaired', when: (rv) => rv[IDX['oss']] >= 0.5 },
  { id: 'corenet', name: 'Core network access', tactic: 'Lateral Movement', tech: 'T1210', desc: 'Core fabric switch reached from the transport layer', when: (rv) => rv[IDX['sw-core']] >= 0.5 },
  { id: 'core', name: 'Core function access', tactic: 'Collection', tech: 'T1005', desc: 'Subscriber data or control functions reached', when: (rv) => CROWN.some((c) => rv[IDX[c]] >= 0.5) },
  { id: 'impact', name: 'Service impact', tactic: 'Impact', tech: 'T1499', desc: 'Two or more core functions compromised', when: (rv) => CROWN.filter((c) => rv[IDX[c]] >= 0.75).length >= 2 },
];
function firstStep(st, scn, now, att) {
  if (st.fixed !== undefined) return st.fixed;
  for (let t = 0; t <= now + H; t++) if (st.when(riskVec(scn, t, now, att))) return t;
  return null;
}
export function redteam(step, scn, att, now) {
  step = Math.round(clamp(step, 0, now + H)); scn = SCENARIOS[scn] ? scn : 'baseline'; att = ATTACKERS[att] ? att : 'apt';
  const rv = riskVec(scn, step, now, att), iso = isoVec(scn, step, now, att);
  const stages = STAGES.map((st) => {
    const f = firstStep(st, scn, now, att), fb = firstStep(st, 'baseline', now, att);
    const state = f === null ? (fb !== null ? 'blocked' : 'not reached') : f <= step ? (f <= now ? 'observed' : 'predicted') : 'pending';
    return { id: st.id, name: st.name, tactic: st.tactic, tech: st.tech, desc: st.desc, first: f, state, delay: f !== null && fb !== null ? f - fb : null };
  });
  // most probable path from current footholds (Dijkstra on -ln(hop success))
  const foot = [], dist = new Array(N).fill(Infinity), prev = new Array(N).fill(-1), done = new Array(N).fill(false);
  for (let i = 0; i < N; i++) if (rv[i] >= 0.5 && !iso[i]) { foot.push(i); dist[i] = 0; }
  for (;;) {
    let u = -1; for (let i = 0; i < N; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) break; done[u] = true;
    for (const e of ADJ[u]) { if (iso[e.j] || done[e.j]) continue; const d = dist[u] - Math.log(clamp(0.5 + e.w * ASSETS[e.j].vuln, 0.05, 0.98)); if (d < dist[e.j]) { dist[e.j] = d; prev[e.j] = u; } }
  }
  const paths = CROWN.map((id) => {
    const i = IDX[id], compromised = rv[i] >= 0.5; let path = null;
    if (compromised) path = [id]; else if (dist[i] < Infinity) { path = []; for (let v = i; v >= 0; v = prev[v]) path.unshift(ASSETS[v].id); }
    let eta = null; for (let t = step; t <= now + H; t++) if (riskVec(scn, t, now, att)[i] >= 0.5) { eta = t; break; }
    return { target: id, name: ASSETS[i].name, compromised, path, probability: compromised ? 1 : path ? +Math.exp(-dist[i]).toFixed(3) : 0, eta };
  });
  const frontier = [];
  for (let v = 0; v < N; v++) {
    if (rv[v] >= 0.5 || iso[v]) continue;
    let sc = 0; for (const e of ADJ[v]) if (rv[e.j] >= 0.5 && !iso[e.j]) sc += e.w * (rv[e.j] - 0.25);
    if (sc > 0) frontier.push({ id: ASSETS[v].id, name: ASSETS[v].name, zone: ASSETS[v].zone, likelihood: +clamp(sc * ASSETS[v].vuln * 2.5, 0, 0.99).toFixed(2) });
  }
  frontier.sort((a, b) => b.likelihood - a.likelihood);
  return { step, predicted: step > now, scenario: scn, attacker: att, footholds: foot.map((i) => ASSETS[i].id), stages, paths, frontier: frontier.slice(0, 6) };
}
