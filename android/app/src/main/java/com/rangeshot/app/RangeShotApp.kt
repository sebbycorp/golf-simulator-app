package com.rangeshot.app

import android.graphics.SurfaceTexture
import android.view.TextureView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.rangeshot.golfcore.BallColorMode
import com.rangeshot.golfcore.BallLockStatus
import com.rangeshot.golfcore.Club
import com.rangeshot.golfcore.Dispersion
import com.rangeshot.golfcore.LandingMap
import com.rangeshot.golfcore.ShotSessionPhase
import kotlin.math.roundToInt

@Composable
fun RangeShotApp(session: SessionViewModel) {
    Box(
        Modifier
            .fillMaxSize()
            .background(Comic.Background),
    ) {
        when (session.screen) {
            AppScreen.READY -> ReadyScreen(session)
            AppScreen.READING -> ReadingScreen(session)
            AppScreen.RESULT -> ResultScreen(session)
            AppScreen.LOG -> LogScreen(session)
            AppScreen.CLOSEST -> ClosestScreen(session)
            AppScreen.STATS -> StatsScreen(session)
        }
    }
}

@Composable
private fun ReadyScreen(session: SessionViewModel) {
    LaunchedEffect(session.cameraState.lockStatus) {
        session.onLockReady()
    }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val wide = maxWidth >= 720.dp || (maxWidth > maxHeight && maxWidth >= 600.dp)
        if (wide) {
            Row(Modifier.fillMaxSize()) {
                Box(Modifier.weight(1.25f).fillMaxHeight()) { CameraStage(session) }
                Column(
                    Modifier
                        .widthIn(min = 320.dp, max = 460.dp)
                        .fillMaxHeight()
                        .background(Comic.Background)
                        .verticalScroll(rememberScrollState())
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) { ReadyControls(session, highlightDemo = !session.cameraState.available) }
            }
        } else {
            Column(Modifier.fillMaxSize()) {
                Box(Modifier.weight(1f).fillMaxWidth()) { CameraStage(session) }
                Column(
                    Modifier
                        .fillMaxWidth()
                        .background(Comic.Background)
                        .verticalScroll(rememberScrollState())
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) { ReadyControls(session, highlightDemo = !session.cameraState.available) }
            }
        }
    }
}

@Composable
private fun CameraStage(session: SessionViewModel) {
    Box(Modifier.fillMaxSize().background(Color(0xFF1A3324))) {
        if (session.cameraState.available) {
            AndroidView(
                modifier = Modifier.fillMaxSize(),
                factory = { context ->
                    TextureView(context).apply {
                        surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                            override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) {
                                session.camera.attachPreview(surface, width, height)
                            }
                            override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) = Unit
                            override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean = true
                            override fun onSurfaceTextureUpdated(surface: SurfaceTexture) = Unit
                        }
                    }
                },
            )
        } else {
            SimulatorBay()
        }

        Canvas(
            Modifier
                .fillMaxSize()
                .pointerInput(Unit) {
                    detectTapGestures { offset ->
                        session.setReticle(offset.x / size.width, offset.y / size.height)
                    }
                },
        ) {
            val cx = session.reticleX * size.width
            val cy = session.reticleY * size.height
            val radius = size.minDimension * 0.11f
            val locked = session.cameraState.lockStatus == BallLockStatus.READY
            drawCircle(
                color = if (locked) Comic.Gold else Color.White.copy(alpha = 0.9f),
                radius = radius,
                center = Offset(cx, cy),
                style = Stroke(width = 8f),
            )
            drawCircle(Comic.Ink, radius = radius, center = Offset(cx, cy), style = Stroke(width = 3f))
        }

        Column(Modifier.padding(14.dp)) {
            Text("RANGE SHOT", color = Comic.Gold, fontWeight = FontWeight.Black, fontSize = 28.sp)
            Text(session.shotSession.counterBadge, color = Comic.Paper, fontWeight = FontWeight.Black, fontSize = 18.sp)
            Text(
                "Side camera  ·  ${session.cameraDistanceFeet.roundToInt()} ft  ·  ${session.cameraState.frameRate} fps",
                color = Color.White,
                fontWeight = FontWeight.Bold,
            )
        }

        val prompt = if (session.cameraState.lockStatus == BallLockStatus.READY) {
            session.shotSession.prompt
        } else {
            session.cameraState.lockStatus.pillText
        }
        Text(
            prompt,
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(14.dp)
                .background(if (session.cameraState.lockStatus == BallLockStatus.READY) Comic.Gold else Color.Black.copy(alpha = 0.62f), CircleShape)
                .border(3.dp, Comic.Ink, CircleShape)
                .padding(horizontal = 12.dp, vertical = 8.dp),
            color = if (session.cameraState.lockStatus == BallLockStatus.READY) Comic.Ink else Color.White,
            fontWeight = FontWeight.Black,
        )
    }
}

@Composable
private fun SimulatorBay() {
    Box(
        Modifier
            .fillMaxSize()
            .background(Comic.Sky),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("SIMULATOR BAY", color = Comic.Ink, fontWeight = FontWeight.Black, fontSize = 26.sp)
            Text(
                "No camera here. Demo Shot flies the comic course.",
                color = Comic.Ink,
                fontWeight = FontWeight.Bold,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(24.dp),
            )
        }
    }
}

@Composable
private fun ReadyControls(session: SessionViewModel, highlightDemo: Boolean) {
    if (session.playMode == PlayMode.CLOSEST) {
        ComicBadge("PIN ${session.closestRound.currentTargetYards.roundToInt()} YD")
    }
    ClubRow(session.selectedClub) { session.selectedClub = it }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        BallColorMode.entries.forEach { mode ->
            Chip(
                text = mode.displayName.uppercase(),
                selected = session.ballColorMode == mode,
                onClick = { session.setColorMode(mode) },
            )
        }
    }
    if (session.calibrationMessage.isNotEmpty()) {
        Text(session.calibrationMessage, color = Comic.Gold, fontWeight = FontWeight.Bold)
    }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        Chip(session.hitterDirection.shortName, selected = true, onClick = { session.toggleDirection() })
        Column(
            Modifier
                .weight(1f)
                .background(Comic.Panel, RoundedCornerShape(16.dp))
                .border(2.dp, Comic.Ink, RoundedCornerShape(16.dp))
                .padding(horizontal = 12.dp, vertical = 6.dp),
        ) {
            Text("${session.cameraDistanceFeet.roundToInt()} FT", color = Comic.Gold, fontWeight = FontWeight.Black)
            Slider(
                value = session.cameraDistanceFeet,
                onValueChange = { session.cameraDistanceFeet = it },
                valueRange = 4f..12f,
                steps = 15,
                colors = SliderDefaults.colors(thumbColor = Comic.Gold, activeTrackColor = Comic.Gold),
            )
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        ActionButton(
            text = "DEMO SHOT",
            fill = if (highlightDemo) Comic.Gold else Comic.Panel,
            textColor = if (highlightDemo) Comic.Ink else Comic.Paper,
            modifier = Modifier.weight(1f),
            onClick = { session.playDemoShot() },
        )
        ActionButton(
            text = "TAP TO HIT",
            fill = Comic.Coral,
            textColor = Color.White,
            modifier = Modifier.weight(1f),
            onClick = { session.tapToHit() },
        )
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text("Saved shots", color = Comic.Paper, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { session.openLog() })
        Text("Closest to pin", color = Comic.Paper, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { session.startClosestToPin() })
        Text("Dispersion", color = Comic.Paper, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { session.openStats() })
    }
    if (session.cameraState.permissionDenied) {
        Text("Camera permission is off. Demo Shot still flies the course.", color = Comic.Gold, fontWeight = FontWeight.Bold)
    } else {
        Text(session.cameraState.statusMessage, color = Comic.Muted, fontWeight = FontWeight.Bold, fontSize = 13.sp)
    }
}

@Composable
private fun ResultScreen(session: SessionViewModel) {
    val result = session.result ?: return
    BoxWithConstraints(Modifier.fillMaxSize().background(Comic.Sky)) {
        val wide = maxWidth >= 720.dp || (maxWidth > maxHeight && maxWidth >= 600.dp)
        val pin = if (session.playMode == PlayMode.CLOSEST) {
            session.closestRound.shots.lastOrNull()?.targetYards ?: 152.0
        } else {
            152.0
        }
        if (wide) {
            Row(Modifier.fillMaxSize()) {
                ComicCourseFlight(
                    result = result,
                    pinYards = pin,
                    flightNonce = session.flightNonce,
                    onLanded = { session.flightLanded() },
                    modifier = Modifier.weight(1.4f).fillMaxHeight(),
                )
                Column(
                    Modifier
                        .widthIn(min = 320.dp, max = 440.dp)
                        .fillMaxHeight()
                        .background(Comic.Sky)
                        .verticalScroll(rememberScrollState())
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) { ResultHud(session, result) }
            }
        } else {
            Column(Modifier.fillMaxSize()) {
                ComicCourseFlight(
                    result = result,
                    pinYards = pin,
                    flightNonce = session.flightNonce,
                    onLanded = { session.flightLanded() },
                    modifier = Modifier.weight(1f).fillMaxWidth(),
                )
                Column(
                    Modifier
                        .fillMaxWidth()
                        .background(Comic.Sky)
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) { ResultHud(session, result) }
            }
        }
    }
}

@Composable
private fun ResultHud(session: SessionViewModel, result: com.rangeshot.golfcore.FlightResult) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        ComicBadge(session.shotSession.counterBadge, fill = Comic.Paper)
        if (session.usedEstimate) ComicBadge("ESTIMATED", fill = Comic.Paper)
    }
    ComicBadge(session.lastCallout.ifEmpty { "FAIRWAY!" })
    if (session.shotSession.phase == ShotSessionPhase.PLACE_NEW_BALL) {
        ComicBadge("PLACE A NEW BALL DOWN", fill = Comic.Gold)
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
        HudStat("CARRY", result.carryYards.roundToInt().toString(), "YD", Modifier.weight(1f))
        HudStat("TOTAL", result.totalYards.roundToInt().toString(), "YD", Modifier.weight(1f))
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
        HudStat("BALL SPEED", (session.confirmedInput?.ballSpeedMph ?: 0.0).roundToInt().toString(), "MPH", Modifier.weight(1f))
        HudStat("APEX", result.apexFeet.roundToInt().toString(), "FT", Modifier.weight(1f))
        HudStat("LAUNCH", (session.confirmedInput?.launchAngleDegrees ?: 0.0).roundToInt().toString(), "DEG", Modifier.weight(1f))
    }
    if (session.autoReadyEnabled && !session.holdResult) {
        Text(
            "NEXT BALL IN ${((1f - session.autoReadyProgress) * session.autoReadySeconds).roundToInt().coerceAtLeast(0)}",
            color = Comic.Ink,
            fontWeight = FontWeight.Black,
        )
    }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        ActionButton("NEXT SHOT", Comic.Gold, Comic.Ink, Modifier.weight(1f)) { session.nextShot() }
        ActionButton("REPLAY", Comic.Paper, Comic.Ink, Modifier.weight(0.7f)) { session.replayFlight() }
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(if (session.holdResult) "HOLDING" else "TAP TO HOLD", color = Comic.Ink, fontWeight = FontWeight.Black, modifier = Modifier.clickable { session.holdOnResult() })
        Text("AUTO ${if (session.autoReadyEnabled) "ON" else "OFF"}", color = Comic.Ink, fontWeight = FontWeight.Black, modifier = Modifier.clickable { session.autoReadyEnabled = !session.autoReadyEnabled })
        Text("LOG", color = Comic.Ink, fontWeight = FontWeight.Black, modifier = Modifier.clickable { session.openLog() })
    }
}

@Composable
private fun ReadingScreen(session: SessionViewModel) {
    Column(
        Modifier.fillMaxSize().padding(32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        ComicBadge("READING THE SHOT")
        Spacer(Modifier.height(16.dp))
        Text(
            session.analysisMessage.ifEmpty { "Ball speed and launch coming up." },
            color = Comic.Paper,
            fontWeight = FontWeight.Bold,
            fontSize = 22.sp,
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun LogScreen(session: SessionViewModel) {
    Column(
        Modifier.fillMaxSize().padding(20.dp).verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Saved shots", color = Comic.Paper, fontWeight = FontWeight.Black, fontSize = 32.sp)
        if (session.shots.isEmpty()) {
            Text("Shots stay on this phone. Hit a ball or tap Demo Shot.", color = Comic.Muted)
        } else {
            session.shots.forEach { shot ->
                Column(
                    Modifier
                        .fillMaxWidth()
                        .background(Comic.Panel, RoundedCornerShape(14.dp))
                        .clickable { session.openShot(shot) }
                        .padding(14.dp),
                ) {
                    Text(
                        "${shot.club.displayName} · ${shot.carryYards.roundToInt()} carry · ${shot.totalYards.roundToInt()} total",
                        color = Comic.Paper,
                        fontWeight = FontWeight.Bold,
                    )
                    Text("${shot.ballSpeedMph.roundToInt()} mph · ${shot.surface.name.lowercase()}", color = Comic.Muted)
                }
            }
        }
        ActionButton("DISPERSION", Comic.Gold, Comic.Ink, Modifier.fillMaxWidth()) { session.openStats() }
        ActionButton("BACK", Comic.Paper, Comic.Ink, Modifier.fillMaxWidth()) { session.goReady() }
    }
}

@Composable
private fun ClosestScreen(session: SessionViewModel) {
    Column(
        Modifier.fillMaxSize().padding(20.dp).verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Closest to the pin", color = Comic.Paper, fontWeight = FontWeight.Black, fontSize = 30.sp)
        ComicBadge("${session.closestRound.totalPoints} PTS")
        Text(
            "Best streak ${session.closestRound.bestStreak}  ·  ${session.closestRound.shots.size} of 10 shots",
            color = Comic.Muted,
        )
        session.closestRound.shots.forEachIndexed { index, shot ->
            Text(
                "#${index + 1}  ${shot.targetYards.roundToInt()} yd   ${"%.1f".format(shot.distanceToPinYards)} yd   ${shot.points} pts",
                color = Comic.Paper,
                fontWeight = FontWeight.Bold,
            )
        }
        if (!session.closestRound.isComplete) {
            ActionButton("HIT THE NEXT TARGET", Comic.Gold, Comic.Ink, Modifier.fillMaxWidth()) { session.goReady() }
        }
        ActionButton("BACK TO THE RANGE", Comic.Paper, Comic.Ink, Modifier.fillMaxWidth()) { session.startRange() }
    }
}

@Composable
private fun StatsScreen(session: SessionViewModel) {
    val stats = Dispersion.stats(session.selectedClub, session.shots)
    Column(
        Modifier.fillMaxSize().padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Dispersion", color = Comic.Paper, fontWeight = FontWeight.Black, fontSize = 32.sp)
        ClubRow(session.selectedClub) { session.selectedClub = it }
        Canvas(
            Modifier
                .fillMaxWidth()
                .weight(1f)
                .clip(RoundedCornerShape(22.dp))
                .border(4.dp, Comic.Ink, RoundedCornerShape(22.dp)),
        ) {
            drawRect(Comic.Rough)
            drawRoundRect(
                Comic.Fairway,
                topLeft = Offset(size.width * 0.28f, 12f),
                size = androidx.compose.ui.geometry.Size(size.width * 0.44f, size.height - 24f),
            )
            stats.points.forEach { point ->
                val x = size.width * (((point.lateralYards.coerceIn(-LandingMap.WIDTH_YARDS / 2, LandingMap.WIDTH_YARDS / 2) + LandingMap.WIDTH_YARDS / 2) / LandingMap.WIDTH_YARDS).toFloat())
                val y = size.height * (0.92f - (point.carryYards.coerceIn(0.0, LandingMap.LENGTH_YARDS) / LandingMap.LENGTH_YARDS).toFloat() * 0.84f)
                drawCircle(Comic.Gold, 8f, Offset(x, y))
                drawCircle(Comic.Ink, 8f, Offset(x, y), style = Stroke(3f))
            }
        }
        Text(
            if (stats.shotCount == 0) "Hit a few ${session.selectedClub.displayName} shots and the landing dots will show up here."
            else "${stats.shotCount} shots · ${stats.averageCarryYards.roundToInt()} yd carry · ${stats.averageBallSpeedMph.roundToInt()} mph",
            color = Comic.Paper,
            fontWeight = FontWeight.Bold,
        )
        ActionButton("BACK", Comic.Gold, Comic.Ink, Modifier.fillMaxWidth()) { session.goReady() }
    }
}

@Composable
private fun ClubRow(selected: Club, onSelect: (Club) -> Unit) {
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Club.bayClubs.forEach { club ->
            Chip(club.shortName, selected == club) { onSelect(club) }
        }
    }
}

@Composable
private fun Chip(text: String, selected: Boolean, onClick: () -> Unit) {
    Text(
        text,
        modifier = Modifier
            .background(if (selected) Comic.Gold else Comic.Panel, CircleShape)
            .border(if (selected) 3.dp else 2.dp, Comic.Ink, CircleShape)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        color = if (selected) Comic.Ink else Comic.Paper,
        fontWeight = FontWeight.Black,
    )
}

@Composable
private fun ActionButton(
    text: String,
    fill: Color,
    textColor: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Text(
        text,
        modifier = modifier
            .background(fill, CircleShape)
            .border(4.dp, Comic.Ink, CircleShape)
            .clickable(onClick = onClick)
            .padding(vertical = 14.dp),
        color = textColor,
        fontWeight = FontWeight.Black,
        fontSize = 18.sp,
        textAlign = TextAlign.Center,
    )
}

@Composable
private fun HudStat(label: String, value: String, unit: String, modifier: Modifier = Modifier) {
    Column(
        modifier
            .background(Comic.Gold, RoundedCornerShape(12.dp))
            .border(3.dp, Comic.Ink, RoundedCornerShape(12.dp))
            .padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(label, color = Comic.Ink.copy(alpha = 0.75f), fontWeight = FontWeight.Black, fontSize = 12.sp)
        Text(value, color = Comic.Ink, fontWeight = FontWeight.Black, fontSize = 32.sp)
        Text(unit, color = Comic.Ink, fontWeight = FontWeight.Black, fontSize = 13.sp)
    }
}
