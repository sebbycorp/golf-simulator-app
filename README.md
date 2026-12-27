# Range Shot

Native iPhone app for an iPhone 17 Pro Max. Record a swing into a net, confirm the estimated ball speed and start direction, and watch the ball land on a course scene with carry distance.

## Run on the phone

This repository cannot be installed from Linux. On a Mac:

1. Open `RangeShot.xcodeproj` in Xcode.
2. Select your team under Signing & Capabilities.
3. Connect the iPhone 17 Pro Max and run the RangeShot scheme.
4. Allow camera access.

Set the phone down the line, about 10 feet from the ball, with the ball and the net in frame. Record the swing, stop, then correct speed, direction, or launch angle before the shot flies.

## Tests

The shot math lives in the `GolfCore` Swift package:

```bash
swift test
```

## What stays on the phone

Clips and confirmed shots are saved in the app's documents folder. Nothing is uploaded.
