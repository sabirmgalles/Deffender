import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import * as S from './sim.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = +process.env.PORT || 8787, TICK_MS = +process.env.TICK_MS || 2500;
const clock = { now: S.NOW_START, running: true };
const app = express();
app.use(express.json({ limit: '20kb' }));

app.get('/api/health', (_q, r) => r.json({ ok: true, now: clock.now, running: clock.running, telemetry: 'synthetic' }));
app.get('/api/topology', (_q, r) => r.json({
  zones: S.ZONES, assets: S.ASSETS, links: S.LINKS, startISO: S.START_ISO, H: S.H, crown: S.CROWN, attackers: S.ATTACKERS,
  scenarios: Object.fromEntries(Object.entries(S.SCENARIOS).map(([k, v]) => [k, { label: v.label, desc: v.desc }])),
}));
const attOf = (q) => (S.ATTACKERS[q.query.attacker] ? q.query.attacker : 'apt');
app.get('/api/timeline', (q, r) => {
  const now = clock.now, att = attOf(q);
  r.json({ now, H: S.H, running: clock.running, startISO: S.START_ISO, telemetry: 'synthetic', attacker: att, observed: S.getObserved(now), pred: S.predict(now, att), events: S.eventsUpTo(now) });
});
app.get('/api/asset/:id', (q, r) => {
  const step = Number.isFinite(+q.query.step) ? +q.query.step : clock.now;
  const d = S.assetDetail(q.params.id, step, String(q.query.scenario || 'ai'), clock.now, attOf(q));
  d ? r.json(d) : r.status(404).json({ error: 'unknown asset' });
});
app.get('/api/redteam', (q, r) => {
  const step = Number.isFinite(+q.query.step) ? +q.query.step : clock.now;
  r.json(S.redteam(step, String(q.query.scenario || 'baseline'), attOf(q), clock.now));
});
// Adapter point for REAL observations (SIEM / NMS webhook). Stored and flagged source:"real".
app.post('/api/ingest', (q, r) => {
  const { asset, severity = 'med', title } = q.body || {};
  if (!S.ASSETS.some((a) => a.id === asset)) return r.status(400).json({ error: 'unknown asset id' });
  if (!['low', 'med', 'high', 'crit'].includes(severity)) return r.status(400).json({ error: 'severity must be low|med|high|crit' });
  if (typeof title !== 'string' || !title.trim() || title.length > 200) return r.status(400).json({ error: 'title required (max 200 chars)' });
  const e = S.addRealEvent(asset, severity, title.trim(), clock.now);
  broadcast({ type: 'event', event: e, now: clock.now }); r.status(201).json(e);
});
app.post('/api/clock', (q, r) => {
  const b = q.body || {};
  if (b.reset) { clock.now = S.NOW_START; clock.running = true; }
  if (Number.isInteger(b.now)) clock.now = Math.min(S.NOW_MAX, Math.max(10, b.now));
  if (typeof b.running === 'boolean') clock.running = b.running && clock.now < S.NOW_MAX;
  broadcast({ type: 'clock', now: clock.now, running: clock.running }); r.json(clock);
});

const dist = path.join(__dirname, '../dist');
if (fs.existsSync(dist)) app.use(express.static(dist));
app.get(/^\/(?!api|ws).*/, (_q, r) => (fs.existsSync(path.join(dist, 'index.html')) ? r.sendFile(path.join(dist, 'index.html')) : r.status(404).send('Frontend not built. Run "npm run build" or use "npm run dev".')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
function broadcast(m) { const s = JSON.stringify(m); wss.clients.forEach((c) => c.readyState === 1 && c.send(s)); }
wss.on('connection', (ws) => ws.send(JSON.stringify({ type: 'hello', now: clock.now, running: clock.running })));
setInterval(() => {
  if (!clock.running) return;
  clock.now = Math.min(S.NOW_MAX, clock.now + 1);
  if (clock.now >= S.NOW_MAX) clock.running = false;
  broadcast({ type: 'tick', now: clock.now, running: clock.running, ts: Date.now() });
}, TICK_MS);
server.listen(PORT, () => console.log(`SENTINEL-X API + WS on http://localhost:${PORT}`));
