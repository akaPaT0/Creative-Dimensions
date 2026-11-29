@file:OptIn(ExperimentalTextApi::class)

package com.creativedimensionslb.shop

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

/** Colours taken from the website's Tailwind classes. */
internal object CD {
    val Bg = Color(0xFF0D0D0D)
    val Card = Color(0xE6161619)        // bg-[#161619]/90
    val CardSolid = Color(0xFF161619)
    val Panel = Color(0xE6141417)       // bg-[#141417]/90
    val Sheet = Color(0xF2111113)       // bg-[#111113]/95
    val FilterSheet = Color(0xFF141210)
    val Clay = Color(0xFFFF8B64)
    val ClayLight = Color(0xFFFFA282)
    val Peach = Color(0xFFFFD0B5)
    val Teal = Color(0xFF3BC7C4)
    val Ink = Color(0xFF0D0D0D)
    val Secondary = Color(0xFF232326)
    val WhatsApp = Color(0xFF25D366)
    val WhatsAppInk = Color(0xFF0B2A17)
    val Danger = Color(0xFFFCA5A5)

    /** Tailwind `white/NN`. */
    fun w(alpha: Float) = Color.White.copy(alpha = alpha)

    val HeadlineGradient = Brush.horizontalGradient(listOf(Clay, ClayLight, Peach))
    val LogoGradient = Brush.horizontalGradient(listOf(Clay, Teal))
    val Instagram = Brush.linearGradient(listOf(Color(0xFFF58529), Color(0xFFDD2A7B), Color(0xFF8134AF)))
}

private fun geist(weight: Int) = Font(
    R.font.geist, FontWeight(weight),
    variationSettings = FontVariation.Settings(FontVariation.weight(weight)),
)

/** Geist is the site's body and heading font (variable weight). */
internal val Geist = FontFamily((100..900 step 100).map(::geist))
/** The logo font. */
internal val Ubuntu = FontFamily(Font(R.font.ubuntu_bold, FontWeight.Bold))
/** The seasonal word font. */
internal val Anton = FontFamily(Font(R.font.anton))

/** `tracking-tight` */
internal val Tight = (-0.025).em

private val base = TextStyle(fontFamily = Geist, color = Color.White, fontSize = 14.sp, lineHeight = 20.sp)

private val siteTypography = Typography(
    displayLarge = base, displayMedium = base, displaySmall = base,
    headlineLarge = base, headlineMedium = base, headlineSmall = base,
    titleLarge = base, titleMedium = base, titleSmall = base,
    bodyLarge = base, bodyMedium = base, bodySmall = base,
    labelLarge = base, labelMedium = base, labelSmall = base,
)

private val siteColors = darkColorScheme(
    primary = CD.Clay, onPrimary = CD.Ink, background = CD.Bg, onBackground = Color.White,
    surface = CD.CardSolid, onSurface = Color.White, surfaceVariant = CD.w(.07f),
    onSurfaceVariant = CD.w(.6f), outline = CD.w(.15f), error = CD.Clay,
)

@Composable
internal fun SiteTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = siteColors, typography = siteTypography, content = content)
}

@Composable
internal fun Layer(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) = Box(modifier, content = content)
