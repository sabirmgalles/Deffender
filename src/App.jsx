import React, { useEffect, useMemo, useRef, useState } from 'react';
import Scene from './Scene.jsx';
import { PersonaBlock, RedOverview, RedFeed } from './RedTeam.jsx';
import { useStore, fmtTime } from './store.js';
import { frame } from './sample.js';
import { riskCss, statusOf, SEV } from './colors.js';

const SCN_COL = { baseline: '#ff2d55', segmentation: '#a78bfa', patch: '#ffb020', ai: '#2dd4bf' };
const pct = (v) => Math.round(v * 100) + '%';

function Spark({ series, color = '#38d4ff', h = 34, max }) {
  if (!series.length) return null;
  const m = max || Math.max(...series, 1), w = 240;
  const pts = series.map((v, i) => `${(i / Math.max(1, series.length - 1)) * w},${h - (v / m) * (h - 3) - 1}`).join(' ');
  return <svg viewBox={`0 0 ${w} ${h}`} className="spark"><polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" /></svg>;
}

function PredChart({ p }) {
  const w = 260, h = 90, nH = p.history.length, tot = nH + p.horizon;
  const x = (i) => (i / (tot - 1)) * w, y = (v) => h - 4 - v * (h - 8);
  const hist = p.history.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="predchart">
      <rect x={x(nH - 1)} y="0" width={w - x(nH - 1)} height={h} fill="#d946ef" opacity="0.07" />
      <line x1="0" x2={w} y1={y(0.75)} y2={y(0.75)} stroke="#ff2d55" strokeDasharray="2 4" opacity="0.5" />
      {Object.entries(p.series).map(([k, s]) => <polyline key={k} fill="none" stroke={SCN_COL[k]} strokeWidth="1.5" strokeDasharray="4 3" points={s.map((v, i) => `${x(nH - 1 + i)},${y(v)}`).join(' ')} />)}
      <polyline points={hist} fill="none" style={{ stroke: 'var(--obs)' }} strokeWidth="2" />
    </svg>
  );
}

function Radar({ dna, color }) {
  const n = dna.axes.length, c = 90, R = 62;
  const pt = (k, v) => { const a = (k / n) * Math.PI * 2 - Math.PI / 2; return [c + Math.cos(a) * R * v, c + Math.sin(a) * R * v]; };
  const poly = (arr) => arr.map((v, k) => pt(k, v).join(',')).join(' ');
  return (
    <svg viewBox="-12 0 204 180" className="radar">
      {[0.33, 0.66, 1].map((g) => <polygon key={g} points={poly(dna.axes.map(() => g))} fill="none" stroke="#1d3a52" />)}
      {dna.axes.map((a, k) => { const [x, y] = pt(k, 1.22); return <text key={a} x={x} y={y} textAnchor="middle" fontSize="7.5" fill="#8fb0c8">{a}</text>; })}
      <polygon points={poly(dna.baseline)} fill="none" style={{ stroke: 'var(--obs)' }} strokeDasharray="3 3" />
      <polygon points={poly(dna.current)} fill={color} fillOpacity="0.28" stroke={color} strokeWidth="1.6" />
    </svg>
  );
}

function AssetPanel() {
  const { selected, scenario, tl, select } = useStore();
  const t = useStore((s) => s.t);
  const [d, setD] = useState(null), [err, setErr] = useState(null);
  const step = Math.round(t);
  useEffect(() => {
    const ac = new AbortController();
    const h = setTimeout(() => {
      useStore.getState().fetchDetail(selected, step, scenario, ac.signal).then((x) => { setD(x); setErr(null); }).catch((e) => { if (e.name !== 'AbortError') setErr('Could not load asset data'); });
    }, 120);
    return () => { clearTimeout(h); ac.abort(); };
  }, [selected, step, scenario, tl && tl.now]);
  if (err) return <aside className="panel right"><button className="x" onClick={() => select(null)}>Close</button><p className="warn">{err}</p></aside>;
  if (!d || d.id !== selected) return <aside className="panel right"><p className="dim">Loading {selected}…</p></aside>;
  const col = riskCss(d.risk), pred = d.kind === 'predicted';
  return (
    <aside className="panel right">
      <button className="x" onClick={() => select(null)}>Close</button>
      <h2>{d.name}</h2>
      <div className="sub">{d.type} · {d.zone} · <span style={{ color: col }}>{statusOf(d.risk)}{d.isolated ? ' (isolated)' : ''}</span></div>
      <div className={'src ' + (pred ? 'pred' : 'obs')}>{pred ? `Simulated prediction · confidence ${pct(d.confidence)}` : 'Observed (synthetic telemetry)'} · {fmtTime(tl, d.step)}</div>
      <div className="kpis">
        <div><b style={{ color: col }}>{pct(d.risk)}</b><span>risk</span></div>
        <div><b>{pct(d.health)}</b><span>health</span></div>
        <div><b>{d.dna.drift.toFixed(2)}</b><span>DNA drift</span></div>
      </div>
      <h3>Network DNA <small>{d.dna.fingerprint}</small></h3>
      <Radar dna={d.dna} color={col} />
      <div className="legend"><i style={{ background: 'var(--obs)' }} />baseline fingerprint <i style={{ background: col }} />current behaviour</div>
      <h3>Predicted risk</h3>
      <PredChart p={d.prediction} />
      <div className="legend">{Object.keys(d.prediction.series).map((k) => <span key={k}><i style={{ background: SCN_COL[k] }} />{k}</span>)}</div>
      <p className="note">Left of the shaded area: observed. Shaded area: simulated forecast from now.</p>
      <h3>Traffic</h3>
      <div className="row"><span>In {d.traffic.inMbps} Mbps</span><span>Out {d.traffic.outMbps} Mbps</span><span style={{ color: d.traffic.anomalyPct > 50 ? '#ff7a1a' : undefined }}>{d.traffic.anomalyPct > 0 ? '+' : ''}{d.traffic.anomalyPct}% vs normal</span></div>
      <Spark series={d.traffic.series} color={col} />
      <h3>Vulnerabilities <small>synthetic IDs</small></h3>
      <ul className="list">{d.vulns.map((v) => <li key={v.id}><b>{v.cvss.toFixed(1)}</b> {v.title}<small>{v.id}{v.exploited ? ' · exploitation likely' : ''}</small></li>)}</ul>
      <h3>Incident history</h3>
      {d.incidents.length ? <ul className="list">{d.incidents.slice(0, 8).map((e) => <li key={e.id}><i className="dot" style={{ background: SEV[e.sev] }} />{e.title}<small>{fmtTime(tl, e.step)} · {e.source === 'real' ? 'real report' : 'simulated'}</small></li>)}</ul> : <p className="dim">No incidents before this time.</p>}
      <h3>AI recommendations</h3>
      <ul className="list rec">{d.recommendations.map((r, i) => <li key={i}><b>{r.action}</b><span>{r.why}</span><span>{r.impact}</span><small>confidence {pct(r.confidence)} · {r.source}</small></li>)}</ul>
    </aside>
  );
}

function Overview() {
  const { topo, tl, select } = useStore();
  const t = useStore((s) => s.t);
  const n = topo.assets.length; let sum = 0, comp = 0, atk = 0, iso = 0, hl = 0;
  const arr = [];
  for (let i = 0; i < n; i++) { const r = frame.risk[i]; sum += r; hl += 1 - 0.75 * r - (frame.iso[i] > 0.5 ? 0.2 : 0); if (r >= 0.75) comp++; else if (r >= 0.5) atk++; if (frame.iso[i] > 0.5) iso++; arr.push([i, r]); }
  arr.sort((a, b) => b[1] - a[1]);
  const step = Math.floor(t), evs = tl.events.filter((e) => e.step <= step && e.sev !== 'low').slice(-8).reverse();
  return (
    <aside className="panel right">
      <h2>Network posture</h2>
      <div className="kpis four">
        <div><b style={{ color: riskCss(sum / n) }}>{pct(sum / n)}</b><span>mean risk</span></div>
        <div><b>{pct(hl / n)}</b><span>health</span></div>
        <div><b style={{ color: comp ? '#ff2d55' : undefined }}>{comp}</b><span>compromised</span></div>
        <div><b>{iso}</b><span>isolated</span></div>
      </div>
      <p className="note">{atk} more assets under active attack. Click any asset in the 3D view for its Network DNA.</p>
      <h3>Highest risk</h3>
      <ul className="list">{arr.slice(0, 6).map(([i, r]) => <li key={i} className="click" onClick={() => select(topo.assets[i].id)}><i className="dot" style={{ background: riskCss(r) }} />{topo.assets[i].name}<small>{pct(r)}</small></li>)}</ul>
      <h3>Latest alerts</h3>
      <ul className="list">{evs.map((e) => <li key={e.id} className="click" onClick={() => select(e.asset)}><i className="dot" style={{ background: SEV[e.sev] }} />{e.title} <em>{e.asset}</em><small>{fmtTime(tl, e.step)} · {e.source === 'real' ? 'real report' : 'simulated'}</small></li>)}</ul>
    </aside>
  );
}

function Scenarios() {
  const { tl, topo, scenario, view, setScenario, setView, layers, toggleLayer } = useStore();
  const rows = useMemo(() => Object.keys(topo.scenarios).map((k) => {
    const r = tl.pred[k].risk[tl.H], iso = tl.pred[k].iso[tl.H], n = r.length;
    return { k, mean: r.reduce((a, b) => a + b, 0) / n, comp: r.filter((v) => v >= 0.75).length, iso: iso.reduce((a, b) => a + b, 0), health: r.reduce((a, v, i) => a + 1 - 0.75 * v - (iso[i] ? 0.2 : 0), 0) / n };
  }), [tl, topo]);
  return (
    <aside className="panel left">
      <PersonaBlock />
      <h2>Defense scenarios</h2>
      <p className="note">Simulated outcomes {tl.H} minutes after now, if the response starts now.</p>
      {rows.map((r) => (
        <button key={r.k} className={'scn' + (scenario === r.k ? ' on' : '')} onClick={() => setScenario(r.k)} style={{ '--c': SCN_COL[r.k] }}>
          <b>{topo.scenarios[r.k].label}</b><span>{topo.scenarios[r.k].desc}</span>
          <div className="bar"><i style={{ width: pct(r.mean), background: riskCss(r.mean) }} /></div>
          <small>mean risk {pct(r.mean)} · {r.comp} compromised · {r.iso} isolated · health {pct(r.health)}</small>
        </button>))}
      <h3>Before / after mitigation</h3>
      <div className="seg">{[['baseline', 'Before'], ['scenario', 'After'], ['delta', 'Change']].map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}</div>
      <p className="note">{view === 'delta' ? 'Green: risk avoided by the scenario. Red: risk added.' : view === 'baseline' ? 'Showing the no-action projection.' : 'Showing the selected scenario.'} Differences appear after the NOW marker.</p>
      <h3>Layers</h3>
      <div className="seg">{[['heat', 'Heatmap'], ['traffic', 'Traffic'], ['zones', 'Zones']].map(([k, l]) => <button key={k} className={layers[k] ? 'on' : ''} onClick={() => toggleLayer(k)}>{l}</button>)}</div>
    </aside>
  );
}

function TopBar() {
  const { tl, conn, feed, resetFeed, mode, setMode } = useStore();
  const t = useStore((s) => s.t);
  const pred = t > tl.now + 0.02, conf = 0.96 * Math.exp(-(t - tl.now) / 38), real = tl.events.filter((e) => e.source === 'real').length;
  return (
    <header className="top">
      <div className="brand">SENTINEL-X<small>4D telecom digital twin</small></div>
      <div className={'badge ' + (pred ? 'pred' : 'obs')}>{pred ? `Simulated prediction · confidence ${pct(conf)}` : 'Observed · synthetic telemetry'}</div>
      <div className="seg mode">{[['blue', 'Blue team'], ['red', 'Red team']].map(([k, l]) => <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}</div>
      <div className="grow" />
      {real > 0 && <span className="chip">{real} real report{real > 1 ? 's' : ''}</span>}
      <button className="chip btn" onClick={() => feed(!tl.running)}>{tl.running ? 'Pause feed' : 'Resume feed'}</button>
      <button className="chip btn" onClick={resetFeed}>Restart demo</button>
      <span className={'chip conn ' + conn}>{conn === 'live' ? 'Backend live' : conn}</span>
    </header>
  );
}

function Timeline() {
  const { tl, playing, speed, live, play, pause, seek, goLive, setSpeed, select } = useStore();
  const t = useStore((s) => s.t);
  const max = tl.now + tl.H, p = (v) => (v / max) * 100;
  const marks = tl.events.filter((e) => e.sev === 'high' || e.sev === 'crit');
  const firstHigh = (marks[0] || { step: 15 }).step;
  return (
    <footer className="timeline">
      <div className="ctl">
        <button onClick={() => (playing ? pause() : play(t >= max - 0.01 ? 0 : undefined))}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { useStore.setState({ playing: false }); play(Math.max(0, firstHigh - 3)); }}>Replay attack</button>
        <select value={speed} onChange={(e) => setSpeed(+e.target.value)}>{[1, 2, 4, 8].map((s) => <option key={s} value={s}>{s}x</option>)}</select>
        <button className={live ? 'on' : ''} onClick={goLive}>Live</button>
        <span className="clk">{fmtTime(tl, t)}<small>{t > tl.now + 0.02 ? ` · T+${Math.round(t - tl.now)} min forecast` : t >= tl.now - 0.02 ? ' · now' : ` · T−${Math.round(tl.now - t)} min`}</small></span>
      </div>
      <div className="track">
        <div className="bar" style={{ background: `linear-gradient(90deg,var(--obs) ${p(tl.now)}%,var(--pred) ${p(tl.now)}%)` }} />
        <div className="nowmark" style={{ left: p(tl.now) + '%' }}>now</div>
        {marks.map((e) => <button key={e.id} className="ev" title={`${e.title} (${e.asset})`} style={{ left: p(e.step) + '%', background: SEV[e.sev] }} onClick={() => { seek(e.step); select(e.asset); }} />)}
        <input type="range" min="0" max={max} step="0.05" value={Math.min(t, max)} onChange={(e) => seek(+e.target.value)} aria-label="Timeline" />
      </div>
    </footer>
  );
}

export default function App() {
  const { init, topo, tl, selected, error, mode } = useStore();
  useEffect(() => { init(); }, []);
  useEffect(() => {
    const k = (e) => { if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT') { e.preventDefault(); const s = useStore.getState(); s.playing ? s.pause() : s.play(); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  if (!topo || !tl) return <div className="boot">{error || 'Connecting to SENTINEL-X backend…'}</div>;
  return (
    <div className="app red">
      <Scene />
      <TopBar /><Scenarios />
      {selected ? <AssetPanel /> : mode === 'red' ? <RedOverview /> : <Overview />}
      {mode === 'red' && <RedFeed />}
      <Timeline />
      {error && <div className="toast">{error}</div>}
    </div>
  );
}
