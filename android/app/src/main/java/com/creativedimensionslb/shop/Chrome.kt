package com.creativedimensionslb.shop

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.PI
import kotlin.math.sin
import kotlin.random.Random

// ── Background: warm gradient, top glow and twinkling stars (Background.tsx) ─────────────

private class Sparkle(val x: Float, val y: Float, val size: Float, val delay: Float, val period: Float)

@Composable
internal fun SiteBackground(modifier: Modifier = Modifier) {
    val sparkles = remember {
        val r = Random(System.nanoTime())
        List(12) { Sparkle(r.nextFloat() * .96f, r.nextFloat() * .96f, 4f + r.nextFloat() * 10f,
            r.nextFloat() * 4f, 2.5f + r.nextFloat() * 2.5f) }
    }
    var time by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(Unit) {
        val start = withFrameNanos { it }
        while (true) withFrameNanos { time = (it - start) / 1_000_000_000f }
    }
    val star = remember { Path() }
    Canvas(modifier.fillMaxSize()) {
        drawRect(Brush.linearGradient(listOf(Color(0xFF0D0D0D), Color(0xFF111111), Color(0xFF12100B)),
            Offset.Zero, Offset(size.width, size.height)))
        drawRect(Brush.radialGradient(listOf(Color(0x09FF8B64), Color.Transparent),
            Offset(size.width / 2, 0f), size.width * .9f))
        sparkles.forEach { s ->
            val t = ((time - s.delay) / s.period).coerceAtLeast(0f)
            val alpha = .75f + .25f * sin(2 * PI.toFloat() * t)
            val px = s.size.dp.toPx()
            val cx = s.x * size.width
            val cy = s.y * size.height
            drawCircle(Brush.radialGradient(listOf(Color(0x99FF8B64), Color.Transparent), Offset(cx + px / 2, cy + px / 2),
                px * .7f + 4.dp.toPx()), px * .7f + 4.dp.toPx(), Offset(cx + px / 2, cy + px / 2), alpha * .6f)
            star.reset()
            val k = px / 24f
            star.moveTo(12 * k, 0f); star.lineTo(14.2f * k, 9.8f * k); star.lineTo(24 * k, 12 * k)
            star.lineTo(14.2f * k, 14.2f * k); star.lineTo(12 * k, 24 * k); star.lineTo(9.8f * k, 14.2f * k)
            star.lineTo(0f, 12 * k); star.lineTo(9.8f * k, 9.8f * k); star.close()
            translate(cx, cy) { drawPath(star, Color(0xFFFF8B64), alpha * .85f) }
        }
    }
}

// ── Press feedback like `active:scale-[0.98]` ──────────────────────────────────────────

@Composable
internal fun Modifier.press(onClick: () -> Unit, enabled: Boolean = true, scale: Float = .97f): Modifier {
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val s by animateFloatAsState(if (pressed) scale else 1f, label = "press")
    return this.graphicsLayer { scaleX = s; scaleY = s }
        .clickable(source, indication = null, enabled = enabled, onClick = onClick)
}

// ── Buttons ────────────────────────────────────────────────────────────────────────────

@Composable
internal fun PrimaryButton(text: String, modifier: Modifier = Modifier, color: Color = CD.Clay, ink: Color = CD.Ink,
    radius: Dp = 16.dp, fontSize: Int = 14, icon: ImageVector? = null, trailing: ImageVector? = null,
    onClick: () -> Unit) {
    Row(modifier.press(onClick).clip(RoundedCornerShape(radius)).background(color)
        .padding(horizontal = 32.dp, vertical = 14.dp),
        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        if (icon != null) { Icon(icon, null, Modifier.size(18.dp), tint = ink); Spacer(Modifier.width(8.dp)) }
        Text(text, color = ink, fontSize = fontSize.sp, lineHeight = (fontSize + 6).sp, fontWeight = FontWeight.Bold)
        if (trailing != null) { Spacer(Modifier.width(8.dp)); Icon(trailing, null, Modifier.size(16.dp), tint = ink) }
    }
}

/** `border-white/15 bg-[#232326]` (Browse Shop) or `bg-white/[0.04]` variants. */
@Composable
internal fun SecondaryButton(text: String, modifier: Modifier = Modifier, fill: Color = CD.Secondary,
    textColor: Color = Color.White, weight: FontWeight = FontWeight.SemiBold, radius: Dp = 16.dp,
    fontSize: Int = 14, vertical: Dp = 14.dp, horizontal: Dp = 24.dp, onClick: () -> Unit) {
    Box(modifier.press(onClick).clip(RoundedCornerShape(radius)).background(fill)
        .border(1.dp, CD.w(.15f), RoundedCornerShape(radius)).padding(horizontal = horizontal, vertical = vertical),
        contentAlignment = Alignment.Center) {
        Text(text, color = textColor, fontSize = fontSize.sp, lineHeight = (fontSize + 6).sp, fontWeight = weight,
            textAlign = TextAlign.Center)
    }
}

/** Square outline icon button (product page like / cart / share). */
@Composable
internal fun SquareIconButton(icon: ImageVector, label: String, modifier: Modifier = Modifier, active: Boolean = false,
    activeColor: Color = CD.Clay, onClick: () -> Unit) {
    val border by animateColorAsState(if (active) activeColor else CD.w(.15f), label = "border")
    Box(modifier.size(40.dp).press(onClick, scale = .92f).clip(RoundedCornerShape(12.dp))
        .background(if (active) activeColor.copy(alpha = .15f) else CD.w(.05f))
        .border(1.dp, border, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) {
        Icon(icon, label, Modifier.size(18.dp), tint = if (active) activeColor else CD.w(.85f))
    }
}

@Composable
internal fun Pill(text: String, selected: Boolean, modifier: Modifier = Modifier, strong: Boolean = false,
    onClick: () -> Unit) {
    val shape = RoundedCornerShape(50)
    Box(modifier.press(onClick).clip(shape)
        .background(if (selected) CD.Clay else CD.w(if (strong) .05f else .04f))
        .then(if (selected) Modifier else Modifier.border(1.dp, CD.w(if (strong) .10f else .12f), shape))
        .padding(horizontal = if (strong) 16.dp else 14.dp, vertical = if (strong) 8.dp else 6.dp)) {
        Text(text, color = if (selected) CD.Ink else CD.w(if (strong) .7f else .75f), fontSize = if (strong) 12.sp else 12.sp,
            lineHeight = 16.sp, fontWeight = if (selected) FontWeight.Bold else if (strong) FontWeight.SemiBold else FontWeight.Normal,
            maxLines = 1)
    }
}

// ── Section header: title, subtitle and an orange "See all →" link ─────────────────────

@Composable
internal fun SectionHeader(title: String, subtitle: String?, action: String?, modifier: Modifier = Modifier,
    onAction: () -> Unit = {}) {
    Row(modifier.fillMaxWidth().padding(bottom = 16.dp), verticalAlignment = Alignment.Bottom) {
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 20.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold, letterSpacing = Tight)
            if (subtitle != null) Text(subtitle, Modifier.padding(top = 2.dp), color = CD.w(.5f), fontSize = 12.sp,
                lineHeight = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (action != null) Text("$action →", Modifier.padding(start = 16.dp).press(onAction), color = CD.Clay,
            fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
internal fun Card(modifier: Modifier = Modifier, shape: Shape = RoundedCornerShape(24.dp), fill: Color = CD.Panel,
    border: Color = CD.w(.10f), content: @Composable ColumnScope.() -> Unit) {
    Column(modifier.clip(shape).background(fill).border(1.dp, border, shape), content = content)
}

/** Round icon chip over a product photo (like / add to cart). */
@Composable
internal fun PhotoChip(icon: ImageVector, label: String, active: Boolean, onClick: () -> Unit) {
    val bg by animateColorAsState(if (active) CD.Clay else Color.Black.copy(alpha = .35f), label = "chip")
    Box(Modifier.size(28.dp).press(onClick, scale = .88f).clip(CircleShape).background(bg)
        .border(1.dp, if (active) CD.Clay else CD.w(.2f), CircleShape), contentAlignment = Alignment.Center) {
        Icon(icon, label, Modifier.size(14.dp), tint = if (active) CD.Ink else CD.w(.9f))
    }
}

@Composable
internal fun NewBadge(modifier: Modifier = Modifier) {
    Text("NEW", modifier.clip(RoundedCornerShape(50)).background(CD.Clay).padding(horizontal = 8.dp, vertical = 2.dp),
        color = CD.Ink, fontSize = 10.sp, lineHeight = 14.sp, fontWeight = FontWeight.Bold, letterSpacing = .25.sp)
}

// ── Header (mobile navbar) ─────────────────────────────────────────────────────────────

@Composable
internal fun SiteHeader(solid: Boolean, menuOpen: Boolean, cartCount: Int, onLogo: () -> Unit, onCart: () -> Unit,
    onMenu: () -> Unit) {
    val bg by animateColorAsState(if (solid || menuOpen) CD.Bg.copy(alpha = .92f) else Color.Transparent, label = "nav")
    val line by animateColorAsState(if (solid || menuOpen) CD.w(.1f) else Color.Transparent, label = "navline")
    Row(Modifier.fillMaxWidth().background(bg).drawBehind {
        drawLine(line, Offset(0f, size.height), Offset(size.width, size.height), 1.dp.toPx())
    }.statusBarsPadding().padding(horizontal = 16.dp, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
        Text("Creative Dimensions", Modifier.weight(1f, fill = false).press(onLogo).padding(horizontal = 4.dp, vertical = 2.dp),
            style = TextStyle(brush = CD.LogoGradient, fontFamily = Ubuntu, fontWeight = FontWeight.Bold,
                fontSize = 17.sp, letterSpacing = Tight), maxLines = 1, overflow = TextOverflow.Ellipsis)
        Spacer(Modifier.weight(1f))
        Box {
            HeaderButton(Lucide.Cart, "Open cart", onCart)
            if (cartCount > 0) Text(if (cartCount > 99) "99+" else "$cartCount",
                Modifier.align(Alignment.TopEnd).offset(4.dp, (-4).dp).defaultMinSize(18.dp)
                    .clip(RoundedCornerShape(50)).background(CD.Clay).padding(horizontal = 4.dp),
                color = Color.Black, fontSize = 10.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold,
                textAlign = TextAlign.Center)
        }
        Spacer(Modifier.width(8.dp))
        HeaderButton(if (menuOpen) Lucide.Close else Lucide.Menu, if (menuOpen) "Close menu" else "Open menu", onMenu)
    }
}

@Composable
private fun HeaderButton(icon: ImageVector, label: String, onClick: () -> Unit) {
    Box(Modifier.press(onClick, scale = .92f).clip(RoundedCornerShape(8.dp)).border(1.dp, CD.w(.1f), RoundedCornerShape(8.dp))
        .padding(8.dp)) { Icon(icon, label, Modifier.size(19.dp), tint = Color.White) }
}

// ── Mobile menu sheet (MobileMenuContent) ──────────────────────────────────────────────

private val menuCategories = listOf("keychains" to "Keychains", "accessories" to "Accessories",
    "desk-add-ons" to "Desk Add-Ons", "fanboys" to "Fanboys", "new-arrivals" to "New Arrivals")

@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
internal fun MobileMenu(onShop: () -> Unit, onCategory: (String) -> Unit, onQuote: () -> Unit, onAbout: () -> Unit,
    onContact: () -> Unit, onSignIn: () -> Unit, onFavourites: () -> Unit, favourites: Int, onLink: (String) -> Unit) {
    Column(Modifier.fillMaxSize().background(CD.Bg).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp)
        .padding(top = 16.dp, bottom = 32.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(24.dp)) {
        Column {
            MenuRow("Shop all", big = true, onClick = onShop)
            FlowRow(Modifier.padding(horizontal = 12.dp).padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)) {
                menuCategories.forEach { (slug, label) ->
                    Text(label, Modifier.press({ onCategory(slug) }).clip(RoundedCornerShape(50)).background(CD.w(.04f))
                        .border(1.dp, CD.w(.12f), RoundedCornerShape(50)).padding(horizontal = 14.dp, vertical = 6.dp),
                        color = CD.w(.8f), fontSize = 14.sp, lineHeight = 20.sp)
                }
            }
        }
        PrimaryButton("Get a Quote", Modifier.fillMaxWidth(), fontSize = 16, onClick = onQuote)
        Column {
            MenuRow("About", onClick = onAbout)
            MenuRow("Contact", onClick = onContact)
            MenuRow(if (favourites > 0) "Favourites ($favourites)" else "Favourites", onClick = onFavourites)
        }
        Card(Modifier.fillMaxWidth(), RoundedCornerShape(16.dp), fill = CD.w(.03f)) {
            Column(Modifier.padding(8.dp)) {
                Text("ACCOUNT", Modifier.padding(start = 12.dp, top = 8.dp, bottom = 4.dp), color = CD.w(.35f),
                    fontSize = 11.sp, fontWeight = FontWeight.SemiBold, letterSpacing = .6.sp)
                Column(Modifier.padding(8.dp)) {
                    Text("Sign in to track orders and save favourites.", color = CD.w(.55f), fontSize = 14.sp)
                    SecondaryButton("Sign in or create account", Modifier.fillMaxWidth().padding(top = 12.dp),
                        fill = CD.w(.06f), radius = 12.dp, vertical = 12.dp, onClick = onSignIn)
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterHorizontally)) {
            RoundSocial(Lucide.Instagram, "Instagram") { onLink(INSTAGRAM) }
            RoundSocial(Lucide.Message, "WhatsApp") { onLink(WHATSAPP) }
        }
    }
}

@Composable
private fun MenuRow(text: String, big: Boolean = false, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().press(onClick, scale = .99f).clip(RoundedCornerShape(12.dp)).padding(12.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Text(text, Modifier.weight(1f), color = if (big) Color.White else CD.w(.9f), fontSize = if (big) 18.sp else 15.sp,
            fontWeight = if (big) FontWeight.Bold else FontWeight.Medium)
        Icon(Lucide.ChevronRight, null, Modifier.size(if (big) 18.dp else 16.dp), tint = CD.w(if (big) .4f else .3f))
    }
}

@Composable
private fun RoundSocial(icon: ImageVector, label: String, onClick: () -> Unit) {
    Box(Modifier.size(44.dp).press(onClick, scale = .92f).clip(CircleShape).background(CD.w(.04f))
        .border(1.dp, CD.w(.12f), CircleShape), contentAlignment = Alignment.Center) {
        Icon(icon, label, Modifier.size(18.dp), tint = CD.w(.8f))
    }
}

// ── Custom order band, socials and footer ──────────────────────────────────────────────

@Composable
internal fun CustomOrderBand(onQuote: () -> Unit, modifier: Modifier = Modifier) {
    Card(modifier.fillMaxWidth()) {
        Column(Modifier.padding(24.dp)) {
            Text("Got something in mind?", fontSize = 20.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold, letterSpacing = Tight)
            Text("Send us a photo, sketch or idea. We’ll show you a preview and a price before we print.",
                Modifier.padding(top = 6.dp), color = CD.w(.6f), fontSize = 14.sp, lineHeight = 20.sp)
            PrimaryButton("Get a Quote", Modifier.fillMaxWidth().padding(top = 20.dp), onClick = onQuote)
        }
    }
}

@Composable
internal fun SocialCards(onLink: (String) -> Unit, modifier: Modifier = Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        SocialCard(Lucide.Instagram, Modifier.background(CD.Instagram), Color.White, "@creativedimensions.lb",
            "New prints and work in progress", "Follow") { onLink(INSTAGRAM) }
        SocialCard(Lucide.Message, Modifier.background(CD.WhatsApp), CD.WhatsAppInk, "+961 70 304 007",
            "Questions? Message us on WhatsApp", "Chat") { onLink(WHATSAPP) }
    }
}

@Composable
private fun SocialCard(icon: ImageVector, iconBg: Modifier, iconTint: Color, title: String, text: String, action: String,
    onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().press(onClick, scale = .985f).clip(RoundedCornerShape(24.dp)).background(Color(0xE6141417))
        .border(1.dp, CD.w(.1f), RoundedCornerShape(24.dp)).padding(20.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(48.dp).clip(RoundedCornerShape(16.dp)).then(iconBg), contentAlignment = Alignment.Center) {
            Icon(icon, null, Modifier.size(22.dp), tint = iconTint)
        }
        Column(Modifier.weight(1f).padding(horizontal = 16.dp)) {
            Text(title, fontSize = 16.sp, lineHeight = 24.sp, fontWeight = FontWeight.SemiBold)
            Text(text, color = CD.w(.55f), fontSize = 14.sp, lineHeight = 20.sp)
        }
        Text("$action →", color = CD.w(.4f), fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
    }
}

internal data class FooterLink(val label: String, val target: String)

private val footerLinks = listOf(
    FooterLink("Shop", "shop"), FooterLink("Christmas", "cat:christmas"), FooterLink("Halloween", "cat:halloween"),
    FooterLink("Keychains", "cat:keychains"), FooterLink("Accessories", "cat:accessories"),
    FooterLink("Desk Add-Ons", "cat:desk-add-ons"), FooterLink("Figurines & Collectibles", "cat:fanboys"),
    FooterLink("Custom 3D Print", "quote"), FooterLink("Reviews", "web:/reviews"), FooterLink("About", "about"),
    FooterLink("Contact", "contact"), FooterLink("Privacy Policy", "web:/privacy"), FooterLink("Terms of Service", "web:/terms"),
)

@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
internal fun SiteFooter(onTarget: (String) -> Unit, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxWidth().padding(top = 64.dp).drawBehind {
        drawLine(CD.w(.1f), Offset.Zero, Offset(size.width, 0f), 1.dp.toPx())
    }.padding(vertical = 40.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        FlowRow(Modifier.fillMaxWidth().padding(bottom = 24.dp), horizontalArrangement = Arrangement.spacedBy(20.dp, Alignment.CenterHorizontally),
            verticalArrangement = Arrangement.spacedBy(8.dp)) {
            footerLinks.forEach { link ->
                Text(link.label, Modifier.press({ onTarget(link.target) }), color = CD.w(.55f), fontSize = 12.sp, lineHeight = 16.sp)
            }
        }
        Text("© 2026 Creative Dimensions. All rights reserved.", color = CD.w(.85f), fontSize = 14.sp, textAlign = TextAlign.Center)
        Text("Designed with taste. Printed with precision.", Modifier.padding(top = 4.dp), color = CD.w(.55f), fontSize = 12.sp)
        Row(Modifier.padding(top = 24.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            FooterButton(Lucide.Message, "WhatsApp") { onTarget("link:$WHATSAPP") }
            FooterButton(Lucide.Instagram, "Instagram") { onTarget("link:$INSTAGRAM") }
            FooterButton(Lucide.Phone, "Call") { onTarget("link:tel:+96170304007") }
        }
    }
}

@Composable
private fun FooterButton(icon: ImageVector, label: String, onClick: () -> Unit) {
    Box(Modifier.press(onClick, scale = .92f).clip(RoundedCornerShape(12.dp)).border(1.dp, CD.w(.15f), RoundedCornerShape(12.dp))
        .padding(horizontal = 12.dp, vertical = 8.dp)) { Icon(icon, label, Modifier.size(18.dp), tint = CD.w(.85f)) }
}

// ── Back-to-top button ─────────────────────────────────────────────────────────────────

@Composable
internal fun BackToTop(visible: Boolean, modifier: Modifier, onClick: () -> Unit) {
    AnimatedVisibility(visible, modifier, enter = fadeIn() + scaleIn(initialScale = .8f), exit = fadeOut() + scaleOut(targetScale = .8f)) {
        Box(Modifier.size(48.dp).press(onClick, scale = .9f).clip(CircleShape).background(CD.Card)
            .border(1.dp, CD.w(.15f), CircleShape), contentAlignment = Alignment.Center) {
            Icon(Lucide.ArrowUp, "Back to top", Modifier.size(20.dp), tint = Color.White)
        }
    }
}

internal const val WHATSAPP = "https://wa.me/96170304007"
internal const val INSTAGRAM = "https://instagram.com/creativedimensions.lb"

internal fun openContactLink(context: android.content.Context, uri: android.net.Uri): Boolean {
    val channel = when {
        uri.scheme == "tel" -> "phone"
        uri.scheme == "mailto" -> "email"
        uri.host == "wa.me" -> "whatsapp"
        uri.host == "instagram.com" -> "instagram"
        else -> null
    }
    if (channel != null) Analytics.event("contact_click", "channel" to channel)
    return openLink(context, uri)
}
internal const val SUPPORT_EMAIL = "support@creativedimensionslb.com"
