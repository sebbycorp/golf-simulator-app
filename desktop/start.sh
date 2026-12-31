#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
SIM_FLAG="${1:-}"

cd "$ROOT/game"
if [ ! -d node_modules ]; then
  npm install
fi

cd "$ROOT/tracker"
python3 -m pip install -r requirements.txt >/dev/null

cd "$ROOT/game"
npm run dev -- --host 127.0.0.1 --port 5173 &
GAME_PID=$!

cd "$ROOT/tracker"
if [ "$SIM_FLAG" = "--simulate" ] || [ "$SIM_FLAG" = "simulate" ]; then
  python3 tracker.py --simulate &
else
  python3 tracker.py &
fi
TRACKER_PID=$!

cleanup() {
  kill "$GAME_PID" "$TRACKER_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "Range Shot desktop is starting."
echo "Game:    http://127.0.0.1:5173"
echo "Tracker: ws://127.0.0.1:8765"
echo "Press Ctrl+C to stop both processes."
wait
