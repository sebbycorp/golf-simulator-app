package com.rangeshot.golfcore

enum class Club(
    val displayName: String,
    val shortName: String,
    val defaultLaunchAngleDegrees: Double,
    val defaultSpinRpm: Double,
    val rollFactor: Double,
    val typicalBallSpeedMph: Double,
) {
    DRIVER("Driver", "Dr", 11.0, 2600.0, 1.00, 150.0),
    WOOD3("3-Wood", "3W", 10.0, 3600.0, 0.78, 135.0),
    IRON5("5-Iron", "5i", 14.0, 5000.0, 0.48, 120.0),
    IRON7("7-Iron", "7i", 18.0, 7000.0, 0.34, 110.0),
    IRON9("9-Iron", "9i", 22.0, 8500.0, 0.22, 100.0),
    PITCHING_WEDGE("PW", "PW", 26.0, 9500.0, 0.14, 90.0),
    SAND_WEDGE("SW", "SW", 30.0, 10500.0, 0.07, 75.0);

    companion object {
        val bayClubs: List<Club> = listOf(DRIVER, WOOD3, IRON5, IRON7, IRON9, PITCHING_WEDGE)
    }
}

enum class HitterDirection(val displayName: String, val shortName: String, val forwardSign: Double) {
    LEFT_TO_RIGHT("Left to Right", "L → R", 1.0),
    RIGHT_TO_LEFT("Right to Left", "R → L", -1.0),
}

enum class LandingSurface { FAIRWAY, ROUGH, BUNKER, GREEN }

enum class BallColorMode(val displayName: String) {
    YELLOW("Yellow"),
    WHITE("White"),
    CALIBRATE("Calibrate"),
}

data class BallSample(
    val timeSeconds: Double,
    val xPixels: Double,
    val yPixels: Double,
)

sealed class ShotEstimate {
    abstract val ballSpeedMph: Double?
    abstract val startDirectionDegrees: Double?
    abstract val launchAngleDegrees: Double?

    data class Measured(
        override val ballSpeedMph: Double,
        override val startDirectionDegrees: Double,
        override val launchAngleDegrees: Double,
    ) : ShotEstimate()

    data class Estimated(
        override val ballSpeedMph: Double,
        override val startDirectionDegrees: Double,
        override val launchAngleDegrees: Double,
    ) : ShotEstimate()

    data object Failed : ShotEstimate() {
        override val ballSpeedMph: Double? = null
        override val startDirectionDegrees: Double? = null
        override val launchAngleDegrees: Double? = null
    }

    val isEstimated: Boolean get() = this is Estimated

    val isUsable: Boolean
        get() = ballSpeedMph != null && startDirectionDegrees != null && launchAngleDegrees != null
}

data class ShotInput(
    val ballSpeedMph: Double,
    val startDirectionDegrees: Double,
    val launchAngleDegrees: Double,
    val spinRpm: Double = FlightModel.BACKSPIN_RPM,
    val club: Club = Club.IRON7,
) {
    companion object {
        fun fromClub(club: Club, ballSpeedMph: Double, startDirectionDegrees: Double) = ShotInput(
            ballSpeedMph = ballSpeedMph,
            startDirectionDegrees = startDirectionDegrees,
            launchAngleDegrees = club.defaultLaunchAngleDegrees,
            spinRpm = club.defaultSpinRpm,
            club = club,
        )
    }
}

data class TrajectoryPoint(
    val timeSeconds: Double,
    val carryYards: Double,
    val heightYards: Double,
    val lateralYards: Double,
)

data class FlightResult(
    val carryYards: Double,
    val lateralYards: Double,
    val surface: LandingSurface,
    val displayCarryYards: Double,
    val displayLateralYards: Double,
    val apexYards: Double = 0.0,
    val rollYards: Double = 0.0,
    val totalYards: Double = carryYards,
    val totalLateralYards: Double = lateralYards,
    val trajectory: List<TrajectoryPoint> = emptyList(),
    val club: Club = Club.IRON7,
) {
    val apexFeet: Double get() = apexYards * 3.0
    val flightTimeSeconds: Double get() = trajectory.lastOrNull()?.timeSeconds ?: 0.0
}

data class ShotRecord(
    val id: String,
    val createdAtMillis: Long,
    val cameraDistanceFeet: Double,
    val ballSpeedMph: Double,
    val startDirectionDegrees: Double,
    val launchAngleDegrees: Double,
    val carryYards: Double,
    val lateralYards: Double,
    val surface: LandingSurface,
    val clipFileName: String,
    val club: Club = Club.IRON7,
    val spinRpm: Double = FlightModel.BACKSPIN_RPM,
    val apexYards: Double = 0.0,
    val totalYards: Double = carryYards,
    val rollYards: Double = 0.0,
    val samples: List<BallSample> = emptyList(),
)

data class ColorPixel(val r: Int, val g: Int, val b: Int) {
    val luminance: Int get() = (r + g + b) / 3
}

class ColorFrame(
    val width: Int,
    val height: Int,
    val pixels: Array<ColorPixel>,
) {
    fun pixel(x: Int, y: Int): ColorPixel = pixels[y * width + x]

    fun grayFrame(): GrayFrame = GrayFrame(width, height, IntArray(pixels.size) { pixels[it].luminance })
}

class GrayFrame(
    val width: Int,
    val height: Int,
    val pixels: IntArray,
) {
    fun luminance(x: Int, y: Int): Int = pixels[y * width + x]
}

data class DetectedBlob(
    val x: Double,
    val y: Double,
    val radius: Double,
    val brightness: Double,
)

data class BallSignature(
    val red: Double,
    val green: Double,
    val blue: Double,
) {
    fun distance(pixel: ColorPixel): Double {
        val dr = red - pixel.r
        val dg = green - pixel.g
        val db = blue - pixel.b
        return kotlin.math.sqrt(dr * dr + dg * dg + db * db)
    }

    companion object {
        fun sample(frame: ColorFrame, x: Double, y: Double, radius: Double): BallSignature? {
            if (frame.width <= 0 || frame.height <= 0 || frame.pixels.size != frame.width * frame.height) {
                return null
            }
            var sumR = 0.0
            var sumG = 0.0
            var sumB = 0.0
            var count = 0
            val minX = maxOf((x - radius).toInt(), 0)
            val maxX = minOf((x + radius).toInt(), frame.width - 1)
            val minY = maxOf((y - radius).toInt(), 0)
            val maxY = minOf((y + radius).toInt(), frame.height - 1)
            for (py in minY..maxY) {
                for (px in minX..maxX) {
                    if (kotlin.math.hypot(px - x, py - y) > radius) continue
                    val pixel = frame.pixel(px, py)
                    sumR += pixel.r
                    sumG += pixel.g
                    sumB += pixel.b
                    count += 1
                }
            }
            if (count < 3) return null
            return BallSignature(sumR / count, sumG / count, sumB / count)
        }
    }
}
