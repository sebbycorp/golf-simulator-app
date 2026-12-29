# Range Shot Desktop

Cross-platform **Golf + Home Run Derby** simulator for an indoor bay TV or projector. A MacBook Pro or Windows PC runs the comic-book 3D game and, optionally, a dual-camera stereo tracker.

The existing iPhone app in `App/` and `Sources/` is unchanged.

## What you get

- Full-screen 16:9 WebGL game with cel-shaded comic fairways, ballparks, tracers, and chase cameras
- Golf Mode: Driver / 3W / 5I / 7I / PW, carry, total, apex, offline, shot history
- Home Run Derby: 10-out rounds, HR counter, longest HR, streak callouts, fireworks
- Live tracker WebSocket at `ws://localhost:8765` with automatic reconnect
- Built-in demo panel and `Space` hotkey when cameras are offline
- Dual ELP AR0234 USB 3.0 tracker with single-camera fallback and `--simulate`

## macOS setup

```bash
cd desktop/game
npm install
npm run build

cd ../tracker
python3 -m pip install -r requirements.txt

cd ..
chmod +x start.sh
./start.sh
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Use `./start.sh --simulate` to run the tracker without cameras.

Allow camera access if macOS asks. For 200 fps, quit other apps that already opened the ELP cameras.

## Windows setup

```bat
cd desktop\game
npm install
npm run build

cd ..\tracker
py -m pip install -r requirements.txt

cd ..
start.bat
```

Use `start.bat --simulate` for camera-free testing. If `py` is missing, install Python 3.12 from python.org and reopen the terminal.

## Camera placement

Use **2× ELP AR0234** (`ELP-U3GS0234C-IB550Y`, 5–50 mm manual zoom, USB 3.0 global shutter).

1. Mount both cameras on a rigid horizontal stereo bar, **200–240 mm** baseline.
2. Put the bar on one tripod, **side-on** to the hitting zone, about 7–10 ft from the ball.
3. Aim both lenses at the tee / plate so the ball sits near the center of each frame.
4. Lock zoom and focus. Do not bump the bar after calibration.
5. Prefer `1280×720 @ 200 fps` MJPEG. `1920×1200 @ 120 fps` also works if 200 fps is unavailable.

If only one camera enumerates, the tracker falls back to **SINGLE CAM** and still broadcasts speed and launch estimates.

## Calibration

Full stereo checkerboard (best accuracy):

```bash
cd desktop/tracker
python3 calibrate.py
```

Print a 9×6 checkerboard with 25 mm squares. Capture at least 8 pairs with SPACE, then press C.

Quick 2-minute start:

```bash
python3 calibrate.py --quick --baseline-mm 220 --known-mm 216
```

Enter the measured baseline, then click two points of known distance in the hitting zone (a club length or alignment stick works). This writes `stereo_calib.json`.

## Hitting

1. Start the game and tracker.
2. Pick **GOLF MODE** or **HOME RUN DERBY**.
3. Choose **YELLOW**, **WHITE**, or **CALIBRATE**.
4. Place the ball. The HUD shows `BALL LOCKED`, then `TRACKING` after impact.
5. After the flight, **PLACE A NEW BALL DOWN**. The next tracker shot auto-flies.

Golf needs a stationary ball lock (~0.4 s) so a hand placing the ball is ignored. Baseball triggers on high-speed motion, so tee shots and soft toss both work.

## Demo mode

If the tracker is offline, the game stays in **DEMO MODE**. Open the demo panel, pick a preset or drag Speed / Launch / Spray, then click **FIRE SHOT** or press **Space**.

## How to test

One command runs the game build, Vitest, tracker pytest, and Playwright end-to-end tests:

```bash
cd desktop
chmod +x test-all.sh
./test-all.sh
```

Windows:

```bat
cd desktop
test-all.bat
```

The script prints PASS or FAIL for each suite and a final summary. Playwright writes mode screenshots to `desktop/game/e2e/artifacts/`.

Individual suites:

```bash
cd desktop/game && npm test
cd desktop/game && npm run test:e2e
cd desktop/tracker && python3 -m pytest -q
```

