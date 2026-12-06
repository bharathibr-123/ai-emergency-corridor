#!/usr/bin/env bash
# Development start (SQLite, in-process bus). Production: docker compose up --build
set -e
cd "$(dirname "$0")"
python3 -m pip install -q -r requirements.txt
echo "Simulator: http://localhost:8000   Monitor: /monitor.html   API docs: /docs   (first start prints the generated admin password)"
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000
