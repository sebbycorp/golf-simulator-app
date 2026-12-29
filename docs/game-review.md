# Range Shot game review

Review of `desktop/game` and `desktop/tracker` after the spin, wind, and surface pass. Skills used: router, physics-tuning, game-feel, camera-systems, game-ui-ux, game-visuals, shader-programming, threejs-materials-lighting, performance-optimization, level-design, and web-game-playtest.

## Playtest numbers

Measured on the production preview at 1600×900, Chromium with SwiftShader, after a golf slice was in the air.

| Metric | Value |
|---|---|
| Frame rate | 2.0 fps |
| Draw calls | 169 |
| Triangles | 63,819 |
| Main JS bundle | 1,077 kB (294 kB gzip) |

SwiftShader is a software rasterizer, so 2 fps is the cost of this scene on the playtest machine. The same build still has to hold 60 fps on a desktop GPU. 169 draw calls and 64k triangles are a comfortable desktop budget. The 1 MB bundle is the first load cost, mostly Three.js.

The playtest route was: open Golf Mode, read the calm wind banner, fire Big Slice, and confirm the tracking banner. The first pass found the wind readout clipped off the stat row, the fire button below the fold, and the wind banner covering the shot banner. Those three layout bugs are fixed. A later capture shows a slice at 90 yards right, a short cyan trace, and `12 MPH · FROM R` on the HUD.

## Physics and feel

Flight now estimates backspin and sidespin, integrates drag against the wind, and curves with Magnus lift. A 150 mph driver carries about 265 yards. A 120 mph 7-iron carries about 166 yards. Headwind shortens the drive and a tailwind lengthens it. Fairway, rough, green, and sand change bounce and roll. A steep, high-spin wedge checks on the green. Baseball liners that reach the wall below 8 ft bounce back.

What is still weak:

- Playback speeds the flight up. `GameView.play` maps the real flight into a 2.6–4.4 second window (`desktop/game/src/scene/GameView.ts`), so a 7 second drive feels shorter than the carry number.
- The golfer and batter swing is a short procedural pose, then the address pose returns (`desktop/game/src/scene/fortniteLook.ts`). The strike does not sell the curve that the tracer shows.
- Landing juice is a ring and a dust puff (`spawnLandingFx`). There is no camera punch, no turf scar, and no different sound for green versus bunker.
- Big Slice finishes about 90–112 yards right. The curve is readable, and it is larger than a typical range slice.

## Camera

The camera starts behind the player and follows the ball after launch (`followCamera` in `GameView.ts`). It keeps the landed ball in frame, which the bounce work needed.

What is still weak:

- The follow is a lerp toward the ball with no look-ahead and no deadzone, so the horizon jumps when the ball curves.
- There is no shot camera for the landing. The player sees the ball, and the green or the wall stays small.
- Derby uses the same follow. A home run leaves the park with little sense of the fence height.

## UI

The HUD is six skewed stat cards, a wind banner, club buttons, and a demo panel (`desktop/game/src/App.tsx`, `desktop/game/src/styles.css`). Wind, temperature, and altitude are adjustable. Tracker shots can carry `spinRpm`.

What is still weak:

- The demo panel covers the right third of a 1280×720 bay view. Hiding it is a manual click.
- Callouts are one centered word. A combo, a career best, or a wind change has no popup.
- The history table sits on the grass and competes with the landing camera.
- Tracker status is three pills. A missed lock does not say which camera lost the ball (`desktop/tracker/state_machine.py` only emits lock and shot states).

## Course and park

Golf is one tee, one fairway, one green at 165 yards, and one bunker (`golfSurface` in `desktop/game/src/physics/golf.ts`). Derby is one park with a 330/400 fence (`desktop/game/src/physics/baseball.ts`).

What is still weak:

- Every club plays the same hole. A wedge and a driver share one landing picture.
- There is no second pin, no water decision, and no reason to choose a club except the label.
- The park fence is a distance check. The wall bounce is new, and the wall itself is still a flat band.

## Tracker

`desktop/tracker` recovers speed, launch, and spray from the stereo pair and sends a shot. It does not estimate spin, and the game fills spin from the club and the spray. That is enough for the curve, and a real spin reading would replace the estimate.

## Top 10 enhancements

| # | Enhancement | Impact | Effort | Skill |
|---|---|---|---|---|
| 1 | Play the flight closer to real time, and hold the landing for a beat | High | S | game-feel |
| 2 | Camera look-ahead on the curve, then a lower landing camera | High | M | camera-systems |
| 3 | Angled score HUD with a combo popup such as `+1,200 x2` | High | S | game-ui-ux |
| 4 | Stronger sky, image-based light, bloom, and haze behind a quality toggle | High | M | game-visuals |
| 5 | Surface-specific landing sound, dust, and a short hit-stop | High | S | game-feel |
| 6 | A readable swing that finishes toward the shot shape | Medium | M | game-visuals |
| 7 | Keep the demo panel from covering the HUD on a 1280-wide bay | Medium | S | game-ui-ux |
| 8 | A second pin and a forced club choice | Medium | M | level-design |
| 9 | Split the Three.js bundle and drop unused loaders | Medium | S | performance-optimization |
| 10 | Tracker spin estimate from the two cameras | Medium | L | physics-tuning |

## Visual target

Sebastian compared the game with the Game Loop pictures he remembered: a lunar explorer, a Riviera time-trial car, and a snowboard trick with a score HUD. This repository's README does not contain those pictures. The installed skills README shows one Game Loop mockup, a yellow hatchback on a seaside descent. The target below is the polished look he asked for: a lit sky, a graded frame, a character that reads at a glance, haze, particles, and a HUD that pops a score.

### Gap

| Target | What the game does now | Gap |
|---|---|---|
| HDRI sky and image-based lighting | `sunny_clouds_2k.hdr` is loaded and applied as background and environment (`assetLibrary.ts`, `GameView.ts`) | The sky is bright and flat. Exposure sits near 1.06, and the fairway does not pick up a strong sun reflection. |
| Post stack: bloom, tone mapping, color grade, SSAO, depth of field | ACES tone mapping, a light Unreal bloom, an output pass, and a grade pass are already in the composer | Bloom strength is 0.08–0.10, so highlights barely glow. Three.js r188 no longer ships SSAOPass or a depth-of-field pass. Both need a custom pass. |
| Atmospheric fog and haze | Linear fog from 280 m to 820 m on the golf course | The near fairway stays clear. There is no height haze and no sun scattering, so the horizon looks cut out. |
| Character detail and animation | CC0 athletes with a short swing timer | Faces, cloth, and the follow-through stay simple. The swing does not match the ball flight. |
| Angled HUD and score popups | Stat cards are skewed, and the callout is one word | There is no combo, no multiplier, and no popup like `+1,200 x2`. |
| Particles | Sparks at launch, dust at landing, fireworks on a home run | The air is empty during flight. A slice leaves a thin tracer and little else. |

### What fits in Three.js at 60 fps

On a desktop GPU, this scene can keep HDRI lighting, ACES, a modest bloom, a color grade, and linear or height fog inside a 16.7 ms frame. Those passes are fill-rate costs, and the current 169 draw calls leave room for them.

SSAO and depth of field are the expensive pair. A half-resolution SSAO pass can fit at 60 fps if the quality toggle turns it off on a weak GPU. Depth of field is worth it on the landing camera and wasteful during the full flight. A skinned character with a real swing clip is cheap next to the post stack. The angled HUD and the combo popup are DOM, and they cost almost nothing.

The playtest machine rendered this frame at 2 fps under SwiftShader, with shadows already disabled for software GL. A quality toggle has to default to the current stack on a software renderer, and turn the heavier passes on only when the GPU can hold the frame.

The build now has a quality toggle. Standard keeps the previous bloom, sky, and grade. High raises bloom, sky intensity, environment light, saturation, and brings the haze closer. A fairway or green, and a home run, pops an angled combo such as `+2,974 x1`. SSAO, depth of field, and a new character rig are still open. The first high setting washed the golfer out, so the high values stay close to the standard frame.
