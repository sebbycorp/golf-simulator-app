# Range Shot

Native iPhone golf simulator for iOS 18. Record a swing into a net, confirm the numbers, and watch a comic-book ball flight on a 3D driving range.

## Run on the phone

This repository cannot be installed from Linux. On a Mac:

1. Open `RangeShot.xcodeproj` in Xcode.
2. Select your team under Signing & Capabilities.
3. Connect an iPhone running iOS 18 and run the RangeShot scheme.
4. Allow camera access. Allow the microphone if you turn on Hands-Free Bay Mode.

Set the phone down the line, about 10 feet from the ball, with the ball and the net in frame. Tap the gold reticle onto the ball. Pick a club, record the swing, then correct speed, direction, launch, or spin before the shot flies.

Hands-Free Bay Mode keeps a rolling camera buffer and clips the swing when it hears the strike. Manual Record / Stop stays available.

## What you can do

- Fly the shot on a cel-shaded 3D range with a glowing tracer, apex, carry, and roll-out.
- Toggle a top-down comic overview of the landing.
- Play Closest to the Pin: 10 shots, rotating targets, points, and streaks.
- Open Dispersion to see per-club landing dots and averages.
- Reopen a saved shot to replay the clip and the landing.

## Tests

The shot math lives in the `GolfCore` Swift package:

```bash
swift test
```

GitHub Actions runs the same tests on pushes and pull requests.

## What stays on the phone

Clips and confirmed shots are saved in the app's documents folder. Nothing is uploaded.
