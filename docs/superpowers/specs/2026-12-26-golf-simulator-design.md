# Golf simulator design

Date: 2026-12-26

## Goal

A native iPhone app for an iPhone 17 Pro Max. The golfer hits into a net. The app records the swing with the rear camera, estimates ball speed and start direction from the short flight before the net, lets the golfer correct those numbers, then shows the ball landing on a golf course scene with carry distance.

One shot is played at a time. The app does not play a hole and does not keep a scorecard.

## Decisions

- Native iPhone app, written in Swift. A Safari web app is out of scope because it cannot use the phone's high-frame-rate camera.
- Shot measurement comes from the camera, then the golfer confirms or edits the numbers before the ball flies.
- Hitting venue is a net or screen, indoors or in the yard.
- After a confirmed shot, the result is a golf course scene with fairway, rough, bunker, and green, plus carry distance and the landing spot.
- All recording, tracking, flight, and saved shots stay on the phone and work offline.
- Installing the app requires a Mac with Xcode. This repository holds the project. The phone build happens on that Mac.

## Shot flow

1. The golfer sets the iPhone on a stand, down the line, aimed at the ball and the net.
2. The app asks for camera permission and shows a live preview with a setup guide: phone height, distance, and the ball in frame.
3. During setup the golfer enters the distance from the camera to the ball, in feet. The default is 10 feet. The shot reader uses this distance to convert pixel motion into speed.
4. The golfer taps Record. The rear camera records the swing. The golfer hits into the net.
5. The app finds impact and tracks the ball until the net. It estimates ball speed and start direction.
6. The review screen plays the swing in slow motion and shows the estimates. The golfer can edit ball speed, start direction, and launch angle. Launch angle starts at 18 degrees because a net shot does not show launch angle reliably.
7. The golfer confirms. The ball flies on the course scene. The screen shows carry distance and where the ball landed: fairway, rough, bunker, or green.
8. The app saves the clip, the confirmed numbers, the carry, and the landing. The golfer can open a past shot or record the next one.

Leaving the review screen without confirming does not save the shot.

## App structure

The app has five parts. Data moves in one direction: camera clip, shot reader, golfer confirmation, flight and course, shot log.

### Camera

Opens the rear camera, shows the live preview, and records the swing. It requests the highest frame rate the phone grants this app, up to 240 fps at 1080p. If that rate is unavailable, it records at the next best rate and shows the rate on screen.

### Shot reader

After recording stops, finds impact and follows the ball for the short flight before the net. Estimates ball speed and start direction from ball movement between frames and the camera-to-ball distance entered at setup.

A phone camera does not measure spin. The flight uses 4000 rpm of backspin for every shot.

### Review

Plays the clip in slow motion and shows estimated ball speed, start direction, and the default launch angle. The golfer edits any of those three values, then confirms. The confirmed values are the only values the flight uses.

### Flight and course

A flight model uses confirmed ball speed, start direction, and launch angle, plus the fixed backspin. It produces carry distance and a landing point.

The course scene is a drawn landing area 300 yards long and 80 yards wide, centered on the target line. The golfer hits from the near end. Surface rules, checked in this order:

- Green: carry from 140 to 165 yards, and within 12 yards of the target line.
- Bunker: carry from 145 to 160 yards, and 13 to 22 yards right of the target line.
- Fairway: within 18 yards of the target line, and not already classed as green or bunker.
- Rough: every other landing inside the scene.
- If the landing is past 300 yards or more than 40 yards off the target line, the ball is shown at the scene edge and the surface is rough.

The scene shows the ball at rest, the surface, and the carry distance.

The course is a visual landing scene. There is no tee-to-green hole, no putting, and no score.

### Shot log

Saves each confirmed shot on the phone: the video file, camera-to-ball distance, confirmed ball speed, start direction, launch angle, carry distance, landing surface, and landing point. The golfer can reopen a saved shot and see the same numbers and clip. Nothing is uploaded.

## Failure cases

- Camera permission denied: explain that the app needs the camera, and offer a control that opens Settings.
- High frame rate unavailable: record at the next best rate and show the rate that was used.
- Ball or impact not found: keep the clip. The review screen says the estimate failed. The golfer enters ball speed, start direction, and launch angle before the ball flies.
- Estimate outside a normal golf shot: flag it on the review screen. A normal shot for this check is ball speed from 30 to 200 mph and start direction within 30 degrees of the target line. The golfer corrects or confirms before the ball flies.
- Review screen left without confirmation: do not add the shot to the log.
- Save failure: show an error and keep the review screen open so the confirmed shot is not discarded.

## Checks

- Flight model: known speed, direction, and launch angle produce a stable carry and a landing point on the course scene.
- Shot reader: sample frame sequences with a known ball path produce the expected speed and direction. A sequence with no ball reports that the estimate failed.
- Review: an edited speed, direction, or launch angle is the value the flight uses.
- Shot log: a confirmed shot reopens with the same numbers and clip.
- Device pass: a real swing on the iPhone 17 Pro Max, installed from a Mac with Xcode. This repository's Linux workspace cannot run the iPhone app.

## Out of scope

- Safari or other web app
- Server analysis or upload
- Full round, hole play, putting, or scorecard
- Spin measurement
- Android
- App Store submission
