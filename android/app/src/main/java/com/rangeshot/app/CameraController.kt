package com.rangeshot.app

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.ImageFormat
import android.graphics.SurfaceTexture
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraConstrainedHighSpeedCaptureSession
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.params.StreamConfigurationMap
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.util.Range
import android.util.Size
import android.view.Surface
import com.rangeshot.golfcore.BallColorMode
import com.rangeshot.golfcore.BallLockSnapshot
import com.rangeshot.golfcore.BallLockStatus
import com.rangeshot.golfcore.BallSignature
import com.rangeshot.golfcore.HitterDirection
import com.rangeshot.golfcore.LiveBallTracker
import com.rangeshot.golfcore.LiveShotCapture
import com.rangeshot.golfcore.ColorFrame
import com.rangeshot.golfcore.ColorPixel

data class CameraUiState(
    val available: Boolean = false,
    val permissionDenied: Boolean = false,
    val frameRate: Int = 0,
    val highSpeed: Boolean = false,
    val statusMessage: String = "Camera is starting.",
    val lockStatus: BallLockStatus = BallLockStatus.SEARCHING,
    val lockSnapshot: BallLockSnapshot = BallLockSnapshot(BallLockStatus.SEARCHING),
)

class CameraController(private val context: Context) {
    val tracker = LiveBallTracker()
    private val sampler = YuvSampler()

    var onState: ((CameraUiState) -> Unit)? = null
    var onShot: ((LiveShotCapture) -> Unit)? = null
    var onNewBallReady: (() -> Unit)? = null

    private var state = CameraUiState()
    private var cameraDevice: CameraDevice? = null
    private var captureSession: CameraCaptureSession? = null
    private var imageReader: ImageReader? = null
    private var previewSurface: Surface? = null
    private var thread: HandlerThread? = null
    private var handler: Handler? = null
    private var handsFreeArmed = false
    private var watchingForNewBall = false
    private var finishingShot = false
    private var sensorOrientation = 90
    private var startedAtNs = 0L
    private var rotateBuffers = arrayOf(emptyArray<ColorPixel>(), emptyArray())
    private var rotateSlot = 0

    fun attachPreview(texture: SurfaceTexture, viewWidth: Int, viewHeight: Int) {
        texture.setDefaultBufferSize(viewWidth.coerceAtLeast(640), viewHeight.coerceAtLeast(480))
        previewSurface = Surface(texture)
        if (cameraDevice != null) {
            startSession()
        }
    }

    fun setPermissionDenied() {
        publish(state.copy(permissionDenied = true, available = false, statusMessage = "Range Shot needs the camera to see the ball."))
    }

    @SuppressLint("MissingPermission")
    fun start() {
        if (thread == null) {
            thread = HandlerThread("rangeshot-camera").also { it.start() }
            handler = Handler(thread!!.looper)
        }
        val manager = context.getSystemService(CameraManager::class.java)
        val cameraId = manager.cameraIdList.firstOrNull { id ->
            manager.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING) ==
                CameraCharacteristics.LENS_FACING_BACK
        }
        if (cameraId == null) {
            publish(state.copy(available = false, statusMessage = "No rear camera. Demo Shot flies the course."))
            return
        }
        val chars = manager.getCameraCharacteristics(cameraId)
        sensorOrientation = chars.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 90
        try {
            manager.openCamera(cameraId, object : CameraDevice.StateCallback() {
                override fun onOpened(camera: CameraDevice) {
                    cameraDevice = camera
                    publish(state.copy(available = true, permissionDenied = false, statusMessage = "Side camera live."))
                    startSession()
                }

                override fun onDisconnected(camera: CameraDevice) {
                    camera.close()
                    cameraDevice = null
                    publish(state.copy(available = false, statusMessage = "Camera disconnected."))
                }

                override fun onError(camera: CameraDevice, error: Int) {
                    camera.close()
                    cameraDevice = null
                    publish(state.copy(available = false, statusMessage = "Camera error $error. Demo Shot still works."))
                }
            }, handler)
        } catch (error: Exception) {
            publish(state.copy(available = false, statusMessage = "Camera unavailable. Demo Shot flies the course."))
        }
    }

    fun stop() {
        captureSession?.close()
        captureSession = null
        imageReader?.close()
        imageReader = null
        cameraDevice?.close()
        cameraDevice = null
        thread?.quitSafely()
        thread = null
        handler = null
    }

    fun armHandsFree() {
        finishingShot = false
        watchingForNewBall = false
        handsFreeArmed = true
        tracker.reset()
        publish(state.copy(lockStatus = BallLockStatus.SEARCHING, statusMessage = "Watching the hitting zone."))
    }

    fun watchForNewBall() {
        finishingShot = false
        handsFreeArmed = false
        watchingForNewBall = true
        tracker.beginPostShot()
        publish(state.copy(lockStatus = BallLockStatus.SEARCHING, statusMessage = "PLACE A NEW BALL DOWN"))
    }

    fun resumeArmedAfterNewBall() {
        finishingShot = false
        watchingForNewBall = false
        handsFreeArmed = true
        publish(state.copy(lockStatus = BallLockStatus.READY, statusMessage = "Ball Ready — Swing!"))
    }

    fun forceCapture() {
        if (!handsFreeArmed || finishingShot) return
        tracker.forceLaunch()
        handler?.postDelayed({
            if (handsFreeArmed && !finishingShot) {
                finishShot(tracker.currentCapture())
            }
        }, 900)
    }

    fun calibrateBall(): BallSignature? {
        val sampled = tracker.calibrateFromLastFrame() ?: return null
        tracker.signature = sampled
        tracker.colorMode = BallColorMode.CALIBRATE
        return sampled
    }

    fun updateReticle(x: Float, y: Float) {
        tracker.reticleX = x.toDouble()
        tracker.reticleY = y.toDouble()
    }

    fun updateDirection(direction: HitterDirection) {
        tracker.hitterDirection = direction
    }

    fun updateColorMode(mode: BallColorMode) {
        tracker.colorMode = mode
    }

    private fun startSession() {
        val device = cameraDevice ?: return
        val preview = previewSurface ?: return
        val manager = context.getSystemService(CameraManager::class.java)
        val chars = manager.getCameraCharacteristics(device.id)
        val map = chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP) ?: return

        captureSession?.close()
        imageReader?.close()

        val highSpeed = pickHighSpeed(map)
        if (highSpeed != null) {
            startHighSpeed(device, preview, highSpeed.first, highSpeed.second)
        } else {
            startStandard(device, preview, map)
        }
    }

    private fun pickHighSpeed(map: StreamConfigurationMap): Pair<Size, Range<Int>>? {
        val sizes = map.highSpeedVideoSizes ?: return null
        val preferred = sizes.sortedByDescending { it.width * it.height }
            .firstOrNull { it.width <= 1920 && it.height <= 1080 }
            ?: sizes.maxByOrNull { it.width * it.height }
            ?: return null
        val ranges = map.getHighSpeedVideoFpsRangesFor(preferred) ?: return null
        val range = ranges.firstOrNull { it.upper >= 240 } 
            ?: ranges.firstOrNull { it.upper >= 120 }
            ?: ranges.maxByOrNull { it.upper }
            ?: return null
        return preferred to range
    }

    private fun startHighSpeed(device: CameraDevice, preview: Surface, size: Size, fps: Range<Int>) {
        val reader = ImageReader.newInstance(size.width, size.height, ImageFormat.YUV_420_888, 8)
        imageReader = reader
        reader.setOnImageAvailableListener({ source ->
            val image = source.acquireLatestImage() ?: return@setOnImageAvailableListener
            try {
                handleImage(image)
            } finally {
                image.close()
            }
        }, handler)

        try {
            device.createConstrainedHighSpeedCaptureSession(
                listOf(preview, reader.surface),
                object : CameraCaptureSession.StateCallback() {
                    override fun onConfigured(session: CameraCaptureSession) {
                        val high = session as? CameraConstrainedHighSpeedCaptureSession
                        if (high == null) {
                            startStandardFallback()
                            return
                        }
                        captureSession = session
                        val request = device.createCaptureRequest(CameraDevice.TEMPLATE_RECORD).apply {
                            addTarget(preview)
                            addTarget(reader.surface)
                            set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, fps)
                            set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO)
                        }.build()
                        val burst = high.createHighSpeedRequestList(request)
                        high.setRepeatingBurst(burst, null, handler)
                        publish(
                            state.copy(
                                frameRate = fps.upper,
                                highSpeed = true,
                                statusMessage = "Side camera live at ${fps.upper} fps.",
                            ),
                        )
                    }

                    override fun onConfigureFailed(session: CameraCaptureSession) {
                        startStandardFallback()
                    }
                },
                handler,
            )
        } catch (_: Exception) {
            startStandardFallback()
        }
    }

    private fun startStandardFallback() {
        val device = cameraDevice ?: return
        val preview = previewSurface ?: return
        val manager = context.getSystemService(CameraManager::class.java)
        val map = manager.getCameraCharacteristics(device.id)
            .get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP) ?: return
        startStandard(device, preview, map)
    }

    private fun startStandard(device: CameraDevice, preview: Surface, map: StreamConfigurationMap) {
        val sizes = map.getOutputSizes(ImageFormat.YUV_420_888) ?: emptyArray()
        val size = sizes.filter { it.width <= 1920 }.maxByOrNull { it.width * it.height }
            ?: Size(1280, 720)
        val reader = ImageReader.newInstance(size.width, size.height, ImageFormat.YUV_420_888, 4)
        imageReader = reader
        reader.setOnImageAvailableListener({ source ->
            val image = source.acquireLatestImage() ?: return@setOnImageAvailableListener
            try {
                handleImage(image)
            } finally {
                image.close()
            }
        }, handler)

        val fps = pickStandardFps(device)
        device.createCaptureSession(
            listOf(preview, reader.surface),
            object : CameraCaptureSession.StateCallback() {
                override fun onConfigured(session: CameraCaptureSession) {
                    captureSession = session
                    val request = device.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                        addTarget(preview)
                        addTarget(reader.surface)
                        set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, fps)
                        set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO)
                    }.build()
                    session.setRepeatingRequest(request, null, handler)
                    publish(
                        state.copy(
                            frameRate = fps.upper,
                            highSpeed = false,
                            statusMessage = if (fps.upper >= 60) {
                                "High-speed unavailable. Live at ${fps.upper} fps."
                            } else {
                                "Live at ${fps.upper} fps."
                            },
                        ),
                    )
                }

                override fun onConfigureFailed(session: CameraCaptureSession) {
                    publish(state.copy(statusMessage = "Camera session failed. Demo Shot still works."))
                }
            },
            handler,
        )
    }

    private fun pickStandardFps(device: CameraDevice): Range<Int> {
        val manager = context.getSystemService(CameraManager::class.java)
        val ranges = manager.getCameraCharacteristics(device.id)
            .get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES)
            ?: return Range(30, 30)
        return ranges.firstOrNull { it.upper >= 60 && it.lower <= 60 }
            ?: ranges.maxByOrNull { it.upper }
            ?: Range(30, 30)
    }

    private fun handleImage(image: android.media.Image) {
        if (!(handsFreeArmed || watchingForNewBall) || finishingShot) return
        if (startedAtNs == 0L) startedAtNs = image.timestamp
        val time = (image.timestamp - startedAtNs) / 1_000_000_000.0
        val sampled = sampler.sample(image, step = 4)
        val upright = rotateToUpright(sampled)
        val tick = tracker.process(upright, time, isPortrait = upright.height >= upright.width)
        publish(
            state.copy(
                lockStatus = tick.snapshot.status,
                lockSnapshot = tick.snapshot,
            ),
        )
        if (watchingForNewBall && tick.snapshot.newBallReady) {
            watchingForNewBall = false
            handsFreeArmed = true
            onNewBallReady?.invoke()
        }
        val finished = tick.finished
        if (finished != null) {
            finishShot(finished)
        }
    }

    private fun rotateToUpright(frame: ColorFrame): ColorFrame {
        val portraitDisplay = context.resources.configuration.orientation ==
            android.content.res.Configuration.ORIENTATION_PORTRAIT
        if (!portraitDisplay || sensorOrientation == 0) return frame
        val srcW = frame.width
        val srcH = frame.height
        val outW = srcH
        val outH = srcW
        if (rotateBuffers[0].size != outW * outH) {
            rotateBuffers = arrayOf(
                Array(outW * outH) { ColorPixel(0, 0, 0) },
                Array(outW * outH) { ColorPixel(0, 0, 0) },
            )
        }
        rotateSlot = 1 - rotateSlot
        val pixels = rotateBuffers[rotateSlot]
        for (y in 0 until srcH) {
            for (x in 0 until srcW) {
                val dx = srcH - 1 - y
                val dy = x
                pixels[dy * outW + dx] = frame.pixel(x, y)
            }
        }
        return ColorFrame(outW, outH, pixels)
    }

    private fun finishShot(capture: LiveShotCapture) {
        if (!handsFreeArmed || finishingShot) return
        finishingShot = true
        handsFreeArmed = false
        watchingForNewBall = false
        onShot?.invoke(capture)
    }

    private fun publish(next: CameraUiState) {
        state = next
        onState?.invoke(next)
    }
}
