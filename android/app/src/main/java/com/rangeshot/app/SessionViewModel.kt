package com.rangeshot.app

import android.app.Application
import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import com.rangeshot.golfcore.BallColorMode
import com.rangeshot.golfcore.BallLockStatus
import com.rangeshot.golfcore.ClosestToPinRound
import com.rangeshot.golfcore.Club
import com.rangeshot.golfcore.DemoShot
import com.rangeshot.golfcore.FlightModel
import com.rangeshot.golfcore.FlightResult
import com.rangeshot.golfcore.HitterDirection
import com.rangeshot.golfcore.LiveShotCapture
import com.rangeshot.golfcore.ShotCallout
import com.rangeshot.golfcore.ShotInput
import com.rangeshot.golfcore.ShotReader
import com.rangeshot.golfcore.ShotRecord
import com.rangeshot.golfcore.ShotSession
import com.rangeshot.golfcore.ShotSessionPhase
import java.util.UUID

enum class AppScreen { READY, READING, RESULT, LOG, CLOSEST, STATS }

enum class PlayMode { RANGE, CLOSEST }

class SessionViewModel(application: Application) : AndroidViewModel(application) {
    val camera = CameraController(application)
    private val store = ShotStore(application)
    private val feedback = Feedback(application)
    private val main = Handler(Looper.getMainLooper())

    var screen by mutableStateOf(AppScreen.READY)
        private set
    var playMode by mutableStateOf(PlayMode.RANGE)
        private set
    var cameraDistanceFeet by mutableFloatStateOf(7f)
    var hitterDirection by mutableStateOf(HitterDirection.LEFT_TO_RIGHT)
        private set
    var selectedClub by mutableStateOf(Club.DRIVER)
    var ballColorMode by mutableStateOf(BallColorMode.YELLOW)
        private set
    var calibrationMessage by mutableStateOf("")
        private set
    var reticleX by mutableFloatStateOf(0.50f)
    var reticleY by mutableFloatStateOf(0.62f)
    var cameraState by mutableStateOf(CameraUiState())
        private set
    var shotSession by mutableStateOf(ShotSession())
        private set
    var result by mutableStateOf<FlightResult?>(null)
        private set
    var confirmedInput by mutableStateOf<ShotInput?>(null)
        private set
    var lastCallout by mutableStateOf("")
        private set
    var usedEstimate by mutableStateOf(false)
        private set
    var shots by mutableStateOf<List<ShotRecord>>(emptyList())
        private set
    var closestRound by mutableStateOf(ClosestToPinRound())
        private set
    var flightNonce by mutableIntStateOf(0)
        private set
    var demoShotIndex by mutableIntStateOf(0)
        private set
    var personalBestCarry by mutableStateOf(0.0)
        private set
    var autoReadyEnabled by mutableStateOf(true)
    var holdResult by mutableStateOf(false)
        private set
    var autoReadyProgress by mutableFloatStateOf(0f)
        private set
    var analysisMessage by mutableStateOf("")
        private set

    val autoReadySeconds = 5f
    private var autoReadyPosted: Runnable? = null

    init {
        camera.onState = { next -> main.post { cameraState = next } }
        camera.onShot = { capture -> main.post { ingestLiveShot(capture) } }
        camera.onNewBallReady = { main.post { handleNewBallReady() } }
        refreshLog()
    }

    fun onPermission(granted: Boolean) {
        if (granted) {
            camera.start()
            camera.armHandsFree()
        } else {
            camera.setPermissionDenied()
        }
    }

    fun stopCamera() {
        cancelAutoReady()
        camera.stop()
    }

    fun setReticle(x: Float, y: Float) {
        reticleX = x.coerceIn(0.10f, 0.90f)
        reticleY = y.coerceIn(0.18f, 0.86f)
        camera.updateReticle(reticleX, reticleY)
    }

    fun toggleDirection() {
        hitterDirection = if (hitterDirection == HitterDirection.LEFT_TO_RIGHT) {
            HitterDirection.RIGHT_TO_LEFT
        } else {
            HitterDirection.LEFT_TO_RIGHT
        }
        camera.updateDirection(hitterDirection)
    }

    fun setColorMode(mode: BallColorMode) {
        ballColorMode = mode
        camera.updateColorMode(mode)
        if (mode == BallColorMode.CALIBRATE) calibrateBall()
    }

    fun calibrateBall() {
        val sampled = camera.calibrateBall()
        if (sampled != null) {
            ballColorMode = BallColorMode.CALIBRATE
            calibrationMessage = "Ball calibrated."
        } else {
            calibrationMessage = "Place the ball in the ring, then tap Calibrate."
        }
    }

    fun playDemoShot() {
        usedEstimate = false
        val input = DemoShot.input(selectedClub, demoShotIndex)
        demoShotIndex += 1
        shotSession = shotSession.copy().also { it.shotFired() }
        fly(input, estimated = false)
    }

    fun tapToHit() {
        if (!cameraState.available) {
            playDemoShot()
            return
        }
        camera.forceCapture()
    }

    fun ingestLiveShot(capture: LiveShotCapture) {
        screen = AppScreen.READING
        analysisMessage = "Reading ball speed and launch."
        feedback.capture()
        val estimate = ShotReader.estimateSideView(
            samples = capture.samples,
            cameraDistanceFeet = cameraDistanceFeet.toDouble(),
            frameWidthPixels = capture.frameWidth,
            frameHeightPixels = capture.frameHeight,
            hitterDirection = hitterDirection,
            isPortrait = capture.isPortrait,
        )
        val resolved = ShotReader.resolve(estimate, selectedClub, capture.samples)
        usedEstimate = resolved.isEstimated
        val input = ShotInput(
            ballSpeedMph = resolved.ballSpeedMph ?: selectedClub.typicalBallSpeedMph,
            startDirectionDegrees = resolved.startDirectionDegrees ?: 0.0,
            launchAngleDegrees = resolved.launchAngleDegrees ?: selectedClub.defaultLaunchAngleDegrees,
            spinRpm = selectedClub.defaultSpinRpm,
            club = selectedClub,
        )
        analysisMessage = ""
        shotSession = shotSession.copy().also { it.shotFired() }
        fly(input, estimated = usedEstimate)
    }

    fun fly(input: ShotInput, estimated: Boolean) {
        cancelAutoReady()
        holdResult = false
        autoReadyProgress = 0f
        val flight = FlightModel.fly(input)
        val record = ShotRecord(
            id = UUID.randomUUID().toString(),
            createdAtMillis = System.currentTimeMillis(),
            cameraDistanceFeet = cameraDistanceFeet.toDouble(),
            ballSpeedMph = input.ballSpeedMph,
            startDirectionDegrees = input.startDirectionDegrees,
            launchAngleDegrees = input.launchAngleDegrees,
            carryYards = flight.carryYards,
            lateralYards = flight.lateralYards,
            surface = flight.surface,
            clipFileName = "",
            club = input.club,
            spinRpm = input.spinRpm,
            apexYards = flight.apexYards,
            totalYards = flight.totalYards,
            rollYards = flight.rollYards,
        )
        store.save(record)
        confirmedInput = input
        result = flight
        usedEstimate = estimated
        flightNonce += 1
        val pinDistance = if (playMode == PlayMode.CLOSEST) {
            val round = closestRound
            val shot = round.record(flight.carryYards, flight.lateralYards)
            closestRound = round
            shot?.distanceToPinYards
        } else {
            ClosestToPinRound.distanceToPin(flight.carryYards, flight.lateralYards, 152.0)
        }
        lastCallout = ShotCallout.banner(flight, pinDistance)
        if (flight.carryYards > personalBestCarry) {
            personalBestCarry = flight.carryYards
            feedback.personalBest()
        } else {
            feedback.landing(flight.surface.name == "GREEN")
        }
        screen = AppScreen.RESULT
        refreshLog()
    }

    fun flightLanded() {
        shotSession = shotSession.copy().also { it.shotLanded() }
        camera.watchForNewBall()
        if (screen == AppScreen.RESULT && autoReadyEnabled && !holdResult) {
            startAutoReadyCountdown()
        }
    }

    fun markBallReady() {
        if (shotSession.phase == ShotSessionPhase.READY) return
        shotSession = shotSession.copy().also { it.ballBecameReady() }
        feedback.ballReady()
    }

    fun handleNewBallReady() {
        cancelAutoReady()
        holdResult = false
        shotSession = shotSession.copy().also { it.newBallPlaced() }
        feedback.ballReady()
        result = null
        usedEstimate = false
        if (playMode == PlayMode.CLOSEST && closestRound.isComplete) {
            screen = AppScreen.CLOSEST
            return
        }
        screen = AppScreen.READY
        camera.resumeArmedAfterNewBall()
    }

    fun holdOnResult() {
        holdResult = true
        cancelAutoReady()
    }

    fun replayFlight() {
        holdOnResult()
        flightNonce += 1
    }

    fun nextShot() {
        cancelAutoReady()
        holdResult = false
        result = null
        usedEstimate = false
        if (playMode == PlayMode.CLOSEST && closestRound.isComplete) {
            screen = AppScreen.CLOSEST
            return
        }
        if (shotSession.phase == ShotSessionPhase.PLACE_NEW_BALL || shotSession.phase == ShotSessionPhase.IN_FLIGHT) {
            shotSession = shotSession.copy().also { it.prepareNextShotSlot() }
        }
        screen = AppScreen.READY
        camera.updateReticle(reticleX, reticleY)
        camera.updateDirection(hitterDirection)
        camera.updateColorMode(ballColorMode)
        camera.armHandsFree()
    }

    fun openLog() {
        refreshLog()
        screen = AppScreen.LOG
    }

    fun openStats() {
        refreshLog()
        screen = AppScreen.STATS
    }

    fun openShot(record: ShotRecord) {
        holdOnResult()
        confirmedInput = ShotInput(
            ballSpeedMph = record.ballSpeedMph,
            startDirectionDegrees = record.startDirectionDegrees,
            launchAngleDegrees = record.launchAngleDegrees,
            spinRpm = record.spinRpm,
            club = record.club,
        )
        result = FlightModel.fly(confirmedInput!!)
        lastCallout = ShotCallout.banner(result!!)
        playMode = PlayMode.RANGE
        flightNonce += 1
        screen = AppScreen.RESULT
    }

    fun startClosestToPin() {
        playMode = PlayMode.CLOSEST
        closestRound = ClosestToPinRound()
        selectedClub = Club.IRON7
        screen = AppScreen.READY
        camera.armHandsFree()
    }

    fun startRange() {
        playMode = PlayMode.RANGE
        screen = AppScreen.READY
        camera.armHandsFree()
    }

    fun goReady() {
        screen = AppScreen.READY
        camera.armHandsFree()
    }

    fun refreshLog() {
        shots = store.load()
        personalBestCarry = shots.maxOfOrNull { it.carryYards } ?: personalBestCarry
    }

    fun onLockReady() {
        if (cameraState.lockStatus == BallLockStatus.READY) {
            markBallReady()
        }
    }

    private fun startAutoReadyCountdown() {
        cancelAutoReady()
        autoReadyProgress = 0f
        val steps = 50
        var step = 0
        val tick = object : Runnable {
            override fun run() {
                if (holdResult) return
                step += 1
                autoReadyProgress = step / steps.toFloat()
                if (step >= steps) {
                    nextShot()
                } else {
                    main.postDelayed(this, (autoReadySeconds / steps * 1000).toLong())
                }
            }
        }
        autoReadyPosted = tick
        main.postDelayed(tick, (autoReadySeconds / steps * 1000).toLong())
    }

    private fun cancelAutoReady() {
        autoReadyPosted?.let { main.removeCallbacks(it) }
        autoReadyPosted = null
        autoReadyProgress = 0f
    }
}
