# 🚑 AI Emergency Mobility Orchestrator: Mysuru Digital Twin

**Every red light an ambulance meets is a queue it has to wait behind. We clear the queue before the ambulance gets there.**

A complete prototype of a city command-centre system that gets ambulances through Mysuru traffic faster:
it predicts each ambulance's arrival at every junction, opens the green early enough for the red-light
queue to drive away, coordinates up to five ambulances so they never get conflicting greens, sends each
one to a different suitable hospital, and stores everything on a real backend.

> **Honest scope:** this is a software simulation (digital twin). Traffic, cameras, siren sensors, GPS and
> signal controllers are simulated. No real signals are controlled. The backend security (signed tokens,
> replay protection), database, API and live stream are real, working code.

---

## Quick start

### Option A: full project with backend (recommended for judging)
```bash
# Windows: double-click run.bat     macOS / Linux: ./run.sh
pip install -r requirements.txt
python -m uvicorn backend.main:app --port 8000
```
Then open:
| Page | URL |
|---|---|
| Simulator (main demo) | http://localhost:8000 |
| Command-centre monitor (open on a second screen or phone) | http://localhost:8000/monitor.html |
| Interactive API docs | http://localhost:8000/docs |

The header shows **● BACKEND CONNECTED** when the simulator is talking to the server.

### Option B: no install, offline
Double-click `standalone/orchestrator-standalone.html`. Everything in the simulation works; the
header shows **BACKEND: OFFLINE DEMO** and nothing is stored on a server.

### Run the tests
```bash
python -m pytest -q          # 13 backend tests: auth, forgery, replay, evidence upload, live stream …
```

---

## What to show in 5 minutes
1. **🎬 Start full demo**: scripted, repeatable rush-hour scenario with 5 ambulances (A–E) to 5 hospitals.
2. **🔍 Junction Lens** (below the map): red-light queue counted → ambulance predicted 1–2 junctions early →
   early-green time calculated → queue drives away → lane empty → ambulance passes → payback green.
3. **🔊 Voice + 🚨 siren**: junction loudspeaker announcements; the siren gets louder as the ambulance nears.
4. **📱 Driver phone + 📸 enforcement camera**: drivers get "Move left"; those who don't are recorded.
5. **🐘 City condition → Dasara** (or 🌧 Heavy rain): routes change around the procession and crowds.
6. **⛔ Fake priority request**: denied locally *and* by the server ("invalid signature").
7. **Mission report**: per-ambulance time saved, queues cleared, payback green, time-loss heatmap with
   suggestions for the city, enforcement summary.
8. **Monitor page**: the same mission live from the server: missions, verified requests, evidence.

## Features
| Area | What it does |
|---|---|
| Rush-hour traffic | ~800 vehicles: cars, two-wheelers, autos, buses, school buses, trucks, tankers, vans, bicycles, pedestrians |
| Safe passage | Vehicles ahead pull over to the kerb and stop until the ambulance has passed; oncoming traffic slows and keeps left; while an ambulance crosses, every other approach holds at its stop line; the ambulance only enters a junction once no vehicle's path crosses its own |
| Predictive queue release | Green opens early by `queue × learned discharge rate + start-up + clearance + safety` |
| Self-calibrating junctions | Every early green measures the real discharge rate and updates that junction |
| Payback green | Cross street gets extra green afterwards for the time it was held |
| Multi-ambulance fleet | Up to 5 at once, conflict prediction, reroute or sequence, distinct hospitals |
| Hospital choice | ETA, load, ICU, capability, risk; one hospital per ambulance |
| Life-vs-City engine | Patient value vs cross-traffic cost decides natural / soft / full / defer |
| Safety | All-red clearance, box-empty check, pedestrian protection, local safe mode on network loss |
| City conditions | Dasara event mode (closures, crowds, diverted traffic) and heavy-rain mode (waterlogging) |
| Enforcement | Camera snapshot + plate + delay caused (simulated evidence, no challan) |
| Time-loss map | Where and why ambulances lost seconds, with fixes for the city |
| Voice + siren | Speech-synthesis announcements; synthesised wail/yelp siren with distance volume |
| Backend | FastAPI + SQLite, HMAC-SHA256 tokens, replay/freshness checks, evidence storage, WebSocket live stream |

## Project layout
```
backend/            FastAPI server (main.py), security.py, database.py, config.py, data/*.json
frontend/           index.html, monitor.html, css/styles.css, js/00…21-*.js (one file per module)
standalone/         orchestrator-standalone.html (single offline file, built from frontend/)
scripts/            build_standalone.py
tests/              test_api.py (pytest)
docs/               ARCHITECTURE.md, DEMO_GUIDE.md
storage/            created at runtime: orchestrator.db, evidence images, server secret (not committed)
```
After editing anything in `frontend/`, run `python scripts/build_standalone.py` to refresh the offline file.

## Requirements
Python 3.10+ and a modern browser (Chrome or Edge recommended for voice). Voice and siren need one click on
the page first (browser autoplay rule).
