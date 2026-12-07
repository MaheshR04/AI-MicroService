@echo off
title Enterprise CX Guardian — Backend Services (5000 & 8000)
echo Starting Express Backend (Port 5000) and Python AI Service (Port 8000)...
start "Express Backend (5000)" cmd /k "cd /d "%~dp0server" && npm run dev"
start "Python AI Service (8000)" cmd /k "cd /d "%~dp0ai-service" && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload"
echo Both backend windows launched! Keep them open while using the dashboards.
