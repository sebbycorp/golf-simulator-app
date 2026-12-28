package com.rangeshot.golfcore

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.atan2
import kotlin.math.hypot

class FlightModelTests {
    @Test
    fun sameInputGivesTheSameCarry() {
        val input = ShotInput(140.0, 0.0, 18.0)
        val first = FlightModel.fly(input)
        val second = FlightModel.fly(input)
        assertEquals(first.carryYards, second.carryYards, 0.001)
        assertEquals(first.lateralYards, second.lateralYards, 0.001)
    }

    @Test
    fun fasterBallCarriesFarther() {
        val slow = FlightModel.fly(ShotInput(110.0, 0.0, 18.0))
        val fast = FlightModel.fly(ShotInput(150.0, 0.0, 18.0))
        assertTrue(fast.carryYards > slow.carryYards)
    }

    @Test
    fun positiveDirectionLandsRight() {
        val result = FlightModel.fly(ShotInput(140.0, 8.0, 18.0))
        assertTrue(result.lateralYards > 0)
    }

    @Test
    fun typicalDriveLandsOnTheScene() {
        val result = FlightModel.fly(ShotInput(140.0, 0.0, 18.0))
        assertTrue(result.carryYards > 80)
        assertTrue(result.carryYards < 320)
    }

    @Test
    fun trajectoryStartsAtTheBallAndEndsOnTheGround() {
        val result = FlightModel.fly(ShotInput(140.0, 0.0, 18.0))
        assertTrue(result.trajectory.size > 8)
        assertEquals(0.0, result.trajectory.first().carryYards, 0.01)
        assertEquals(0.0, result.trajectory.last().heightYards, 0.05)
        assertEquals(result.carryYards, result.trajectory.last().carryYards, 1.5)
    }

    @Test
    fun totalDistanceIncludesRoll() {
        val result = FlightModel.fly(ShotInput.fromClub(Club.DRIVER, 155.0, 0.0))
        assertTrue(result.rollYards > 4)
        assertTrue(result.totalYards > result.carryYards)
    }

    @Test
    fun apexFeetIsThreeTimesApexYards() {
        val result = FlightModel.fly(ShotInput(140.0, 0.0, 18.0))
        assertEquals(result.apexYards * 3.0, result.apexFeet, 0.001)
        assertTrue(result.flightTimeSeconds > 1.0)
    }
}

class ClubTests {
    @Test
    fun everyClubHasLaunchSpinAndRoll() {
        for (club in Club.entries) {
            assertTrue(club.defaultLaunchAngleDegrees > 8)
            assertTrue(club.defaultLaunchAngleDegrees < 36)
            assertTrue(club.defaultSpinRpm > 2000)
            assertTrue(club.rollFactor > 0)
        }
    }

    @Test
    fun sevenIronKeepsEighteenDegreeLaunch() {
        assertEquals(18.0, Club.IRON7.defaultLaunchAngleDegrees, 0.0)
    }
}

class BallAppearanceTests {
    @Test
    fun yellowBallPopsAgainstADarkMat() {
        val yellow = ColorPixel(236, 214, 42)
        val mat = ColorPixel(28, 32, 30)
        assertTrue(BallAppearance.matches(yellow, BallColorMode.YELLOW, null))
        assertFalse(BallAppearance.matches(mat, BallColorMode.YELLOW, null))
        assertFalse(BallAppearance.matches(yellow, BallColorMode.WHITE, null))
    }

    @Test
    fun whiteBallMatchesWhiteMode() {
        val white = ColorPixel(242, 240, 236)
        assertTrue(BallAppearance.matches(white, BallColorMode.WHITE, null))
        assertFalse(BallAppearance.matches(white, BallColorMode.YELLOW, null))
    }

    @Test
    fun calibratedSignatureLocksAMarkedBall() {
        val marked = ColorPixel(210, 64, 58)
        val signature = BallSignature(208.0, 66.0, 60.0)
        assertTrue(BallAppearance.matches(marked, BallColorMode.CALIBRATE, signature))
        assertFalse(BallAppearance.matches(ColorPixel(30, 30, 30), BallColorMode.CALIBRATE, signature))
    }

    @Test
    fun colorLockFindsAYellowBallOffCenterInTheZone() {
        val frame = colorFrame(80, 80, ColorPixel(24, 28, 26))
        paint(frame, 46, 38, 3, ColorPixel(240, 216, 36))
        val blob = BallDetector.lock(frame, 40.0, 40.0, 18.0, BallColorMode.YELLOW, null)
        assertNotNull(blob)
        assertEquals(46.0, blob!!.x, 2.0)
        assertEquals(38.0, blob.y, 2.0)
    }

    @Test
    fun sampledSignatureRoundTrips() {
        val frame = colorFrame(40, 40, ColorPixel(20, 20, 20))
        paint(frame, 20, 20, 3, ColorPixel(200, 70, 64))
        val signature = BallSignature.sample(frame, 20.0, 20.0, 3.0)
        assertNotNull(signature)
        assertEquals(200.0, signature!!.red, 8.0)
        val blob = BallDetector.lock(frame, 20.0, 20.0, 12.0, BallColorMode.CALIBRATE, signature)
        assertNotNull(blob)
    }
}

class BallLockTests {
    @Test
    fun steadyBlobInsideTheRingBecomesReady() {
        val engine = makeEngine()
        var snapshot = BallLockSnapshot(BallLockStatus.SEARCHING)
        for (step in 0 until 6) {
            snapshot = engine.ingest(
                BallObservation(step * 0.10, DetectedBlob(118.0, 206.0, 4.0, 230.0)),
            )
        }
        assertEquals(BallLockStatus.READY, snapshot.status)
        assertEquals("Ball Ready — Swing!", snapshot.pillText)
        assertEquals(118.0, snapshot.launchOriginX ?: 0.0, 0.5)
        assertEquals(206.0, snapshot.launchOriginY ?: 0.0, 0.5)
    }

    @Test
    fun missingBlobStaysSearching() {
        val engine = makeEngine()
        val snapshot = engine.ingest(BallObservation(0.0, null))
        assertEquals(BallLockStatus.SEARCHING, snapshot.status)
    }

    @Test
    fun handPlacementThenSettleBecomesReadyWithoutLaunching() {
        val engine = makeEngine()
        var snapshot = engine.ingest(
            BallObservation(0.00, DetectedBlob(100.0, 200.0, 10.0, 180.0), handInZone = true),
        )
        assertEquals(BallLockStatus.PLACING, snapshot.status)
        assertNotEquals(BallLockStatus.LAUNCHED, snapshot.status)

        snapshot = engine.ingest(
            BallObservation(0.12, DetectedBlob(108.0, 198.0, 5.0, 220.0), handInZone = true),
        )
        assertNotEquals(BallLockStatus.READY, snapshot.status)
        assertNotEquals(BallLockStatus.LAUNCHED, snapshot.status)

        for (step in 0 until 6) {
            snapshot = engine.ingest(
                BallObservation(0.20 + step * 0.10, DetectedBlob(112.0, 197.0, 4.0, 230.0)),
            )
        }
        assertEquals(BallLockStatus.READY, snapshot.status)
        assertFalse(snapshot.newBallReady)
        assertEquals(112.0, snapshot.launchOriginX ?: 0.0, 1.0)
    }

    @Test
    fun slowNudgeDoesNotLaunch() {
        val engine = readyEngine(110.0, 200.0)
        val snapshot = engine.ingest(
            BallObservation(1.00, DetectedBlob(114.0, 200.0, 4.0, 230.0)),
        )
        assertEquals(BallLockStatus.READY, snapshot.status)
    }

    @Test
    fun fastExitInSwingDirectionLaunchesFromSettledCentroid() {
        val engine = readyEngine(112.0, 198.0)
        val originX = engine.settledCentroidX ?: 0.0
        val snapshot = engine.ingest(
            BallObservation(0.62, DetectedBlob(168.0, 186.0, 4.0, 230.0)),
        )
        assertEquals(BallLockStatus.LAUNCHED, snapshot.status)
        assertEquals(originX, snapshot.launchOriginX ?: 0.0, 0.01)
    }

    @Test
    fun rightToLeftLaunchRequiresTheConfiguredDirection() {
        val engine = readyEngine(110.0, 200.0, HitterDirection.RIGHT_TO_LEFT)
        val wrongWay = engine.ingest(
            BallObservation(0.62, DetectedBlob(168.0, 198.0, 4.0, 230.0)),
        )
        assertNotEquals(BallLockStatus.LAUNCHED, wrongWay.status)

        val leftEngine = readyEngine(110.0, 200.0, HitterDirection.RIGHT_TO_LEFT)
        val launched = leftEngine.ingest(
            BallObservation(0.62, DetectedBlob(52.0, 190.0, 4.0, 230.0)),
        )
        assertEquals(BallLockStatus.LAUNCHED, launched.status)
    }

    @Test
    fun oldBallDoesNotRelockUntilTheZoneClears() {
        val engine = makeEngine()
        engine.beginPostShot(110.0, 200.0)
        var snapshot = BallLockSnapshot(BallLockStatus.SEARCHING)
        for (step in 0 until 6) {
            snapshot = engine.ingest(
                BallObservation(step * 0.10, DetectedBlob(110.0, 200.0, 4.0, 230.0)),
            )
        }
        assertNotEquals(BallLockStatus.READY, snapshot.status)
        assertFalse(snapshot.newBallReady)
    }

    @Test
    fun newBallDuringPostShotHoldSignalsReady() {
        val engine = makeEngine()
        engine.beginPostShot(110.0, 200.0)
        engine.ingest(BallObservation(0.00, null))
        var snapshot = BallLockSnapshot(BallLockStatus.SEARCHING)
        for (step in 0 until 6) {
            snapshot = engine.ingest(
                BallObservation(0.10 + step * 0.10, DetectedBlob(124.0, 194.0, 4.0, 230.0)),
            )
        }
        assertEquals(BallLockStatus.READY, snapshot.status)
        assertTrue(snapshot.newBallReady)
        assertEquals(124.0, snapshot.launchOriginX ?: 0.0, 1.0)
    }

    @Test
    fun jitteryBlobIsNotSteady() {
        assertFalse(BallLock.isSteady(listOf(100.0 to 200.0, 118.0 to 214.0, 90.0 to 188.0)))
        assertTrue(BallLock.isSteady(listOf(100.0 to 200.0, 102.0 to 201.0, 99.0 to 198.0)))
    }

    @Test
    fun lockFindsAStillBrightBall() {
        val pixels = IntArray(3600) { 30 }
        for (y in 28..32) {
            for (x in 28..32) {
                pixels[y * 60 + x] = 235
            }
        }
        val frame = GrayFrame(60, 60, pixels)
        val blob = BallDetector.lock(frame, 30.0, 30.0, 16.0)
        assertNotNull(blob)
        assertEquals(30.0, blob!!.x, 2.0)
        assertEquals(30.0, blob.y, 2.0)
    }

    private fun makeEngine(direction: HitterDirection = HitterDirection.LEFT_TO_RIGHT) =
        BallLockEngine(110.0, 200.0, 36.0, direction)

    private fun readyEngine(
        x: Double,
        y: Double,
        direction: HitterDirection = HitterDirection.LEFT_TO_RIGHT,
    ): BallLockEngine {
        val engine = makeEngine(direction)
        for (step in 0 until 6) {
            engine.ingest(BallObservation(step * 0.10, DetectedBlob(x, y, 4.0, 230.0)))
        }
        return engine
    }
}

class ShotReaderTests {
    @Test
    fun sideViewPathProducesSpeedAndLaunchAngle() {
        val samples = sideViewSamples(420.0, 1400.0, 28.0, 9.0, 8, 1.0 / 240.0)
        val estimate = ShotReader.estimateSideView(
            samples, 7.0, 1080.0, 1920.0, HitterDirection.LEFT_TO_RIGHT, true,
        )
        val measured = estimate as ShotEstimate.Measured
        assertTrue(measured.ballSpeedMph > 30)
        assertTrue(measured.ballSpeedMph < 200)
        assertTrue(measured.launchAngleDegrees > 8)
        assertTrue(measured.launchAngleDegrees < 30)
        assertTrue(kotlin.math.abs(measured.startDirectionDegrees) <= ShotReader.FAIRWAY_DIRECTION_LIMIT_DEGREES)
    }

    @Test
    fun rightToLeftUsesTheOppositeForwardAxis() {
        val samples = sideViewSamples(700.0, 1400.0, -32.0, 8.0, 8, 1.0 / 240.0)
        val estimate = ShotReader.estimateSideView(
            samples, 7.0, 1080.0, 1920.0, HitterDirection.RIGHT_TO_LEFT, true,
        )
        val measured = estimate as ShotEstimate.Measured
        assertTrue(measured.ballSpeedMph > 30)
        assertTrue(measured.launchAngleDegrees > 5)
    }

    @Test
    fun launchAngleMatchesAtanOfRiseOverRun() {
        val scale = ShotReader.feetPerPixel(7.0, 1080.0, true)!!
        val expected = atan2(20 * scale, 40 * scale) * 180 / Math.PI
        val samples = listOf(
            BallSample(0.0, 400.0, 1200.0),
            BallSample(0.01, 440.0, 1180.0),
        )
        val estimate = ShotReader.estimateSideView(
            samples, 7.0, 1080.0, 1920.0, HitterDirection.LEFT_TO_RIGHT, true,
        ) as ShotEstimate.Measured
        assertEquals(expected, estimate.launchAngleDegrees, 0.6)
    }

    @Test
    fun emptySamplesFail() {
        val estimate = ShotReader.estimateSideView(
            emptyList(), 7.0, 1080.0, 1920.0, HitterDirection.LEFT_TO_RIGHT, true,
        )
        assertEquals(ShotEstimate.Failed, estimate)
    }

    @Test
    fun noisyTrackingFallsBackToClubEstimate() {
        val resolved = ShotReader.resolve(ShotEstimate.Failed, Club.DRIVER)
        val estimated = resolved as ShotEstimate.Estimated
        assertEquals(Club.DRIVER.typicalBallSpeedMph, estimated.ballSpeedMph, 0.0)
        assertEquals(Club.DRIVER.defaultLaunchAngleDegrees, estimated.launchAngleDegrees, 0.0)
        assertTrue(resolved.isEstimated)
    }

    @Test
    fun wildSpeedIsTreatedAsNoisyAndFallsBack() {
        val wild = ShotEstimate.Measured(260.0, 0.0, 12.0)
        assertTrue(ShotReader.isNoisy(wild))
        val resolved = ShotReader.resolve(wild, Club.IRON7)
        assertTrue(resolved.isEstimated)
        assertEquals(Club.IRON7.typicalBallSpeedMph, resolved.ballSpeedMph)
    }

    @Test
    fun cleanMeasuredShotStaysMeasuredAndCentered() {
        val clean = ShotEstimate.Measured(148.0, 4.0, 12.0)
        val resolved = ShotReader.resolve(clean, Club.DRIVER) as ShotEstimate.Measured
        assertEquals(148.0, resolved.ballSpeedMph, 0.0)
        assertEquals(12.0, resolved.launchAngleDegrees, 0.0)
        assertTrue(kotlin.math.abs(resolved.startDirectionDegrees) <= ShotReader.FAIRWAY_DIRECTION_LIMIT_DEGREES)
    }

    @Test
    fun resolvedFallbackStillLandsOnTheFairway() {
        val resolved = ShotReader.resolve(ShotEstimate.Failed, Club.IRON7)
        val input = ShotInput(
            ballSpeedMph = resolved.ballSpeedMph ?: 0.0,
            startDirectionDegrees = resolved.startDirectionDegrees ?: 0.0,
            launchAngleDegrees = resolved.launchAngleDegrees ?: 18.0,
            spinRpm = Club.IRON7.defaultSpinRpm,
            club = Club.IRON7,
        )
        val flight = FlightModel.fly(input)
        assertTrue(flight.carryYards > 80)
        assertTrue(kotlin.math.abs(flight.lateralYards) < 18)
        assertTrue(flight.surface == LandingSurface.FAIRWAY || flight.surface == LandingSurface.GREEN)
        assertTrue(flight.apexYards > 8)
    }

    private fun sideViewSamples(
        startX: Double,
        startY: Double,
        dxPerFrame: Double,
        dyUpPerFrame: Double,
        frames: Int,
        dt: Double,
    ): List<BallSample> = (0 until frames).map { index ->
        BallSample(index * dt, startX + index * dxPerFrame, startY - index * dyUpPerFrame)
    }
}

class ShotSessionTests {
    @Test
    fun startsOnShotOne() {
        val session = ShotSession()
        assertEquals("PLAYER 1 · SHOT 1", session.counterBadge)
        assertEquals("PLACE A BALL DOWN", session.prompt)
    }

    @Test
    fun landingAsksForANewBall() {
        val session = ShotSession()
        session.ballBecameReady()
        session.shotFired()
        session.shotLanded()
        assertEquals(ShotSessionPhase.PLACE_NEW_BALL, session.phase)
        assertEquals("PLACE A NEW BALL DOWN", session.prompt)
        assertEquals(1, session.shotNumber)
    }

    @Test
    fun newBallPlacementAdvancesTheShotAndArmsReady() {
        val session = ShotSession()
        session.ballBecameReady()
        session.shotFired()
        session.shotLanded()
        session.newBallPlaced()
        assertEquals(2, session.shotNumber)
        assertEquals(ShotSessionPhase.READY, session.phase)
        assertEquals("PLAYER 1 · SHOT 2", session.counterBadge)
        assertEquals("SHOT 2 — BALL READY, SWING!", session.prompt)
    }
}

class DemoShotTests {
    @Test
    fun demoDriverBombsDownTheFairway() {
        val flight = FlightModel.fly(DemoShot.input(Club.DRIVER, 0))
        assertTrue(flight.carryYards > 180)
        assertTrue(kotlin.math.abs(flight.lateralYards) < 12)
        assertTrue(flight.apexYards > 10)
        assertEquals("BOMBED IT!", ShotCallout.banner(flight))
    }

    @Test
    fun demoSevenIronProducesAReadableApex() {
        val flight = FlightModel.fly(DemoShot.input(Club.IRON7))
        assertTrue(flight.apexYards > 12)
        assertTrue(flight.totalYards > flight.carryYards)
        assertTrue(flight.surface == LandingSurface.FAIRWAY || flight.surface == LandingSurface.GREEN)
    }
}

class ShotCalloutTests {
    @Test
    fun longDriveIsBombed() {
        val result = FlightResult(255.0, 1.0, LandingSurface.FAIRWAY, 255.0, 1.0)
        assertEquals("BOMBED IT!", ShotCallout.banner(result))
    }

    @Test
    fun closePinBeatsTheSurfaceBanner() {
        val result = FlightResult(148.0, 1.0, LandingSurface.GREEN, 148.0, 1.0)
        assertEquals("PIN SEEKER!", ShotCallout.banner(result, 4.0))
    }
}

class ClosestToPinTests {
    @Test
    fun roundStartsAtOneHundredFiftyYards() {
        val round = ClosestToPinRound()
        assertEquals(150.0, round.currentTargetYards, 0.0)
        assertEquals(10, round.remainingShots)
        assertFalse(round.isComplete)
    }

    @Test
    fun tenShotsCompleteTheRound() {
        val round = ClosestToPinRound()
        repeat(10) { round.record(round.currentTargetYards, 0.0) }
        assertTrue(round.isComplete)
        assertEquals(100, round.totalPoints)
        assertNull(round.record(150.0, 0.0))
    }
}

private fun colorFrame(width: Int, height: Int, fill: ColorPixel): ColorFrame {
    return ColorFrame(width, height, Array(width * height) { fill })
}

private fun paint(frame: ColorFrame, x: Int, y: Int, radius: Int, color: ColorPixel) {
    for (py in (y - radius)..(y + radius)) {
        for (px in (x - radius)..(x + radius)) {
            if (px < 0 || py < 0 || px >= frame.width || py >= frame.height) continue
            if (hypot((px - x).toDouble(), (py - y).toDouble()) <= radius) {
                frame.pixels[py * frame.width + px] = color
            }
        }
    }
}
