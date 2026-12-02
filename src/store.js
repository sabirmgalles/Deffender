import { create } from 'zustand';
import { clock } from './sample.js';

const j = async (u, o) => { const r = await fetch(u, o); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
let inflight = false, pending = false, ws;

export const useStore = create((set, get) => ({
  topo: null, idx: {}, tl: null, t: 0, playing: false, speed: 2, live: true,
  mode: 'blue', attacker: 'apt', red: null, scenario: 'ai', view: 'scenario', selected: null, hovered: null, conn: 'connecting', error: null,
  layers: { heat: true, traffic: true, zones: true },
  select: (id) => set({ selected: id }),
  setMode: (mode) => set({ mode }),
  setAttacker: (attacker) => { set({ attacker }); get().refresh(); },
  setRed: (red) => set({ red }),
  hover: (id) => set({ hovered: id }),
  setScenario: (scenario) => set({ scenario, view: 'scenario' }),
  setView: (view) => set({ view }),
  setSpeed: (speed) => set({ speed }),
  toggleLayer: (k) => set((s) => ({ layers: { ...s.layers, [k]: !s.layers[k] } })),
  seek: (t) => { clock.t = t; set({ t, live: false, playing: false }); },
  play: (from) => { if (from !== undefined) clock.t = from; set({ playing: true, live: false, t: clock.t }); },
  pause: () => set({ playing: false }),
  goLive: () => set({ live: true, playing: false }),
  async init() {
    try {
      const topo = await j('/api/topology');
      set({ topo, idx: Object.fromEntries(topo.assets.map((a) => [a.id, a.index])) });
      await get().refresh(true);
      get().connect();
    } catch (e) { set({ error: 'Backend unreachable. Start it with "npm start" (or "npm run dev").', conn: 'offline' }); setTimeout(() => get().init(), 3000); }
  },
  async refresh(first) {
    if (inflight) { pending = true; return; }
    inflight = true;
    try {
      const tl = await j('/api/timeline?attacker=' + get().attacker);
      set({ tl, error: null });
      if (first) { clock.t = tl.now; set({ t: tl.now }); }
    } catch (e) { set({ error: 'Lost connection to backend' }); }
    inflight = false;
    if (pending) { pending = false; get().refresh(); }
  },
  connect() {
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    ws = new WebSocket(url);
    ws.onopen = () => { set({ conn: 'live' }); get().refresh(); };
    ws.onmessage = () => get().refresh();
    ws.onclose = () => { set({ conn: 'reconnecting' }); setTimeout(() => get().connect(), 1500); };
    ws.onerror = () => ws.close();
  },
  async feed(running) { await j('/api/clock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ running }) }); },
  async resetFeed() { await j('/api/clock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reset: true }) }); clock.t = 60; set({ live: true, playing: false }); },
  async fetchRed(step, scenario, attacker, signal) { return j(`/api/redteam?step=${step}&scenario=${scenario}&attacker=${attacker}`, { signal }); },
  async fetchDetail(id, step, scenario, signal) { return j(`/api/asset/${id}?step=${step}&scenario=${scenario}&attacker=${get().attacker}`, { signal }); },
}));
export const fmtTime = (tl, step) => {
  const d = new Date(new Date(tl.startISO).getTime() + Math.round(step) * 60000);
  return d.toISOString().slice(11, 16) + ' UTC';
};
