package com.rangeshot.app

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.sp
import com.rangeshot.golfcore.FlightResult
import com.rangeshot.golfcore.LandingSurface
import com.rangeshot.golfcore.TrajectoryPoint
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

@Composable
fun ComicCourseFlight(
    result: FlightResult,
    pinYards: Double,
    flightNonce: Int,
    onLanded: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var elapsed by remember(flightNonce) { mutableFloatStateOf(0f) }
    val flightDuration = max(result.flightTimeSeconds, 0.8).toFloat()
    val playback = flightDuration / 3.2f
    val rollDuration = 0.7f
    val total = flightDuration / playback + rollDuration

    LaunchedEffect(flightNonce) {
        val start = withFrameNanos { it }
        var landed = false
        while (true) {
            val now = withFrameNanos { it }
            elapsed = ((now - start) / 1_000_000_000.0).toFloat()
            if (!landed && elapsed * playback >= flightDuration) {
                landed = true
                onLanded()
            }
            if (elapsed >= total + 0.4f) break
        }
    }

    val measurer = rememberTextMeasurer()
    Canvas(modifier.fillMaxSize()) {
        val t = min(elapsed * playback, flightDuration)
        val point = sample(result.trajectory, t.toDouble())
        val rolling = elapsed * playback >= flightDuration
        val rollU = if (rolling) min((elapsed - flightDuration / playback) / rollDuration, 1f) else 0f
        val bounce = if (rolling) {
            val hops = sin(rollU * Math.PI * 3).toFloat() * (1f - rollU) * 2.4f
            max(hops, 0f)
        } else {
            0f
        }
        val carry = if (rolling) {
            point.carryYards + (result.displayCarryYards - result.carryYards) * rollU
        } else {
            point.carryYards
        }
        val lateral = if (rolling) {
            point.lateralYards + (result.displayLateralYards - result.lateralYards) * rollU
        } else {
            point.lateralYards
        }
        val height = if (rolling) bounce.toDouble() else point.heightYards

        drawSky()
        val camCarry = carry * 0.18
        val camHeight = 4.2 + height * 0.08
        drawCourse(pinYards, camCarry, camHeight, measurer)
        drawTracer(result, t.toDouble(), camCarry, camHeight)
        drawShadow(lateral, carry, camCarry, camHeight)
        drawBall(lateral, height, carry, camCarry, camHeight)
        if (rolling && rollU > 0.85f) {
            drawStarburst(lateral, carry, camCarry, camHeight, result.surface)
        }
    }
}

private fun sample(points: List<TrajectoryPoint>, time: Double): TrajectoryPoint {
    if (points.isEmpty()) return TrajectoryPoint(0.0, 0.0, 0.0, 0.0)
    if (time <= points.first().timeSeconds) return points.first()
    for (i in 1 until points.size) {
        val prev = points[i - 1]
        val next = points[i]
        if (time <= next.timeSeconds) {
            val span = max(next.timeSeconds - prev.timeSeconds, 0.0001)
            val u = (time - prev.timeSeconds) / span
            return TrajectoryPoint(
                time,
                prev.carryYards + (next.carryYards - prev.carryYards) * u,
                prev.heightYards + (next.heightYards - prev.heightYards) * u,
                prev.lateralYards + (next.lateralYards - prev.lateralYards) * u,
            )
        }
    }
    return points.last()
}

private data class Cam(val carry: Double, val height: Double)

private fun DrawScope.project(
    lateral: Double,
    height: Double,
    carry: Double,
    cam: Cam,
): Offset {
    val z = (carry - cam.carry) + 11.0
    val depth = max(z, 1.2)
    val scale = (size.minDimension * 0.92f) / depth.toFloat()
    val x = size.width * 0.50f + (lateral * scale * 0.085).toFloat()
    val horizon = size.height * 0.30f
    val y = horizon + ((cam.height - height) * scale * 0.11).toFloat() + (depth * 0.55).toFloat()
    return Offset(x, y)
}

private fun DrawScope.drawSky() {
    drawRect(Comic.Sky)
    drawCircle(Color.White.copy(alpha = 0.92f), radius = size.minDimension * 0.08f, center = Offset(size.width * 0.18f, size.height * 0.12f))
    drawCircle(Color.White.copy(alpha = 0.88f), radius = size.minDimension * 0.06f, center = Offset(size.width * 0.26f, size.height * 0.13f))
    drawCircle(Color.White.copy(alpha = 0.90f), radius = size.minDimension * 0.07f, center = Offset(size.width * 0.78f, size.height * 0.10f))
}

private fun DrawScope.drawCourse(
    pinYards: Double,
    camCarry: Double,
    camHeight: Double,
    measurer: androidx.compose.ui.text.TextMeasurer,
) {
    val cam = Cam(camCarry, camHeight)
    val far = 300.0
    val near = camCarry - 4
    fun p(lat: Double, h: Double, c: Double) = project(lat, h, c, cam)

    val rough = Path().apply {
        val a = p(-40.0, 0.0, near)
        val b = p(40.0, 0.0, near)
        val c = p(40.0, 0.0, far)
        val d = p(-40.0, 0.0, far)
        moveTo(a.x, a.y); lineTo(b.x, b.y); lineTo(c.x, c.y); lineTo(d.x, d.y); close()
    }
    drawPath(rough, Comic.Rough)
    drawPath(rough, Comic.Ink, style = Stroke(width = 6f))

    val fairway = Path().apply {
        val a = p(-18.0, 0.02, near)
        val b = p(18.0, 0.02, near)
        val c = p(18.0, 0.02, far)
        val d = p(-18.0, 0.02, far)
        moveTo(a.x, a.y); lineTo(b.x, b.y); lineTo(c.x, c.y); lineTo(d.x, d.y); close()
    }
    drawPath(fairway, Comic.Fairway)
    drawPath(fairway, Comic.Ink, style = Stroke(width = 5f))

    for (yards in listOf(100.0, 150.0, 200.0, 250.0)) {
        val left = p(-16.0, 0.04, yards)
        val right = p(16.0, 0.04, yards)
        drawLine(Comic.Gold, left, right, strokeWidth = 5f, cap = StrokeCap.Round)
        val label = measurer.measure(
            yards.toInt().toString(),
            TextStyle(color = Comic.Ink, fontWeight = FontWeight.Black, fontSize = 16.sp),
        )
        val sign = p(-22.0, 1.2, yards)
        drawRoundRect(
            Comic.Paper,
            topLeft = Offset(sign.x - 8f, sign.y - 18f),
            size = Size(label.size.width + 16f, label.size.height + 8f),
        )
        drawText(label, topLeft = Offset(sign.x, sign.y - 14f))
    }

    val greenC = p(0.0, 0.05, pinYards)
    val greenR = 28f * (size.minDimension / 900f).coerceAtLeast(0.7f)
    drawOval(Comic.Green, topLeft = Offset(greenC.x - greenR * 1.6f, greenC.y - greenR * 0.7f), size = Size(greenR * 3.2f, greenR * 1.4f))
    drawOval(Comic.Ink, topLeft = Offset(greenC.x - greenR * 1.6f, greenC.y - greenR * 0.7f), size = Size(greenR * 3.2f, greenR * 1.4f), style = Stroke(4f))

    val bunker = p(17.0, 0.04, 152.0)
    drawOval(Comic.Sand, topLeft = Offset(bunker.x - 22f, bunker.y - 10f), size = Size(44f, 20f))
    drawOval(Comic.Ink, topLeft = Offset(bunker.x - 22f, bunker.y - 10f), size = Size(44f, 20f), style = Stroke(3f))

    val pinBase = p(0.0, 0.0, pinYards)
    val pinTop = p(0.0, 4.2, pinYards)
    drawLine(Comic.Paper, pinBase, pinTop, strokeWidth = 5f)
    drawLine(Comic.Ink, pinBase, pinTop, strokeWidth = 2f)
    val flag = Path().apply {
        moveTo(pinTop.x, pinTop.y)
        lineTo(pinTop.x + 22f, pinTop.y + 8f)
        lineTo(pinTop.x, pinTop.y + 16f)
        close()
    }
    drawPath(flag, Comic.Coral)
    drawPath(flag, Comic.Ink, style = Stroke(3f))

    val trees = listOf(-28.0 to 30.0, 30.0 to 48.0, -32.0 to 90.0, 34.0 to 120.0, -30.0 to 170.0, 31.0 to 200.0, -34.0 to 240.0)
    for ((lat, carry) in trees) {
        drawTree(p(lat, 0.0, carry), p(lat, 4.4, carry))
    }
}

private fun DrawScope.drawTree(base: Offset, top: Offset) {
    drawLine(Color(0xFF73421F), base, Offset(base.x, (base.y + top.y) / 2f), strokeWidth = 8f)
    drawCircle(Color(0xFF29B347), radius = 18f, center = top)
    drawCircle(Comic.Ink, radius = 18f, center = top, style = Stroke(3f))
}

private fun DrawScope.drawTracer(result: FlightResult, time: Double, camCarry: Double, camHeight: Double) {
    val cam = Cam(camCarry, camHeight)
    val visible = result.trajectory.filter { it.timeSeconds <= time }
    if (visible.size < 2) return
    val path = Path()
    visible.forEachIndexed { index, point ->
        val o = project(point.lateralYards, point.heightYards + 0.2, point.carryYards, cam)
        if (index == 0) path.moveTo(o.x, o.y) else path.lineTo(o.x, o.y)
    }
    drawPath(path, Comic.Ink, style = Stroke(width = 10f, cap = StrokeCap.Round))
    drawPath(path, Comic.Gold, style = Stroke(width = 6f, cap = StrokeCap.Round))
}

private fun DrawScope.drawShadow(lateral: Double, carry: Double, camCarry: Double, camHeight: Double) {
    val cam = Cam(camCarry, camHeight)
    val o = project(lateral, 0.02, carry, cam)
    drawOval(Comic.Ink.copy(alpha = 0.28f), topLeft = Offset(o.x - 12f, o.y - 5f), size = Size(24f, 10f))
}

private fun DrawScope.drawBall(lateral: Double, height: Double, carry: Double, camCarry: Double, camHeight: Double) {
    val cam = Cam(camCarry, camHeight)
    val o = project(lateral, height + 0.18, carry, cam)
    drawCircle(Color.White, radius = 11f, center = o)
    drawCircle(Comic.Ink, radius = 11f, center = o, style = Stroke(3.5f))
}

private fun DrawScope.drawStarburst(
    lateral: Double,
    carry: Double,
    camCarry: Double,
    camHeight: Double,
    surface: LandingSurface,
) {
    val cam = Cam(camCarry, camHeight)
    val o = project(lateral, 1.4, carry, cam)
    val fill = when (surface) {
        LandingSurface.BUNKER -> Comic.Sand
        LandingSurface.GREEN -> Comic.Gold
        LandingSurface.ROUGH -> Comic.Fairway
        LandingSurface.FAIRWAY -> Comic.Gold
    }
    rotate(18f, o) {
        val path = Path()
        val spikes = 10
        for (i in 0 until spikes * 2) {
            val angle = Math.PI * i / spikes
            val radius = if (i % 2 == 0) 34f else 16f
            val x = o.x + cos(angle).toFloat() * radius
            val y = o.y + sin(angle).toFloat() * radius
            if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        path.close()
        drawPath(path, fill)
        drawPath(path, Comic.Ink, style = Stroke(4f))
    }
}
