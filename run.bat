@echo off
cd /d "%~dp0"
python -m pip install -q -r requirements.txt
echo Simulator: http://localhost:8000   Monitor: /monitor.html   API docs: /docs
echo First start prints the generated admin password below.
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
