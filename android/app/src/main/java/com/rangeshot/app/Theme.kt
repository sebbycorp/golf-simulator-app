package com.rangeshot.app

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object Comic {
    val Ink = Color(0xFF141824)
    val Sky = Color(0xFF54B8FA)
    val Fairway = Color(0xFF38C752)
    val Rough = Color(0xFF1A7A38)
    val Green = Color(0xFF73EB61)
    val Sand = Color(0xFFFAD161)
    val Gold = Color(0xFFFFD646)
    val Coral = Color(0xFFFF4E5B)
    val Paper = Color(0xFFFFF7E0)
    val Panel = Color(0xFF1E2A24)
    val Muted = Color(0xFFB8C4B3)
    val Background = Color(0xFF121C17)
}

@Composable
fun ComicBadge(
    text: String,
    modifier: Modifier = Modifier,
    fill: Color = Comic.Gold,
    textColor: Color = Comic.Ink,
) {
    Text(
        text = text,
        modifier = modifier
            .shadow(0.dp, RoundedCornerShape(8.dp), ambientColor = Comic.Ink, spotColor = Comic.Ink)
            .background(fill, RoundedCornerShape(8.dp))
            .border(4.dp, Comic.Ink, RoundedCornerShape(8.dp))
            .padding(horizontal = 14.dp, vertical = 8.dp),
        color = textColor,
        fontWeight = FontWeight.Black,
        fontFamily = FontFamily.SansSerif,
        fontSize = 18.sp,
        letterSpacing = 0.4.sp,
    )
}
