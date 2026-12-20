package com.creativedimensionslb.shop

// Christmas decorations for the app, matching the website (app/components/HolidayDecor.tsx there).
// See AGENTS.md "Holiday theme". Owner's choices (Dec 20 2026):
// - Snow falls OVER the screen, on top of the content, and every tap goes straight through
//   (the snow Canvas has no pointer input, so Compose passes touches to what is under it).
// - The app's normal background (SiteBackground) stays as it is.
// - A small Santa hat sits on the "C" of the "Creative Dimensions" logo, sized from the logo's font size.
// - No string lights (the owner found them cheap).
// - It must stay smooth on mid-range Android phones: ONE Canvas, flake looks drawn ONCE into small
//   bitmaps and copied each frame, no blur/RenderEffect, no per-flake composables, 30 fps,
//   fewer flakes on low-RAM phones, a still frame when the phone has animations turned off.
//
// ON/OFF SWITCH: HolidayTheme.ENABLED. It also shows only between START and END (Lebanon time),
// so it turns itself off after the holidays without a new app version.

import android.graphics.Bitmap
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.provider.Settings
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import java.time.ZonedDateTime
import kotlin.math.PI
import kotlin.math.sin
import kotlin.random.Random

internal object HolidayTheme {
    /** Set to false to remove the snow and the hat everywhere. */
    const val ENABLED = true
    private val START = ZonedDateTime.parse("2026-12-01T00:00:00+02:00").toInstant()
    private val END = ZonedDateTime.parse("2027-01-06T00:00:00+02:00").toInstant() // shows through Jan 5 (owner)

    fun isLive(now: java.time.Instant = java.time.Instant.now()): Boolean =
        ENABLED && !now.isBefore(START) && now.isBefore(END)
}

private enum class FlakeKind(
    val share: Float, val size: ClosedFloatingPointRange<Float>, val speed: ClosedFloatingPointRange<Float>,
    val alpha: ClosedFloatingPointRange<Float>,
) {
    // size in dp, speed in dp per second
    Dot(.48f, 2f..3.5f, 18f..34f, .45f..0.8f),
    Soft(.34f, 5f..9f, 38f..60f, .7f..0.95f),
    Bokeh(.08f, 16f..28f, 70f..95f, .12f..0.22f),
    Crystal(.10f, 13f..20f, 32f..50f, .55f..0.85f),
}

private class Flake(
    var kind: FlakeKind, var x: Float, var y: Float, var size: Float, var speed: Float, var alpha: Float,
    var swayAmp: Float, var swayFreq: Float, var phase: Float, var rot: Float, var rotSpeed: Float,
)

private fun ClosedFloatingPointRange<Float>.pick() = start + Random.nextFloat() * (endInclusive - start)

private fun pickKind(): FlakeKind {
    var roll = Random.nextFloat()
    for (k in FlakeKind.entries) {
        roll -= k.share
        if (roll <= 0f) return k
    }
    return FlakeKind.Dot
}

/** Sizes and speeds are in px here (converted from dp once). */
private fun newFlake(kind: FlakeKind, w: Float, h: Float, density: Float, anywhere: Boolean): Flake {
    val size = kind.size.pick() * density
    return Flake(
        kind = kind,
        x = Random.nextFloat() * w,
        y = if (anywhere) Random.nextFloat() * (h + size) - size else -size - Random.nextFloat() * h * .2f,
        size = size,
        speed = kind.speed.pick() * density,
        alpha = kind.alpha.pick(),
        swayAmp = (6f + Random.nextFloat() * (if (kind == FlakeKind.Dot) 8f else 22f)) * density,
        swayFreq = .15f + Random.nextFloat() * .25f,
        phase = Random.nextFloat() * (2 * PI).toFloat(),
        rot = Random.nextFloat() * (2 * PI).toFloat(),
        rotSpeed = if (kind == FlakeKind.Crystal) Random.nextFloat() * 1.2f - .6f else 0f,
    )
}

/** Each flake look is drawn once into a 64 px bitmap; frames only copy it. */
private fun makeSprite(kind: FlakeKind): ImageBitmap {
    val px = 64
    val bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val c = android.graphics.Canvas(bmp)
    val r = px / 2f
    if (kind == FlakeKind.Crystal) {
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.WHITE
            strokeWidth = 3f
            strokeCap = Paint.Cap.ROUND
            style = Paint.Style.STROKE
            setShadowLayer(5f, 0f, 0f, android.graphics.Color.argb(230, 200, 225, 255))
        }
        c.translate(r, r)
        repeat(6) {
            c.drawLine(0f, 0f, 0f, -r * .8f, p)
            c.drawLine(0f, -r * .5f, -r * .2f, -r * .68f, p)
            c.drawLine(0f, -r * .5f, r * .2f, -r * .68f, p)
            c.drawLine(0f, -r * .25f, -r * .14f, -r * .38f, p)
            c.drawLine(0f, -r * .25f, r * .14f, -r * .38f, p)
            c.rotate(60f)
        }
        return bmp.asImageBitmap()
    }
    val (colors, stops) = when (kind) {
        FlakeKind.Dot -> intArrayOf(0xFFFFFFFF.toInt(), 0xFFFFFFFF.toInt(), 0x00FFFFFF) to floatArrayOf(0f, .55f, 1f)
        FlakeKind.Soft -> intArrayOf(0xFFFFFFFF.toInt(), 0xE6F0F7FF.toInt(), 0x00DCEBFF) to floatArrayOf(0f, .4f, 1f)
        else -> intArrayOf(0xE6EBF4FF.toInt(), 0x73EBF4FF, 0x00EBF4FF) to floatArrayOf(0f, .5f, 1f)
    }
    val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = RadialGradient(r, r, r, colors, stops, Shader.TileMode.CLAMP) }
    c.drawRect(0f, 0f, px.toFloat(), px.toFloat(), p)
    return bmp.asImageBitmap()
}

/**
 * Full-screen snow, placed as the LAST child of the root Box so it is drawn on top of every screen.
 * It never takes taps. Draws nothing outside the holiday dates.
 */
@Composable
internal fun HolidaySnow(modifier: Modifier = Modifier) {
    if (!remember { HolidayTheme.isLive() }) return
    val context = LocalContext.current
    val density = LocalDensity.current.density
    val reduced = remember {
        Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    }
    val lowRam = remember {
        (context.getSystemService(android.content.Context.ACTIVITY_SERVICE) as? android.app.ActivityManager)
            ?.isLowRamDevice == true
    }
    val sprites = remember { FlakeKind.entries.associateWith(::makeSprite) }
    val flakes = remember { ArrayList<Flake>() }
    // Read only while drawing, so a new frame redraws the Canvas without recomposing anything.
    val frame = remember { mutableLongStateOf(0L) }

    if (!reduced) LaunchedEffect(Unit) {
        // ~30 fps is plenty for snow and halves the work on phones.
        val minStepNanos = 33_000_000L
        var last = 0L
        var lastDraw = 0L
        while (true) {
            withFrameNanos { now ->
                if (now - lastDraw >= minStepNanos) {
                    // Clamp so flakes don't jump after the app was in the background.
                    val dt = if (last == 0L) 0f else ((now - last) / 1e9f).coerceAtMost(.1f)
                    last = now
                    lastDraw = now
                    for (f in flakes) {
                        f.y += f.speed * dt
                        f.rot += f.rotSpeed * dt
                    }
                    frame.longValue = now
                }
            }
        }
    }

    Canvas(modifier.fillMaxSize()) {
        val w = size.width
        val h = size.height
        // Number of flakes follows the screen size; fewer on low-RAM phones.
        var count = ((w / density) * (h / density) / 7500f).toInt().coerceIn(30, 60)
        if (lowRam) count = (count * .6f).toInt()
        while (flakes.size > count) flakes.removeAt(flakes.lastIndex)
        while (flakes.size < count) flakes.add(newFlake(pickKind(), w, h, density, anywhere = true))

        val t = frame.longValue / 1e9f
        for (i in flakes.indices) {
            var f = flakes[i]
            if (f.y - f.size > h) {
                f = newFlake(f.kind, w, h, density, anywhere = false)
                flakes[i] = f
            }
            val x = f.x + sin(t * f.swayFreq * 2 * PI.toFloat() + f.phase) * f.swayAmp
            val s = f.size.toInt().coerceAtLeast(1)
            val dst = IntOffset((x - s / 2f).toInt(), (f.y - s / 2f).toInt())
            val sprite = sprites.getValue(f.kind)
            if (f.rotSpeed != 0f) {
                rotate(Math.toDegrees(f.rot.toDouble()).toFloat(), Offset(x, f.y)) {
                    drawImage(sprite, dstOffset = dst, dstSize = IntSize(s, s), alpha = f.alpha)
                }
            } else {
                drawImage(sprite, dstOffset = dst, dstSize = IntSize(s, s), alpha = f.alpha)
            }
        }
    }
}

private val HatRed = Color(0xFFD7263D)
private val HatShade = Color(0xFFA61B2F)
private val HatWhite = Color(0xFFF4F4F4)

/**
 * Santa hat for the "C" of the logo. Put it in a Box after the logo Text and pass the logo's fontSize and
 * the Text's start padding: the hat is 1 em wide and placed in em, so it scales with the logo (and the
 * phone's font size setting) like on the website.
 */
@Composable
internal fun HolidayHat(fontSize: TextUnit, startInset: Dp = 0.dp) {
    if (!remember { HolidayTheme.isLive() }) return
    val em = with(LocalDensity.current) { fontSize.toDp() }
    Canvas(Modifier.offset(x = startInset - em * .06f, y = -em * .22f).size(em, em * 34f / 40f)) {
        val k = size.width / 40f
        rotate(-12f) {
            val body = Path().apply {
                moveTo(4 * k, 27 * k)
                cubicTo(8 * k, 12 * k, 20 * k, 4 * k, 31 * k, 8 * k)
                cubicTo(35 * k, 10 * k, 36 * k, 15 * k, 34 * k, 20 * k)
                cubicTo(30 * k, 15 * k, 25 * k, 14 * k, 22 * k, 17 * k)
                cubicTo(20 * k, 20 * k, 21 * k, 24 * k, 22 * k, 27 * k)
                close()
            }
            drawPath(body, HatRed)
            val shade = Path().apply {
                moveTo(31 * k, 8 * k)
                cubicTo(35 * k, 10 * k, 36 * k, 15 * k, 34 * k, 20 * k)
                cubicTo(33 * k, 17 * k, 31 * k, 15 * k, 29 * k, 14 * k)
                cubicTo(30 * k, 12 * k, 31 * k, 10 * k, 31 * k, 8 * k)
                close()
            }
            drawPath(shade, HatShade)
            drawRoundRect(HatWhite, Offset(1 * k, 24 * k), androidx.compose.ui.geometry.Size(26 * k, 8 * k),
                androidx.compose.ui.geometry.CornerRadius(4 * k, 4 * k))
            drawCircle(HatWhite, 4 * k, Offset(34 * k, 21 * k))
        }
    }
}
