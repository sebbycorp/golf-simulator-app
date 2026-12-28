package com.rangeshot.golfcore

import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max

object BallDetector {
    const val BRIGHTNESS_FLOOR = 198
    const val MOTION_FLOOR = 18
    const val MAX_BLOB_RADIUS = 28.0
    const val MIN_BLOB_PIXELS = 3

    fun detect(
        current: GrayFrame,
        previous: GrayFrame?,
        seedX: Double?,
        seedY: Double?,
        searchRadius: Double,
    ): DetectedBlob? {
        if (current.width <= 0 || current.height <= 0 || current.pixels.size != current.width * current.height) {
            return null
        }

        val minX: Int
        val maxX: Int
        val minY: Int
        val maxY: Int
        if (seedX != null && seedY != null) {
            minX = maxOf((seedX - searchRadius).toInt(), 0)
            maxX = minOf((seedX + searchRadius).toInt(), current.width - 1)
            minY = maxOf((seedY - searchRadius).toInt(), 0)
            maxY = minOf((seedY + searchRadius).toInt(), current.height - 1)
        } else {
            minX = 0
            maxX = current.width - 1
            minY = 0
            maxY = current.height - 1
        }

        var bestScore = 0.0
        var bestX = 0
        var bestY = 0
        var found = false
        val step = 2
        var y = minY
        while (y <= maxY) {
            var x = minX
            while (x <= maxX) {
                val luma = current.luminance(x, y)
                if (luma >= BRIGHTNESS_FLOOR) {
                    var motion = 0
                    if (previous != null && previous.width == current.width && previous.height == current.height) {
                        motion = abs(luma - previous.luminance(x, y))
                    }
                    val nearSeed = if (seedX != null && seedY != null) {
                        hypot(x - seedX, y - seedY) <= searchRadius
                    } else {
                        true
                    }
                    val moving = previous == null || motion >= MOTION_FLOOR
                    if (nearSeed && (moving || previous == null)) {
                        val score = luma + motion * 1.4
                        if (score > bestScore) {
                            bestScore = score
                            bestX = x
                            bestY = y
                            found = true
                        }
                    }
                }
                x += step
            }
            y += step
        }

        if (!found) return null
        return growBlob(bestX, bestY, current)
    }

    fun lock(current: GrayFrame, seedX: Double, seedY: Double, searchRadius: Double): DetectedBlob? {
        return detect(current, previous = null, seedX = seedX, seedY = seedY, searchRadius = searchRadius)
    }

    fun lock(
        current: ColorFrame,
        seedX: Double,
        seedY: Double,
        searchRadius: Double,
        mode: BallColorMode,
        signature: BallSignature?,
    ): DetectedBlob? {
        if (current.width <= 0 || current.height <= 0 || current.pixels.size != current.width * current.height) {
            return null
        }

        val minX = maxOf((seedX - searchRadius).toInt(), 0)
        val maxX = minOf((seedX + searchRadius).toInt(), current.width - 1)
        val minY = maxOf((seedY - searchRadius).toInt(), 0)
        val maxY = minOf((seedY + searchRadius).toInt(), current.height - 1)

        var bestScore = 0.0
        var bestX = 0
        var bestY = 0
        var found = false
        var matchCount = 0

        var y = minY
        while (y <= maxY) {
            var x = minX
            while (x <= maxX) {
                val pixel = current.pixel(x, y)
                if (BallAppearance.matches(pixel, mode, signature)) {
                    matchCount += 1
                    if (hypot(x - seedX, y - seedY) <= searchRadius) {
                        val score = pixel.luminance + 40.0
                        if (score > bestScore) {
                            bestScore = score
                            bestX = x
                            bestY = y
                            found = true
                        }
                    }
                }
                x += 1
            }
            y += 1
        }

        if (matchCount > 520) return null
        if (!found) return null
        return growColorBlob(bestX, bestY, current, mode, signature)
    }

    fun handInZone(
        current: ColorFrame,
        previous: ColorFrame?,
        seedX: Double,
        seedY: Double,
        searchRadius: Double,
    ): Boolean {
        if (previous == null || previous.width != current.width || previous.height != current.height) {
            return false
        }
        val minX = maxOf((seedX - searchRadius).toInt(), 0)
        val maxX = minOf((seedX + searchRadius).toInt(), current.width - 1)
        val minY = maxOf((seedY - searchRadius).toInt(), 0)
        val maxY = minOf((seedY + searchRadius).toInt(), current.height - 1)
        var moving = 0
        var y = minY
        while (y <= maxY) {
            var x = minX
            while (x <= maxX) {
                if (hypot(x - seedX, y - seedY) <= searchRadius) {
                    val now = current.pixel(x, y)
                    val before = previous.pixel(x, y)
                    val delta = abs(now.r - before.r) + abs(now.g - before.g) + abs(now.b - before.b)
                    if (delta >= 48) moving += 1
                }
                x += 2
            }
            y += 2
        }
        return moving >= 28
    }

    private fun growColorBlob(
        seedX: Int,
        seedY: Int,
        frame: ColorFrame,
        mode: BallColorMode,
        signature: BallSignature?,
    ): DetectedBlob? {
        var sumX = 0.0
        var sumY = 0.0
        var sumLuma = 0.0
        var count = 0
        var maxRadius = 0.0
        val radiusLimit = MAX_BLOB_RADIUS.toInt()
        val minX = maxOf(seedX - radiusLimit, 0)
        val maxX = minOf(seedX + radiusLimit, frame.width - 1)
        val minY = maxOf(seedY - radiusLimit, 0)
        val maxY = minOf(seedY + radiusLimit, frame.height - 1)

        for (y in minY..maxY) {
            for (x in minX..maxX) {
                val pixel = frame.pixel(x, y)
                if (!BallAppearance.matches(pixel, mode, signature)) continue
                val distance = hypot((x - seedX).toDouble(), (y - seedY).toDouble())
                if (distance > MAX_BLOB_RADIUS) continue
                sumX += x
                sumY += y
                sumLuma += pixel.luminance
                count += 1
                maxRadius = max(maxRadius, distance)
            }
        }

        if (count < MIN_BLOB_PIXELS) return null
        if (count > 420) return null
        return DetectedBlob(sumX / count, sumY / count, max(maxRadius, 1.0), sumLuma / count)
    }

    private fun growBlob(seedX: Int, seedY: Int, frame: GrayFrame): DetectedBlob? {
        var sumX = 0.0
        var sumY = 0.0
        var sumLuma = 0.0
        var count = 0
        var maxRadius = 0.0
        val radiusLimit = MAX_BLOB_RADIUS.toInt()
        val minX = maxOf(seedX - radiusLimit, 0)
        val maxX = minOf(seedX + radiusLimit, frame.width - 1)
        val minY = maxOf(seedY - radiusLimit, 0)
        val maxY = minOf(seedY + radiusLimit, frame.height - 1)

        for (y in minY..maxY) {
            for (x in minX..maxX) {
                val luma = frame.luminance(x, y)
                if (luma < BRIGHTNESS_FLOOR) continue
                val distance = hypot((x - seedX).toDouble(), (y - seedY).toDouble())
                if (distance > MAX_BLOB_RADIUS) continue
                sumX += x
                sumY += y
                sumLuma += luma
                count += 1
                maxRadius = max(maxRadius, distance)
            }
        }

        if (count < MIN_BLOB_PIXELS) return null
        if (count > 420) return null
        return DetectedBlob(sumX / count, sumY / count, max(maxRadius, 1.0), sumLuma / count)
    }
}
