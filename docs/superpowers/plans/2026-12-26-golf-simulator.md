# Golf Simulator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a native iPhone app that records a net swing, estimates ball speed and start direction, lets the golfer confirm the numbers, and shows the ball landing on a course scene with carry distance.

**Architecture:** Pure Swift `GolfCore` holds the flight model, landing map, shot reader, review confirmation, and shot log so those checks run on Linux. The iOS app target owns the camera, SwiftUI screens, and on-device storage, and calls `GolfCore` for every shot calculation.

**Tech Stack:** Swift 6, SwiftUI, AVFoundation, XCTest. iOS 18 deployment target. iPhone only.

## Global Constraints

- Native iPhone app, written in Swift.
- Shot measurement comes from the camera, then the golfer confirms or edits the numbers before the ball flies.
- Hitting venue is a net or screen.
- Course scene: fairway, rough, bunker, and green, plus carry distance and the landing spot.
- Recording, tracking, flight, and saved shots stay on the phone and work offline.
- Camera-to-ball distance defaults to 10 feet.
- Launch angle starts at 18 degrees.
- Every shot uses 4000 rpm of backspin.
- Course scene is 300 yards long and 80 yards wide, centered on the target line.
- Green: carry from 140 to 165 yards, and within 12 yards of the target line.
- Bunker: carry from 145 to 160 yards, and 13 to 22 yards right of the target line.
- Fairway: within 18 yards of the target line, and not already classed as green or bunker.
- Rough: every other landing inside the scene.
- Past 300 yards or more than 40 yards off the target line: show the ball at the scene edge and class the surface as rough.
- Normal shot check: ball speed from 30 to 200 mph and start direction within 30 degrees of the target line.
- No hole play, putting, scorecard, server upload, or spin measurement.

---

### Task 1: Flight model and landing map

**Files:**
- Create: `Package.swift`
- Create: `Sources/GolfCore/ShotInput.swift`
- Create: `Sources/GolfCore/FlightModel.swift`
- Create: `Sources/GolfCore/LandingMap.swift`
- Test: `Tests/GolfCoreTests/FlightModelTests.swift`
- Test: `Tests/GolfCoreTests/LandingMapTests.swift`

**Interfaces:**
- Produces: `ShotInput(ballSpeedMph:startDirectionDegrees:launchAngleDegrees:)`, `FlightResult(carryYards:lateralYards:surface:displayCarryYards:displayLateralYards:)`, `FlightModel.fly(_:)`, `LandingMap.surface(carryYards:lateralYards:)`, `LandingSurface` cases `fairway`, `rough`, `bunker`, `green`.

- [ ] **Step 1: Write the failing tests**

`LandingMapTests` checks the spec order: 150 yards on the line is green, 150 yards and 16 yards right is bunker, 120 yards and 10 yards right is fairway, 120 yards and 25 yards right is rough, 320 yards is rough at the edge.

`FlightModelTests` checks that the same input returns the same carry twice, that a higher ball speed carries farther, and that a positive start direction lands right of the target line.

- [ ] **Step 2: Run tests to verify they fail**

Run: `swift test --filter LandingMapTests`
Expected: FAIL because `LandingMap` is missing.

- [ ] **Step 3: Write the flight model and landing map**

Use a fixed 4000 rpm backspin. Integrate gravity, drag, and lift until the ball returns to launch height. Convert the confirmed start direction into lateral yards. Classify the landing with the spec rules and clamp the displayed point to the scene edge.

- [ ] **Step 4: Run tests to verify they pass**

Run: `swift test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add Package.swift Sources/GolfCore Tests/GolfCoreTests
git commit -m "Add the flight model and course landing map."
```

### Task 2: Shot reader

**Files:**
- Create: `Sources/GolfCore/BallSample.swift`
- Create: `Sources/GolfCore/ShotReader.swift`
- Test: `Tests/GolfCoreTests/ShotReaderTests.swift`

**Interfaces:**
- Consumes: camera-to-ball distance in feet.
- Produces: `BallSample(timeSeconds:xPixels:yPixels:)`, `ShotEstimate.measured(ballSpeedMph:startDirectionDegrees:)`, `ShotEstimate.failed`, `ShotReader.estimate(samples:cameraDistanceFeet:frameWidthPixels:)`.

- [ ] **Step 1: Write the failing tests**

A known pixel path at 10 feet produces a speed inside 30 to 200 mph and a start direction matching the path. An empty sample list returns `.failed`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `swift test --filter ShotReaderTests`
Expected: FAIL because `ShotReader` is missing.

- [ ] **Step 3: Write the shot reader**

Treat the frame width as a 70 degree horizontal field of view at the entered camera distance. Speed is real-world distance between the first and last tracked samples divided by elapsed time, converted to mph. Start direction is the horizontal angle of that path, in degrees, positive to the right.

- [ ] **Step 4: Run tests to verify they pass**

Run: `swift test --filter ShotReaderTests`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add Sources/GolfCore/BallSample.swift Sources/GolfCore/ShotReader.swift Tests/GolfCoreTests/ShotReaderTests.swift
git commit -m "Add camera-based ball speed and direction estimates."
```

### Task 3: Review confirmation and shot log

**Files:**
- Create: `Sources/GolfCore/ReviewDraft.swift`
- Create: `Sources/GolfCore/ShotRecord.swift`
- Create: `Sources/GolfCore/ShotLog.swift`
- Test: `Tests/GolfCoreTests/ReviewDraftTests.swift`
- Test: `Tests/GolfCoreTests/ShotLogTests.swift`

**Interfaces:**
- Consumes: `ShotEstimate`, `ShotInput`, `FlightModel.fly`.
- Produces: `ReviewDraft` with editable `ballSpeedMph`, `startDirectionDegrees`, and `launchAngleDegrees` defaulting to 18; `ReviewDraft.confirmedInput()`; `ReviewDraft.isOutsideNormalShot`; `ShotRecord`; `ShotLog.save`, `ShotLog.load`, `ShotLog.all`.

- [ ] **Step 1: Write the failing tests**

An edited speed is the value `confirmedInput()` returns. A speed of 20 mph is outside a normal shot. A saved record reloads with the same numbers. Discarding a draft writes nothing.

- [ ] **Step 2: Run tests to verify they fail**

Run: `swift test --filter ReviewDraftTests`
Expected: FAIL because `ReviewDraft` is missing.

- [ ] **Step 3: Write review confirmation and the shot log**

Store records as JSON in a directory the caller provides. Copy the clip beside the record. A failed write throws and leaves the previous log unchanged.

- [ ] **Step 4: Run tests to verify they pass**

Run: `swift test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add Sources/GolfCore Tests/GolfCoreTests
git commit -m "Add shot review confirmation and the on-device shot log."
```

### Task 4: iPhone app screens and camera

**Files:**
- Create: `GolfSimulator.xcodeproj/project.pbxproj`
- Create: `App/GolfSimulatorApp.swift`
- Create: `App/Info.plist`
- Create: `App/SessionModel.swift`
- Create: `App/CameraRecorder.swift`
- Create: `App/BallTracker.swift`
- Create: `App/SetupView.swift`
- Create: `App/RecordView.swift`
- Create: `App/ReviewView.swift`
- Create: `App/CourseView.swift`
- Create: `App/ShotLogView.swift`
- Create: `README.md`

**Interfaces:**
- Consumes: `ShotReader`, `ReviewDraft`, `FlightModel`, `ShotLog`.
- Produces: the iPhone app with setup, record, review, course result, and saved shots.

- [ ] **Step 1: Build the app shell and camera**

Request rear-camera permission. Prefer 240 fps at 1080p, otherwise the next best rate, and show the rate in use. If permission is denied, explain that the camera is required and offer a control that opens Settings.

- [ ] **Step 2: Build setup, record, review, course, and log screens**

Setup collects camera-to-ball distance, default 10 feet, with the down-the-line guide. Record saves the clip. After recording, `BallTracker` samples the ball and `ShotReader` estimates the shot. Review plays the clip slowly and lets the golfer edit speed, direction, and launch angle. Confirm runs `FlightModel` and shows the course scene. Leaving review without confirming saves nothing. A save error stays on the review screen.

- [ ] **Step 3: Run core tests and document the Mac install**

Run: `swift test`
Expected: PASS

Update `README.md` with the Xcode steps to run the app on an iPhone 17 Pro Max.

- [ ] **Step 4: Commit**

```bash
git add App GolfSimulator.xcodeproj README.md
git commit -m "Add the iPhone camera flow and course landing screens."
```
