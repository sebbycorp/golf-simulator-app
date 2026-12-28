package com.rangeshot.app

import android.media.Image
import com.rangeshot.golfcore.ColorFrame
import com.rangeshot.golfcore.ColorPixel
import kotlin.math.max

/**
 * Downsamples a YUV_420_888 camera frame into ping-pong ColorFrames.
 * Two buffers keep the previous frame intact for hand-rejection motion checks.
 */
class YuvSampler {
    private var buffers = arrayOf(emptyArray<ColorPixel>(), emptyArray())
    private var slot = 0
    private var width = 0
    private var height = 0

    fun sample(image: Image, step: Int = 4): ColorFrame {
        val srcW = image.width
        val srcH = image.height
        val outW = max(srcW / step, 1)
        val outH = max(srcH / step, 1)
        if (buffers[0].size != outW * outH) {
            buffers = arrayOf(
                Array(outW * outH) { ColorPixel(0, 0, 0) },
                Array(outW * outH) { ColorPixel(0, 0, 0) },
            )
            width = outW
            height = outH
        }
        slot = 1 - slot
        val pixels = buffers[slot]

        val yPlane = image.planes[0]
        val uPlane = image.planes[1]
        val vPlane = image.planes[2]
        val yBuf = yPlane.buffer
        val uBuf = uPlane.buffer
        val vBuf = vPlane.buffer
        val yRow = yPlane.rowStride
        val yPix = yPlane.pixelStride
        val uRow = uPlane.rowStride
        val uPix = uPlane.pixelStride
        val vRow = vPlane.rowStride
        val vPix = vPlane.pixelStride

        var out = 0
        var gy = 0
        while (gy < outH) {
            val sy = (gy * step).coerceAtMost(srcH - 1)
            var gx = 0
            while (gx < outW) {
                val sx = (gx * step).coerceAtMost(srcW - 1)
                val y = yBuf.get(sy * yRow + sx * yPix).toInt() and 0xFF
                val uvX = sx / 2
                val uvY = sy / 2
                val u = (uBuf.get(uvY * uRow + uvX * uPix).toInt() and 0xFF) - 128
                val v = (vBuf.get(uvY * vRow + uvX * vPix).toInt() and 0xFF) - 128
                val r = (y + 1.402 * v).toInt().coerceIn(0, 255)
                val g = (y - 0.344136 * u - 0.714136 * v).toInt().coerceIn(0, 255)
                val b = (y + 1.772 * u).toInt().coerceIn(0, 255)
                pixels[out] = ColorPixel(r, g, b)
                out += 1
                gx += 1
            }
            gy += 1
        }
        return ColorFrame(width, height, pixels)
    }
}
