package com.rangeshot.golfcore

import kotlin.math.max
import kotlin.math.min

data class LiveShotCapture(
    val samples: List<BallSample>,
    val frameWidth: Double,
    val frameHeight: Double,
    val isPortrait: Boolean,
)

data class TrackerTick(
    val snapshot: BallLockSnapshot,
    val finished: LiveShotCapture? = null,
)

/**
 * Hands-free side-view tracker. Frames are already mapped into the upright preview.
 */
class LiveBallTracker {
    var reticleX: Double = 0.50
    var reticleY: Double = 0.62
    var hitterDirection: HitterDirection = HitterDirection.LEFT_TO_RIGHT
    var colorMode: BallColorMode = BallColorMode.YELLOW
    var signature: BallSignature? = null

    private var previousColor: ColorFrame? = null
    private var lastColor: ColorFrame? = null
    private var lastBlob: DetectedBlob? = null
    private var engine = BallLockEngine(540.0, 1190.0, 90.0, HitterDirection.LEFT_TO_RIGHT)
    private var collecting = false
    private val samples = mutableListOf<BallSample>()
    private var lostFrames = 0
    private var visualSeedX = 0.0
    private var visualSeedY = 0.0
    private var searchRadius = 80.0
    private var lastWidth = 1080.0
    private var lastHeight = 1920.0
    private var lastPortrait = true

    @Synchronized
    fun reset() {
        previousColor = null
        lastColor = null
        lastBlob = null
        engine = BallLockEngine(
            ringX = reticleX * lastWidth,
            ringY = reticleY * lastHeight,
            ringRadius = min(lastWidth, lastHeight) * 0.11,
            hitterDirection = hitterDirection,
        )
        collecting = false
        samples.clear()
        lostFrames = 0
        visualSeedX = 0.0
        visualSeedY = 0.0
    }

    @Synchronized
    fun beginPostShot() {
        collecting = false
        samples.clear()
        engine.beginPostShot(engine.settledCentroidX, engine.settledCentroidY)
    }

    @Synchronized
    fun forceLaunch() {
        collecting = true
        engine.status = BallLockStatus.LAUNCHED
        samples.clear()
        lostFrames = 0
    }

    @Synchronized
    fun currentCapture(): LiveShotCapture {
        return LiveShotCapture(samples.toList(), lastWidth, lastHeight, lastPortrait)
    }

    @Synchronized
    fun calibrateFromLastFrame(): BallSignature? {
        val frame = lastColor ?: return null
        val blob = lastBlob ?: return null
        return BallSignature.sample(frame, blob.x, blob.y, max(blob.radius, 2.0))
    }

    @Synchronized
    fun process(frame: ColorFrame, timeSeconds: Double, isPortrait: Boolean): TrackerTick {
        lastWidth = frame.width.toDouble()
        lastHeight = frame.height.toDouble()
        lastPortrait = isPortrait || frame.height >= frame.width

        engine.hitterDirection = hitterDirection
        val ringX = reticleX * lastWidth
        val ringY = reticleY * lastHeight
        val ringRadius = min(lastWidth, lastHeight) * 0.11
        engine.ringX = ringX
        engine.ringY = ringY
        engine.ringRadius = ringRadius

        if (visualSeedX == 0.0 && visualSeedY == 0.0) {
            visualSeedX = ringX
            visualSeedY = ringY
            searchRadius = ringRadius * 1.15
        }

        val originX = if (collecting) visualSeedX else (engine.settledCentroidX ?: ringX)
        val originY = if (collecting) visualSeedY else (engine.settledCentroidY ?: ringY)

        val detected = if (collecting) {
            BallDetector.detect(
                current = frame.grayFrame(),
                previous = previousColor?.grayFrame(),
                seedX = originX,
                seedY = originY,
                searchRadius = searchRadius,
            ) ?: BallDetector.lock(
                current = frame,
                seedX = originX,
                seedY = originY,
                searchRadius = searchRadius,
                mode = colorMode,
                signature = signature,
            )
        } else {
            BallDetector.lock(
                current = frame,
                seedX = originX,
                seedY = originY,
                searchRadius = max(searchRadius, ringRadius),
                mode = colorMode,
                signature = signature,
            )
        }

        val hand = BallDetector.handInZone(
            current = frame,
            previous = previousColor,
            seedX = originX,
            seedY = originY,
            searchRadius = ringRadius,
        )
        previousColor = frame
        lastColor = frame

        var visualBlob: DetectedBlob? = null
        if (detected != null) {
            visualBlob = detected
            lastBlob = detected
            visualSeedX = detected.x
            visualSeedY = detected.y
            searchRadius = if (collecting) max(48.0, detected.radius * 8.0) else ringRadius * 1.15
            lostFrames = 0
        } else {
            lostFrames += 1
        }

        if (collecting) {
            if (visualBlob != null) {
                samples += BallSample(timeSeconds, visualBlob.x, visualBlob.y)
            }
            val finished = samples.size >= 10 || (samples.size >= 4 && lostFrames >= 3) || samples.size >= 22
            if (finished) {
                val capture = LiveShotCapture(samples.toList(), lastWidth, lastHeight, lastPortrait)
                collecting = false
                samples.clear()
                engine.beginPostShot(engine.settledCentroidX, engine.settledCentroidY)
                return TrackerTick(BallLockSnapshot(BallLockStatus.LAUNCHED, visualBlob), capture)
            }
            return TrackerTick(
                BallLockSnapshot(BallLockStatus.LAUNCHED, visualBlob, steadyFrames = samples.size),
            )
        }

        val snapshot = engine.ingest(
            BallObservation(
                timeSeconds = timeSeconds,
                blob = visualBlob,
                handInZone = hand && engine.status != BallLockStatus.READY,
            ),
        )
        if (snapshot.status == BallLockStatus.LAUNCHED) {
            collecting = true
            samples.clear()
            val launchX = snapshot.launchOriginX
            val launchY = snapshot.launchOriginY
            if (launchX != null && launchY != null) {
                samples += BallSample(timeSeconds, launchX, launchY)
            }
            if (visualBlob != null) {
                samples += BallSample(timeSeconds, visualBlob.x, visualBlob.y)
            }
        }
        return TrackerTick(snapshot)
    }
}
