package com.rangeshot.golfcore

object BallAppearance {
    const val CALIBRATED_MATCH_DISTANCE = 58.0

    fun hsv(r: Int, g: Int, b: Int): Triple<Double, Double, Double> {
        val rf = r / 255.0
        val gf = g / 255.0
        val bf = b / 255.0
        val maxV = maxOf(rf, gf, bf)
        val minV = minOf(rf, gf, bf)
        val delta = maxV - minV
        val value = maxV
        val saturation = if (maxV == 0.0) 0.0 else delta / maxV
        var hue = 0.0
        if (delta > 0.0001) {
            hue = when (maxV) {
                rf -> 60.0 * (((gf - bf) / delta) % 6.0)
                gf -> 60.0 * (((bf - rf) / delta) + 2.0)
                else -> 60.0 * (((rf - gf) / delta) + 4.0)
            }
        }
        if (hue < 0) hue += 360.0
        return Triple(hue, saturation, value)
    }

    fun matches(pixel: ColorPixel, mode: BallColorMode, signature: BallSignature?): Boolean {
        return when (mode) {
            BallColorMode.WHITE -> {
                val brightest = maxOf(pixel.r, pixel.g, pixel.b)
                val darkest = minOf(pixel.r, pixel.g, pixel.b)
                darkest >= 175 && brightest - darkest <= 48
            }
            BallColorMode.YELLOW -> {
                val (h, s, v) = hsv(pixel.r, pixel.g, pixel.b)
                val yellowHue = h in 38.0..78.0
                val strongYellow = pixel.r >= 150 && pixel.g >= 140 &&
                    pixel.b <= minOf(pixel.r, pixel.g) * 3 / 4
                (yellowHue && s >= 0.32 && v >= 0.45) || strongYellow
            }
            BallColorMode.CALIBRATE -> {
                if (signature == null) matches(pixel, BallColorMode.YELLOW, null)
                else signature.distance(pixel) <= CALIBRATED_MATCH_DISTANCE
            }
        }
    }
}
