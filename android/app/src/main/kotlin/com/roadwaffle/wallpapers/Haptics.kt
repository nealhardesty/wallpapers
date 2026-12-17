package com.roadwaffle.wallpapers

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import org.json.JSONArray

/**
 * Flip Clock's buzzes (SPEC §10.54): a pattern as navigator.vibrate takes it,
 * buzz and pause in turn, in ms, as a JSON array. Capped at two seconds in all.
 */
fun buzz(context: Context, patternJson: String) {
    val vibrator = if (Build.VERSION.SDK_INT >= 31) {
        context.getSystemService(VibratorManager::class.java)?.defaultVibrator
    } else {
        @Suppress("DEPRECATION")
        context.getSystemService(Vibrator::class.java)
    } ?: return
    if (!vibrator.hasVibrator()) return
    val parts = runCatching { JSONArray(patternJson) }.getOrNull() ?: return
    var total = 0L
    val timings = mutableListOf(0L)   // Android's waveform starts with a pause
    for (i in 0 until minOf(parts.length(), 20)) {
        val ms = parts.optLong(i, 0L).coerceIn(0L, 1000L)
        if (total + ms > 2000L) break
        total += ms
        timings += ms
    }
    if (timings.size < 2) return
    vibrator.vibrate(VibrationEffect.createWaveform(timings.toLongArray(), -1))
}
