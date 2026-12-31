package com.rangeshot.app

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import kotlin.math.sin

class Feedback(private val context: Context) {
    fun ballReady() {
        vibrate(40)
        tone(740.0, 0.10)
    }

    fun capture() {
        vibrate(28)
        tone(880.0, 0.08)
    }

    fun landing(green: Boolean) {
        vibrate(if (green) 50 else 30)
        tone(if (green) 660.0 else 330.0, 0.12)
    }

    fun personalBest() {
        vibrate(70)
        tone(990.0, 0.16)
    }

    private fun vibrate(ms: Long) {
        val vibrator = if (Build.VERSION.SDK_INT >= 31) {
            context.getSystemService(VibratorManager::class.java).defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Vibrator::class.java)
        }
        vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
    }

    private fun tone(frequency: Double, duration: Double) {
        Thread {
            val sampleRate = 22050
            val count = (sampleRate * duration).toInt()
            val samples = ShortArray(count)
            for (i in 0 until count) {
                val envelope = 1.0 - i.toDouble() / count
                val value = sin(2.0 * Math.PI * frequency * i / sampleRate) * envelope * 0.28
                samples[i] = (value * Short.MAX_VALUE).toInt().toShort()
            }
            val track = AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build(),
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(sampleRate)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build(),
                )
                .setBufferSizeInBytes(samples.size * 2)
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build()
            track.write(samples, 0, samples.size)
            track.play()
            Thread.sleep((duration * 1000).toLong() + 40)
            track.release()
        }.start()
    }
}
