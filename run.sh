#!/usr/bin/env bash
# Start the AI Emergency Mobility Orchestrator (backend + frontend) on http://localhost:8000
set -e
cd "$(dirname "$0")"
python3 -m pip install -q -r requirements.txt
echo "Simulator: http://localhost:8000    Monitor: http://localhost:8000/monitor.html    API docs: http://localhost:8000/docs"
python3 -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
