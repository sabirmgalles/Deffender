# SENTINEL-X · 4D telecom digital twin

React Three Fiber frontend + Node/Express/WebSocket backend.

    npm install
    npm run dev      # API :8787 + Vite :5173  -> open http://localhost:5173
    npm run build && npm start   # production-style, everything on http://localhost:8787
    npm test         # simulation self-test (bounds, determinism, mitigation ordering)

## How frontend and backend connect
- GET  /api/topology   assets, links, zones, scenario list
- GET  /api/timeline   observed history to NOW + 40-minute forecasts for 4 defense scenarios
- GET  /api/asset/:id?step=&scenario=   Network DNA, incidents, traffic, vulnerabilities, predicted risk, recommendations
- WS   /ws   live clock; on every tick the UI refetches the timeline (1 simulated minute per 2.5 s)
- POST /api/ingest {asset, severity, title}   adapter for REAL alerts (SIEM/NMS webhook), shown as "real report"
- POST /api/clock {running|now|reset}   pause / resume / restart the demo

## Real vs simulated
All telemetry in this demo is synthetic and labelled so. Everything after the NOW marker is a simulated
forecast (violet, wireframe assets, confidence shown). To go live, replace the `observed` generator in
server/sim.js with your telemetry source and keep predict() as the forecast engine.
Vulnerability IDs are synthetic (SYN-2026-xxxx), not real CVEs.

## Red hat template and Red team mode
The whole app uses the red hat / terminal skin by default. Top bar: **Blue team / Red team** switches the view (defense view vs attacker view). Red team shows:
- a 9-stage kill chain mapped to public MITRE ATT&CK technique IDs, with state per stage (observed / predicted / blocked by the selected defense / delayed N min)
- the most probable attack path from current footholds to the core functions (UDM, AMF, UPF), drawn in 3D as an animated dashed line
- next likely targets, and 3 attacker profiles (Opportunist, APT crew, Nation-state) that change the simulated attack speed

API: `GET /api/redteam?step=&scenario=&attacker=`; `GET /api/timeline?attacker=` and `GET /api/asset/:id?attacker=` follow the chosen profile.
This is a risk-model simulation for defenders to rehearse and compare defenses. It contains no exploit code, scanners or malware.
