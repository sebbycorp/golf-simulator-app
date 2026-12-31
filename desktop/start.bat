@echo off
setlocal
set ROOT=%~dp0

cd /d "%ROOT%game"
if not exist node_modules (
  call npm install
)

cd /d "%ROOT%tracker"
py -m pip install -r requirements.txt >nul

cd /d "%ROOT%game"
start "Range Shot Game" cmd /c "npm run dev -- --host 127.0.0.1 --port 5173"

cd /d "%ROOT%tracker"
if /I "%~1"=="--simulate" (
  start "Range Shot Tracker" cmd /c "py tracker.py --simulate"
) else (
  start "Range Shot Tracker" cmd /c "py tracker.py"
)

echo Range Shot desktop is starting.
echo Game:    http://127.0.0.1:5173
echo Tracker: ws://127.0.0.1:8765
echo Close the two console windows to stop.
