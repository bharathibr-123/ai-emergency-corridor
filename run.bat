@echo off
REM Start the AI Emergency Mobility Orchestrator on http://localhost:8000
cd /d "%~dp0"
python -m pip install -q -r requirements.txt
echo Simulator: http://localhost:8000   Monitor: http://localhost:8000/monitor.html   API docs: http://localhost:8000/docs
start "" http://localhost:8000
python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
pause
