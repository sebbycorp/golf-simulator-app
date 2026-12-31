# Range Shot

Native iPhone golf simulator for iOS 18. Put the phone on a side tripod, swing, and watch a comic-book ball flight chase the ball down the fairway. The loop is hands-free so the phone can AirPlay to a simulator screen.

## Run on the phone

This repository cannot be installed from Linux. On a Mac:

1. Open `RangeShot.xcodeproj` in Xcode.
2. Select your team under Signing & Capabilities.
3. Connect an iPhone running iOS 18, or pick an iOS Simulator.
4. Run the RangeShot scheme.
5. Allow camera and microphone access on a real phone.

Place the phone 6–8 feet to the side of the ball, aimed across the swing. The default distance is 7 feet. Drop a ball in the gold ring and wait for **Ball Ready — Swing!** The app reads ball speed and launch from the side-view flight, then immediately flies the shot. After the landing callout it counts down and returns to Ready.

In iOS Simulator there is no camera. Tap the highlighted **Demo Shot** button to inspect the 3D flight.

## What you can do

- Hands-free side-view capture with live ball lock.
- Instant comic-book 3D flight with a chase camera, gold tracer, and big TV-readable stats.
- Auto-Ready countdown after landing, plus hold, replay, and optional number adjust.
- Closest to the Pin, Dispersion, and a saved-shot log.

## Tests

The shot math lives in the `GolfCore` Swift package:

```bash
swift test
```

GitHub Actions runs the same tests on pushes and pull requests.

## What stays on the phone

Clips and shots are saved in the app's documents folder. Nothing is uploaded.
