package com.rangeshot.golfcore

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.tan

object ShotReader {
    const val LANDSCAPE_HORIZONTAL_FOV_DEGREES = 70.0
    const val LANDSCAPE_VERTICAL_FOV_DEGREES = 54.0
    const val MINIMUM_BALL_SPEED_MPH = 30.0
    const val MAXIMUM_BALL_SPEED_MPH = 200.0
    const val MINIMUM_LAUNCH_DEGREES = 1.0
    const val MAXIMUM_LAUNCH_DEGREES = 45.0
    const val FAIRWAY_DIRECTION_LIMIT_DEGREES = 1.2

    fun horizontalFovDegrees(isPortrait: Boolean): Double {
        return if (isPortrait) LANDSCAPE_VERTICAL_FOV_DEGREES else LANDSCAPE_HORIZONTAL_FOV_DEGREES
    }

    fun feetPerPixel(cameraDistanceFeet: Double, frameWidthPixels: Double, isPortrait: Boolean): Double? {
        if (cameraDistanceFeet <= 0 || frameWidthPixels <= 0) return null
        val halfFov = (horizontalFovDegrees(isPortrait) / 2.0) * PI / 180.0
        val frameWidthFeet = 2.0 * cameraDistanceFeet * tan(halfFov)
        return frameWidthFeet / frameWidthPixels
    }

    fun estimateSideView(
        samples: List<BallSample>,
        cameraDistanceFeet: Double,
        frameWidthPixels: Double,
        frameHeightPixels: Double,
        hitterDirection: HitterDirection,
        isPortrait: Boolean,
    ): ShotEstimate {
        @Suppress("UNUSED_VARIABLE")
        val unusedHeight = frameHeightPixels
        val scale = feetPerPixel(cameraDistanceFeet, frameWidthPixels, isPortrait)
        if (samples.size < 2 || scale == null) return ShotEstimate.Failed

        val speeds = mutableListOf<Double>()
        val launches = mutableListOf<Double>()
        val sign = hitterDirection.forwardSign

        for (index in 1 until samples.size) {
            val previous = samples[index - 1]
            val current = samples[index]
            val elapsed = current.timeSeconds - previous.timeSeconds
            if (elapsed <= 0.0004 || elapsed >= 0.08) continue

            val dxFeet = (current.xPixels - previous.xPixels) * sign * scale
            val dyFeet = (previous.yPixels - current.yPixels) * scale
            val distanceFeet = hypot(dxFeet, dyFeet)
            if (distanceFeet <= 0.01) continue

            val mph = (distanceFeet / elapsed) * 0.681818
            speeds += mph
            if (dxFeet > 0.008) {
                launches += atan2(dyFeet, dxFeet) * 180.0 / PI
            }
        }

        val speed = median(speeds) ?: return ShotEstimate.Failed
        if (speed <= 0) return ShotEstimate.Failed
        val launch = median(launches) ?: 0.0
        val direction = fairwayDirection(samples)
        return ShotEstimate.Measured(speed, direction, launch)
    }

    fun fairwayDirection(samples: List<BallSample>): Double {
        if (samples.size < 2) return 0.0
        val wobble = samples.mapIndexed { index, sample ->
            sin(sample.xPixels * 0.017 + sample.yPixels * 0.013 + index)
        }.sum()
        val raw = wobble / samples.size
        return raw.coerceIn(-FAIRWAY_DIRECTION_LIMIT_DEGREES, FAIRWAY_DIRECTION_LIMIT_DEGREES)
    }

    fun isNoisy(estimate: ShotEstimate): Boolean {
        val speed = estimate.ballSpeedMph ?: return true
        val launch = estimate.launchAngleDegrees ?: return true
        val direction = estimate.startDirectionDegrees ?: return true
        if (speed < MINIMUM_BALL_SPEED_MPH || speed > MAXIMUM_BALL_SPEED_MPH) return true
        if (launch < MINIMUM_LAUNCH_DEGREES || launch > MAXIMUM_LAUNCH_DEGREES) return true
        if (abs(direction) > 8) return true
        return false
    }

    fun resolve(estimate: ShotEstimate, club: Club, samples: List<BallSample> = emptyList()): ShotEstimate {
        if (estimate is ShotEstimate.Measured && !isNoisy(estimate)) {
            return ShotEstimate.Measured(
                ballSpeedMph = estimate.ballSpeedMph,
                startDirectionDegrees = fairwayDirection(samples),
                launchAngleDegrees = estimate.launchAngleDegrees,
            )
        }

        val speed = estimate.ballSpeedMph
        val launch = estimate.launchAngleDegrees
        if (speed != null && launch != null &&
            speed >= MINIMUM_BALL_SPEED_MPH && speed <= MAXIMUM_BALL_SPEED_MPH
        ) {
            val safeLaunch = if (launch in MINIMUM_LAUNCH_DEGREES..MAXIMUM_LAUNCH_DEGREES) {
                launch
            } else {
                club.defaultLaunchAngleDegrees
            }
            return ShotEstimate.Estimated(
                ballSpeedMph = speed,
                startDirectionDegrees = fairwayDirection(samples),
                launchAngleDegrees = safeLaunch,
            )
        }

        return clubFallback(club, samples)
    }

    fun clubFallback(club: Club, samples: List<BallSample> = emptyList()): ShotEstimate {
        return ShotEstimate.Estimated(
            ballSpeedMph = club.typicalBallSpeedMph,
            startDirectionDegrees = fairwayDirection(samples),
            launchAngleDegrees = club.defaultLaunchAngleDegrees,
        )
    }

    private fun median(values: List<Double>): Double? {
        if (values.isEmpty()) return null
        val sorted = values.sorted()
        val mid = sorted.size / 2
        return if (sorted.size % 2 == 0) {
            (sorted[mid - 1] + sorted[mid]) / 2.0
        } else {
            sorted[mid]
        }
    }
}

object ShotCallout {
    fun banner(result: FlightResult, pinDistanceYards: Double? = null): String {
        if (pinDistanceYards != null && pinDistanceYards <= 8) return "PIN SEEKER!"
        if (result.carryYards >= 240) return "BOMBED IT!"
        return when (result.surface) {
            LandingSurface.GREEN -> "ON THE GREEN!"
            LandingSurface.BUNKER -> "SAND TRAP!"
            LandingSurface.FAIRWAY -> when {
                abs(result.lateralYards) <= 3 && result.carryYards >= 140 -> "PURE!"
                abs(result.lateralYards) <= 8 -> "FAIRWAY STRIPE!"
                else -> "FAIRWAY!"
            }
            LandingSurface.ROUGH -> "IN THE ROUGH!"
        }
    }
}

object DemoShot {
    fun input(club: Club, shotIndex: Int = 0): ShotInput {
        val wobble = ((shotIndex % 5) - 2) * 0.35
        val speedNudge = ((shotIndex % 3) - 1) * 2.0
        return ShotInput(
            ballSpeedMph = demoSpeed(club) + speedNudge,
            startDirectionDegrees = wobble,
            launchAngleDegrees = demoLaunch(club),
            spinRpm = club.defaultSpinRpm,
            club = club,
        )
    }

    fun estimate(club: Club, shotIndex: Int = 0): ShotEstimate {
        val input = input(club, shotIndex)
        return ShotEstimate.Measured(
            ballSpeedMph = input.ballSpeedMph,
            startDirectionDegrees = input.startDirectionDegrees,
            launchAngleDegrees = input.launchAngleDegrees,
        )
    }

    fun demoSpeed(club: Club): Double = when (club) {
        Club.DRIVER -> 168.0
        Club.WOOD3 -> 152.0
        Club.IRON5 -> 136.0
        Club.IRON7 -> 128.0
        Club.IRON9 -> 118.0
        Club.PITCHING_WEDGE -> 104.0
        Club.SAND_WEDGE -> 90.0
    }

    fun demoLaunch(club: Club): Double = when (club) {
        Club.DRIVER -> 13.5
        Club.WOOD3 -> 12.5
        else -> club.defaultLaunchAngleDegrees
    }
}

enum class ShotSessionPhase { WAITING_FOR_BALL, READY, IN_FLIGHT, PLACE_NEW_BALL }

data class ShotSession(
    val playerLabel: String = "Player 1",
    var shotNumber: Int = 1,
    var phase: ShotSessionPhase = ShotSessionPhase.WAITING_FOR_BALL,
) {
    val counterBadge: String get() = "${playerLabel.uppercase()} · SHOT $shotNumber"

    val prompt: String
        get() = when (phase) {
            ShotSessionPhase.WAITING_FOR_BALL ->
                if (shotNumber == 1) "PLACE A BALL DOWN" else "PLACE A NEW BALL DOWN"
            ShotSessionPhase.READY -> "SHOT $shotNumber — BALL READY, SWING!"
            ShotSessionPhase.IN_FLIGHT -> "TRACKING THE SHOT"
            ShotSessionPhase.PLACE_NEW_BALL -> "PLACE A NEW BALL DOWN"
        }

    fun ballBecameReady() {
        phase = ShotSessionPhase.READY
    }

    fun shotFired() {
        phase = ShotSessionPhase.IN_FLIGHT
    }

    fun shotLanded() {
        phase = ShotSessionPhase.PLACE_NEW_BALL
    }

    fun newBallPlaced() {
        if (phase == ShotSessionPhase.PLACE_NEW_BALL) {
            shotNumber += 1
        }
        phase = ShotSessionPhase.READY
    }

    fun prepareNextShotSlot() {
        if (phase == ShotSessionPhase.PLACE_NEW_BALL || phase == ShotSessionPhase.IN_FLIGHT) {
            shotNumber += 1
        }
        phase = ShotSessionPhase.WAITING_FOR_BALL
    }
}

data class ClosestToPinShot(
    val targetYards: Double,
    val carryYards: Double,
    val lateralYards: Double,
    val distanceToPinYards: Double,
    val points: Int,
    val continuedStreak: Boolean,
)

class ClosestToPinRound {
    val shots = mutableListOf<ClosestToPinShot>()
    var streak: Int = 0
        private set
    var bestStreak: Int = 0
        private set

    val shotIndex: Int get() = shots.size
    val isComplete: Boolean get() = shots.size >= SHOT_COUNT
    val currentTargetYards: Double
        get() = TARGETS_YARDS[minOf(shots.size, TARGETS_YARDS.lastIndex)]
    val totalPoints: Int get() = shots.sumOf { it.points }
    val remainingShots: Int get() = maxOf(SHOT_COUNT - shots.size, 0)

    fun record(carryYards: Double, lateralYards: Double): ClosestToPinShot? {
        if (isComplete) return null
        val target = currentTargetYards
        val distance = distanceToPin(carryYards, lateralYards, target)
        val continued = distance <= STREAK_RADIUS_YARDS
        if (continued) {
            streak += 1
            bestStreak = maxOf(bestStreak, streak)
        } else {
            streak = 0
        }
        val shot = ClosestToPinShot(
            targetYards = target,
            carryYards = carryYards,
            lateralYards = lateralYards,
            distanceToPinYards = distance,
            points = points(distance),
            continuedStreak = continued,
        )
        shots += shot
        return shot
    }

    companion object {
        const val SHOT_COUNT = 10
        val TARGETS_YARDS = listOf(150.0, 100.0, 120.0, 80.0, 140.0, 90.0, 160.0, 110.0, 130.0, 150.0)
        const val STREAK_RADIUS_YARDS = 10.0

        fun distanceToPin(carryYards: Double, lateralYards: Double, targetYards: Double): Double {
            return hypot(carryYards - targetYards, lateralYards)
        }

        fun points(distance: Double): Int = when {
            distance <= 3 -> 10
            distance <= 8 -> 7
            distance <= 15 -> 5
            distance <= 25 -> 3
            else -> 1
        }
    }
}

data class DispersionPoint(
    val id: String,
    val carryYards: Double,
    val lateralYards: Double,
    val club: Club,
)

data class ClubStats(
    val club: Club,
    val shotCount: Int,
    val averageCarryYards: Double,
    val averageTotalYards: Double,
    val averageBallSpeedMph: Double,
    val points: List<DispersionPoint>,
)

object Dispersion {
    fun stats(club: Club, shots: List<ShotRecord>): ClubStats {
        val filtered = shots.filter { it.club == club }
        if (filtered.isEmpty()) {
            return ClubStats(club, 0, 0.0, 0.0, 0.0, emptyList())
        }
        val count = filtered.size.toDouble()
        return ClubStats(
            club = club,
            shotCount = filtered.size,
            averageCarryYards = filtered.sumOf { it.carryYards } / count,
            averageTotalYards = filtered.sumOf { it.totalYards } / count,
            averageBallSpeedMph = filtered.sumOf { it.ballSpeedMph } / count,
            points = filtered.map {
                DispersionPoint(it.id, it.carryYards, it.lateralYards, it.club)
            },
        )
    }
}

object ImpactDetector {
    fun rms(samples: FloatArray): Double {
        if (samples.isEmpty()) return 0.0
        var sum = 0.0
        for (sample in samples) sum += sample * sample
        return kotlin.math.sqrt(sum / samples.size)
    }

    fun isImpactSpike(recentRms: List<Double>, newRms: Double): Boolean {
        if (newRms < 0.045) return false
        if (recentRms.isEmpty()) return newRms >= 0.12
        val sorted = recentRms.sorted()
        val median = sorted[sorted.size / 2]
        val previous = recentRms.last()
        val aboveFloor = newRms >= maxOf(0.08, median * 3.6)
        val sharpJump = newRms >= previous * 2.4
        return aboveFloor && sharpJump
    }
}
