import React, { useEffect } from 'react';
import { useStore, fmtTime } from './store.js';

const pct = (v) => Math.round(v * 100) + '%';
const COL = { observed: '#ff3b3b', predicted: '#d946ef', pending: '#8a6f6f', 'not reached': '#4d7a5c', blocked: '#2dd4bf' };

export function RedFeed() {
  const { tl, scenario, attacker, view, setRed } = useStore();
  const t = useStore((s) => s.t), step = Math.round(t);
  useEffect(() => {
    const ac = new AbortController();
    const h = setTimeout(() => {
      useStore.getState().fetchRed(step, view === 'baseline' ? 'baseline' : scenario, attacker, ac.signal).then(setRed).catch(() => {});
    }, 150);
    return () => { clearTimeout(h); ac.abort(); };
  }, [step, scenario, attacker, view, tl && tl.now]);
  return null;
}

export function PersonaBlock() {
  const { topo, attacker, setAttacker, mode } = useStore();
  if (mode !== 'red') return null;
  return (
    <div className="persona">
      <h2>Attacker profile</h2>
      <p className="note">Changes the simulated attack speed. History stays the same, forecasts change.</p>
      {Object.entries(topo.attackers).map(([k, a]) => (
        <button key={k} className={'scn' + (attacker === k ? ' on' : '')} style={{ '--c': '#ff3b3b' }} onClick={() => setAttacker(k)}>
          <b>{a.label}</b><span>{a.desc}</span>
        </button>))}
    </div>
  );
}

export function RedOverview() {
  const { red, tl, topo, select, scenario, view } = useStore();
  if (!red) return <aside className="panel right"><p className="dim">Computing attack paths…</p></aside>;
  const scnLabel = view === 'baseline' ? 'no defense' : topo.scenarios[scenario].label;
  return (
    <aside className="panel right">
      <h2>Red team view</h2>
      <div className="sub">{topo.attackers[red.attacker].label} vs {scnLabel} · {fmtTime(tl, red.step)}</div>
      <div className={'src ' + (red.predicted ? 'pred' : 'obs')}>{red.predicted ? 'Simulated forecast' : 'Observed (synthetic telemetry)'} · {red.footholds.length} foothold{red.footholds.length === 1 ? '' : 's'}</div>
      <h3>Kill chain <small>MITRE ATT&amp;CK</small></h3>
      <ul className="list chain">
        {red.stages.map((s) => (
          <li key={s.id} title={s.desc}>
            <i className="dot" style={{ background: COL[s.state] }} />
            <b>{s.name}</b> <em>{s.tech}</em>
            <small>{s.tactic} · {s.state === 'blocked' ? 'blocked by this defense' : s.state === 'not reached' ? 'not reached in forecast'
              : s.state === 'pending' ? `expected ${fmtTime(tl, s.first)}` : `${s.state === 'predicted' ? 'predicted' : 'reached'} ${fmtTime(tl, s.first)}`}
              {s.delay > 0 ? ` · ${s.delay} min later than with no defense` : ''}</small>
          </li>))}
      </ul>
      <h3>Paths to core functions</h3>
      <ul className="list">
        {red.paths.map((p) => (
          <li key={p.target}>
            <b>{p.name}</b> {p.compromised ? <span className="hot">compromised</span> : p.path ? <span>{pct(p.probability)} path likelihood</span> : <span className="ok">no path</span>}
            <small>{p.path ? p.path.join(' → ') : 'every route is isolated'}{!p.compromised && p.eta !== null ? ` · reached ${fmtTime(tl, p.eta)}` : ''}</small>
          </li>))}
      </ul>
      <h3>Next likely targets</h3>
      {red.frontier.length ? <ul className="list">{red.frontier.map((f) => <li key={f.id} className="click" onClick={() => select(f.id)}>{f.name}<small>{f.zone} · {pct(f.likelihood)} likelihood</small></li>)}</ul> : <p className="dim">None: no active foothold can reach a new asset.</p>}
      <p className="note">Simulation only. Technique IDs come from the public MITRE ATT&amp;CK taxonomy. No exploit code and no real scanning exist in this project.</p>
    </aside>
  );
}
