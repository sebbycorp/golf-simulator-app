package com.rangeshot.golfcore

import kotlin.math.hypot
import kotlin.math.max

enum class BallLockStatus(val pillText: String) {
    SEARCHING("Searching for ball"),
    PLACING("Hold still…"),
    READY("Ball Ready — Swing!"),
    LAUNCHED("Tracking the shot"),
}

data class BallLockSnapshot(
    val status: BallLockStatus,
    val blob: DetectedBlob? = null,
    val steadyFrames: Int = 0,
    val newBallReady: Boolean = false,
    val launchOriginX: Double? = null,
    val launchOriginY: Double? = null,
) {
    val pillText: String get() = status.pillText
}

data class BallObservation(
    val timeSeconds: Double,
    val blob: DetectedBlob?,
    val handInZone: Boolean = false,
)

object BallLock {
    const val READY_FRAME_COUNT = 4
    const val SETTLE_SECONDS = 0.40
    const val MAX_STEADY_JITTER_PIXELS = 7.0
    const val EXIT_MARGIN_PIXELS = 10.0
    const val MINIMUM_LAUNCH_PIXELS_PER_SECOND = 220.0
    const val OLD_BALL_RADIUS_PIXELS = 16.0

    fun isInsideRing(x: Double, y: Double, ringX: Double, ringY: Double, ringRadius: Double): Boolean {
        return hypot(x - ringX, y - ringY) <= ringRadius
    }

    fun hasLeftRing(x: Double, y: Double, ringX: Double, ringY: Double, ringRadius: Double): Boolean {
        return hypot(x - ringX, y - ringY) > ringRadius + EXIT_MARGIN_PIXELS
    }

    fun isSteady(points: List<Pair<Double, Double>>, maxJitter: Double = MAX_STEADY_JITTER_PIXELS): Boolean {
        if (points.size < 2) return false
        val origin = points[0]
        return points.all { hypot(it.first - origin.first, it.second - origin.second) <= maxJitter }
    }
}

class BallLockEngine(
    var ringX: Double,
    var ringY: Double,
    var ringRadius: Double,
    var hitterDirection: HitterDirection,
) {
    var status: BallLockStatus = BallLockStatus.SEARCHING
    var settledCentroidX: Double? = null
    var settledCentroidY: Double? = null
    var awaitingNewBall: Boolean = false

    private var settleStartedAt: Double? = null
    private var lastX: Double? = null
    private var lastY: Double? = null
    private var lastTime: Double? = null
    private val recentPoints = mutableListOf<Pair<Double, Double>>()
    private var zoneWentEmpty: Boolean = true
    private var sawPlacementMotion: Boolean = false
    private var previousShotX: Double? = null
    private var previousShotY: Double? = null
    private var newBallArmed: Boolean = false

    fun beginPostShot(previousCentroidX: Double?, previousCentroidY: Double?) {
        awaitingNewBall = true
        status = BallLockStatus.SEARCHING
        settledCentroidX = null
        settledCentroidY = null
        settleStartedAt = null
        recentPoints.clear()
        zoneWentEmpty = false
        sawPlacementMotion = false
        previousShotX = previousCentroidX
        previousShotY = previousCentroidY
        newBallArmed = false
    }

    fun resetForReadySearch() {
        awaitingNewBall = false
        status = BallLockStatus.SEARCHING
        settledCentroidX = null
        settledCentroidY = null
        settleStartedAt = null
        recentPoints.clear()
        zoneWentEmpty = true
        sawPlacementMotion = false
        newBallArmed = false
    }

    fun ingest(observation: BallObservation): BallLockSnapshot {
        if (status == BallLockStatus.LAUNCHED) {
            return snapshot(observation.blob)
        }

        val blob = observation.blob
        if (blob == null || observation.handInZone) {
            if (blob == null) {
                zoneWentEmpty = true
            } else {
                sawPlacementMotion = true
            }
            settleStartedAt = null
            recentPoints.clear()
            if (status != BallLockStatus.READY) {
                status = if (observation.handInZone) BallLockStatus.PLACING else BallLockStatus.SEARCHING
            } else if (observation.handInZone) {
                status = BallLockStatus.PLACING
                settledCentroidX = null
                settledCentroidY = null
            }
            lastTime = observation.timeSeconds
            return snapshot(observation.blob)
        }

        val inside = BallLock.isInsideRing(blob.x, blob.y, ringX, ringY, ringRadius)

        val originX = settledCentroidX
        val originY = settledCentroidY
        if (status == BallLockStatus.READY && originX != null && originY != null) {
            if (isRealLaunch(originX, originY, blob, observation.timeSeconds)) {
                status = BallLockStatus.LAUNCHED
                lastX = blob.x
                lastY = blob.y
                lastTime = observation.timeSeconds
                return snapshot(blob)
            }
            if (hypot(blob.x - originX, blob.y - originY) <= BallLock.MAX_STEADY_JITTER_PIXELS * 1.6) {
                settledCentroidX = originX * 0.7 + blob.x * 0.3
                settledCentroidY = originY * 0.7 + blob.y * 0.3
            }
            lastX = blob.x
            lastY = blob.y
            lastTime = observation.timeSeconds
            return snapshot(blob)
        }

        if (awaitingNewBall && isOldBall(blob) && !zoneWentEmpty && !sawPlacementMotion) {
            status = BallLockStatus.SEARCHING
            lastX = blob.x
            lastY = blob.y
            lastTime = observation.timeSeconds
            return snapshot(blob)
        }

        if (!inside) {
            sawPlacementMotion = true
            settleStartedAt = null
            recentPoints.clear()
            status = BallLockStatus.SEARCHING
            lastX = blob.x
            lastY = blob.y
            lastTime = observation.timeSeconds
            return snapshot(blob)
        }

        val previousX = lastX
        val previousY = lastY
        if (previousX != null && previousY != null) {
            val jump = hypot(blob.x - previousX, blob.y - previousY)
            if (jump > BallLock.MAX_STEADY_JITTER_PIXELS) {
                sawPlacementMotion = true
                settleStartedAt = observation.timeSeconds
                recentPoints.clear()
                recentPoints += blob.x to blob.y
                status = BallLockStatus.PLACING
                lastX = blob.x
                lastY = blob.y
                lastTime = observation.timeSeconds
                return snapshot(blob)
            }
        }

        recentPoints += blob.x to blob.y
        if (recentPoints.size > 12) recentPoints.removeAt(0)
        if (settleStartedAt == null) {
            settleStartedAt = observation.timeSeconds
        }

        val settledLongEnough =
            observation.timeSeconds - (settleStartedAt ?: observation.timeSeconds) >= BallLock.SETTLE_SECONDS
        val steady = BallLock.isSteady(recentPoints) || recentPoints.size == 1
        lastX = blob.x
        lastY = blob.y
        lastTime = observation.timeSeconds

        if (settledLongEnough && steady && recentPoints.size >= 2) {
            val centroid = average(recentPoints)
            settledCentroidX = centroid.first
            settledCentroidY = centroid.second
            val becameNewBall = awaitingNewBall
            status = BallLockStatus.READY
            awaitingNewBall = false
            newBallArmed = becameNewBall
            return snapshot(blob, newBallReady = becameNewBall)
        }

        status = BallLockStatus.PLACING
        return snapshot(blob)
    }

    private fun isOldBall(blob: DetectedBlob): Boolean {
        val px = previousShotX ?: return false
        val py = previousShotY ?: return false
        return hypot(blob.x - px, blob.y - py) <= BallLock.OLD_BALL_RADIUS_PIXELS
    }

    private fun isRealLaunch(fromX: Double, fromY: Double, blob: DetectedBlob, time: Double): Boolean {
        val previousTime = lastTime ?: return false
        val elapsed = max(time - previousTime, 0.0008)
        val dx = blob.x - fromX
        val dy = blob.y - fromY
        val speed = hypot(dx, dy) / elapsed
        if (speed < BallLock.MINIMUM_LAUNCH_PIXELS_PER_SECOND) return false
        val forward = dx * hitterDirection.forwardSign
        if (forward <= 4) return false
        val leftRing = BallLock.hasLeftRing(blob.x, blob.y, ringX, ringY, ringRadius)
        val leftOrigin = hypot(dx, dy) > ringRadius * 0.45
        return leftRing || leftOrigin
    }

    private fun average(points: List<Pair<Double, Double>>): Pair<Double, Double> {
        val count = max(points.size, 1).toDouble()
        val x = points.sumOf { it.first } / count
        val y = points.sumOf { it.second } / count
        return x to y
    }

    private fun snapshot(blob: DetectedBlob?, newBallReady: Boolean = false): BallLockSnapshot {
        return BallLockSnapshot(
            status = status,
            blob = blob,
            steadyFrames = recentPoints.size,
            newBallReady = newBallReady || (newBallArmed && status == BallLockStatus.READY),
            launchOriginX = settledCentroidX,
            launchOriginY = settledCentroidY,
        )
    }
}
