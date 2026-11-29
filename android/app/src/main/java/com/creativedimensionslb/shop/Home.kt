@file:OptIn(ExperimentalLayoutApi::class)

package com.creativedimensionslb.shop

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.keyframes
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.snapping.SnapPosition
import androidx.compose.foundation.gestures.snapping.rememberSnapFlingBehavior
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import java.time.Instant
import java.util.Locale
import kotlin.math.min

// ── Seasonal drops (app/lib/home-event.ts + HeroEventDrop.tsx) ─────────────────────────

internal class Season(
    val key: String, val tab: String, val word: String, val eyebrow: String, val blurb: String, val cta: String,
    val category: String, val slugs: List<String>, val dot: Color, val eyebrowColor: Color, val wordColors: List<Color>,
    val priceColor: Color, val button: Color, val buttonInk: Color, val glow: Color, val centreGlow: Color?,
    val endsAt: Instant? = null,
)

private val halloweenPieces = listOf("screaming-ghost-candy-bowl", "halloween-coffin-lantern", "pumpkin-candy-bowl",
    "ghost-candy-bowl", "stitched-skull-candy-bowl")

internal val Seasons = listOf(
    Season("christmas", "Christmas", "Christmas", "The Christmas collection is here",
        "Reindeer, gnomes, ornaments and gifts with your names on them, designed and printed in-house in Lebanon. Order early for the holidays.",
        "Shop Christmas", "christmas",
        listOf("knit-style-christmas-reindeer", "christmas-tree-advent-calendar", "santa-bowl", "red-hat-christmas-gnome",
            "nutcracker-decoration"),
        dot = Color(0xFFC7362F), eyebrowColor = Color(0xE6F2C46D),
        wordColors = listOf(Color(0xFFF7DFA6), Color(0xFFC7362F), Color(0xFF2E0909)), priceColor = Color(0xD9F2C46D),
        button = Color(0xFFC7362F), buttonInk = Color.White, glow = Color(0x2EFFC46E), centreGlow = Color(0x38FFCD78)),
    Season("berbara", "Berbara", "Berbara", "The Berbara drop is live",
        "Candy bowls, skulls and coffin lanterns for Saint Barbara night, designed and printed in-house in Lebanon.",
        "Shop Berbara", "halloween", halloweenPieces,
        dot = Color(0xFFFF7A28), eyebrowColor = Color(0xE6FF8A3D),
        wordColors = listOf(Color(0xFFFF8A3D), Color(0xFFB8460F), Color(0xFF2A0F05)), priceColor = Color(0xCCFF8A3D),
        button = Color(0xFFFF7A28), buttonInk = CD.Ink, glow = Color(0x33FF6E1E), centreGlow = null,
        endsAt = Instant.parse("2026-12-04T22:00:00Z")),
)

internal fun liveSeasons(products: List<Product>?) = Seasons.filter { s ->
    (s.endsAt == null || Instant.now() < s.endsAt) && (products == null || products.any { it.category == s.category })
}

private data class Collection(val title: String, val desc: String, val target: String, val cover: String?,
    val icon: ImageVector? = null, val comingSoon: Boolean = false)

private val collections = listOf(
    Collection("Keychains", "Cars, cute & custom rings", "keychains", "bmw-m4-f82-gront-keychain"),
    Collection("Accessories", "Lighter cases & pocket gear", "accessories", "dragon-themed-bic-lighter-covers"),
    Collection("Desk Add-Ons", "Stands, holders & setups", "desk-add-ons", "desk-note-holder"),
    Collection("Fanboys", "Figurines & fandom prints", "fanboys", "full-scale-retractable-katana"),
    Collection("New Arrivals", "Fresh drops across every category", "new-arrivals", null, Lucide.SparklesThin),
    Collection("Tools", "Maker gear & utilities", "tools", null, Lucide.Wrench, comingSoon = true),
)

@Composable
internal fun HomeScreen(
    products: List<Product>?, offline: Boolean, state: LazyListState, onCategory: (String) -> Unit, onShop: () -> Unit,
    onQuote: () -> Unit, onTarget: (String) -> Unit, onRetry: () -> Unit,
) {
    val seasons = liveSeasons(products)
    val featured = products?.filter { it.featured }?.take(10)
    LazyColumn(Modifier.fillMaxSize(), state = state, contentPadding = PaddingValues(bottom = LocalChrome.current.bottom + 32.dp)) {
        item(key = "hero") { Hero(onQuote, onShop) }
        if (offline) item(key = "offline") { OfflineBar(onRetry, Modifier.padding(16.dp, 24.dp, 16.dp, 0.dp)) }
        if (seasons.isNotEmpty()) item(key = "season") { SeasonalSection(seasons, products, onCategory) }
        else {
            val hero = products?.let { all -> listOf("full-scale-retractable-katana", "minecraft-armor-stand", "qr-payment-stand")
                .mapNotNull { slug -> all.firstOrNull { it.slug == slug } } }
            if (!hero.isNullOrEmpty()) item(key = "collage") {
                Column(Modifier.padding(top = 48.dp)) { ProductCarousel(hero) { categoryLabel(it.category) } }
            }
        }
        if (featured == null || featured.isNotEmpty()) item(key = "featured") {
            Column(Modifier.padding(top = 80.dp)) {
                SectionHeader("Featured", "Our most-loved prints right now", "See all", Modifier.padding(horizontal = 16.dp), onShop)
                ProductCarousel(featured) { categoryLabel(it.category) }
            }
        }
        item(key = "collections") {
            Column(Modifier.padding(top = 56.dp)) {
                SectionHeader("Explore Collections", "3D prints organized by category", "View all shop",
                    Modifier.padding(horizontal = 16.dp), onShop)
                CollectionRow(products, onCategory)
            }
        }
        item(key = "band") { CustomOrderBand(onQuote, Modifier.padding(start = 16.dp, end = 16.dp, top = 64.dp)) }
        item(key = "socials") {
            SocialCards({ onTarget("link:$it") }, Modifier.padding(start = 16.dp, end = 16.dp, top = 16.dp))
        }
    }
}

@Composable
private fun Hero(onQuote: () -> Unit, onShop: () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(top = LocalChrome.current.top + 40.dp, start = 16.dp, end = 16.dp)
        .drawBehind {
            val c = Offset(size.width / 2, -12.dp.toPx() + 96.dp.toPx())
            drawCircle(HeadlineGlow, 190.dp.toPx(), c)
        }, horizontalAlignment = Alignment.CenterHorizontally) {
        Text("Custom 3D Prints", fontSize = 36.sp, lineHeight = 39.sp, fontWeight = FontWeight.ExtraBold,
            letterSpacing = Tight, maxLines = 1, softWrap = false)
        Text("Made Different", Modifier.padding(top = 4.dp), style = TextStyle(brush = CD.HeadlineGradient, fontFamily = Geist,
            fontSize = 36.sp, lineHeight = 39.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = Tight))
        Text("Custom parts, prototypes, props and business pieces, designed and printed in-house in Lebanon. Send us your idea or file and we’ll quote it.",
            Modifier.padding(top = 16.dp).widthIn(max = 448.dp), color = CD.w(.7f), fontSize = 14.sp, lineHeight = 22.75.sp,
            textAlign = TextAlign.Center)
        FlowRow(Modifier.padding(top = 32.dp), horizontalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterHorizontally),
            verticalArrangement = Arrangement.spacedBy(14.dp)) {
            PrimaryButton("Get a Quote", onClick = onQuote)
            SecondaryButton("Browse Shop", horizontal = 32.dp, onClick = onShop)
        }
        FlowRow(Modifier.padding(top = 32.dp), horizontalArrangement = Arrangement.spacedBy(20.dp, Alignment.CenterHorizontally),
            verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Perk(Lucide.FileUp, "Send a file, photo or sketch")
            Perk(Lucide.Palette, "Pick your colours")
            Perk(Lucide.Truck, "Delivery across Lebanon")
        }
    }
}

@Composable
private fun Perk(icon: ImageVector, text: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(16.dp), tint = CD.Clay)
        Spacer(Modifier.width(8.dp))
        Text(text, color = CD.w(.6f), fontSize = 12.sp, lineHeight = 16.sp)
    }
}

@Composable
private fun SeasonalSection(seasons: List<Season>, products: List<Product>?, onCategory: (String) -> Unit) {
    var active by rememberSaveable { mutableStateOf(seasons.first().key) }
    val season = seasons.firstOrNull { it.key == active } ?: seasons.first()
    Box(Modifier.fillMaxWidth().padding(top = 56.dp)) {
        AnimatedContent(season, Modifier.padding(top = if (seasons.size > 1) 22.dp else 0.dp),
            transitionSpec = { fadeIn() togetherWith fadeOut() }, label = "season") { s ->
            SeasonDrop(s, products, onCategory)
        }
        if (seasons.size > 1) Row(Modifier.align(Alignment.TopCenter).clip(RoundedCornerShape(50)).background(CD.Panel)
            .border(1.dp, CD.w(.1f), RoundedCornerShape(50)).padding(4.dp)) {
            seasons.forEach { s ->
                val on = s.key == season.key
                Row(Modifier.press({ active = s.key }).clip(RoundedCornerShape(50))
                    .background(if (on) CD.w(.12f) else Color.Transparent).padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(8.dp).graphicsLayer { alpha = if (on) 1f else .5f }.clip(CircleShape).background(s.dot))
                    Spacer(Modifier.width(8.dp))
                    Text(s.tab, color = if (on) Color.White else CD.w(.55f), fontSize = 12.sp, lineHeight = 16.sp,
                        fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

/** The fade at the drop's edges: `mask-image` top/bottom and left/right. */
private fun Modifier.edgeFade() = graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }.drawWithContent {
    drawContent()
    drawRect(Brush.verticalGradient(0f to Color.Transparent, .09f to Color.Black, .88f to Color.Black, 1f to Color.Transparent),
        blendMode = BlendMode.DstIn)
    drawRect(Brush.horizontalGradient(0f to Color.Transparent, .06f to Color.Black, .94f to Color.Black, 1f to Color.Transparent),
        blendMode = BlendMode.DstIn)
}

/** `[mask-image:radial-gradient(closest-side,black_62%,transparent)]` */
private fun Modifier.radialFade() = graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }.drawWithContent {
    drawContent()
    val r = min(size.width, size.height) / 2
    drawRect(Brush.radialGradient(0f to Color.Black, .62f to Color.Black, 1f to Color.Transparent,
        center = Offset(size.width / 2, size.height / 2), radius = r), blendMode = BlendMode.DstIn)
}

@Composable
private fun SeasonDrop(season: Season, products: List<Product>?, onCategory: (String) -> Unit) {
    val actions = LocalShopActions.current
    val inCategory = products?.filter { it.category == season.category }.orEmpty()
    val items = (season.slugs.mapNotNull { slug -> inCategory.firstOrNull { it.slug == slug } } + inCategory)
        .distinctBy { it.id }.take(5)
    val screen = LocalConfiguration.current.screenWidthDp
    val content = screen - 32
    val wordSize = with(LocalDensity.current) { (screen * .21f).dp.toSp() }
    val wordLine = screen * .21f * .8f
    Box(Modifier.fillMaxWidth().edgeFade().background(Color(0xFF0B0B0B))
        .drawBehind {
            val c = Offset(size.width / 2, size.height * .86f)
            drawRect(Brush.radialGradient(listOf(season.glow, Color.Transparent), c, size.width * .55f))
        }) {
        Column(Modifier.fillMaxWidth().padding(top = 48.dp, start = 16.dp, end = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(season.eyebrow.uppercase(Locale.ROOT), color = season.eyebrowColor, fontSize = 11.sp, lineHeight = 16.sp,
                fontWeight = FontWeight.SemiBold, letterSpacing = .35.em, textAlign = TextAlign.Center)
            Box(Modifier.fillMaxWidth().padding(top = 12.dp)) {
                Text(season.word.uppercase(Locale.ROOT), Modifier.fillMaxWidth().wrapContentWidth(unbounded = true),
                    style = TextStyle(brush = Brush.verticalGradient(season.wordColors), fontFamily = Anton, fontSize = wordSize,
                        lineHeight = (wordSize.value * .8f).sp, letterSpacing = .01.em, textAlign = TextAlign.Center),
                    maxLines = 1, softWrap = false)
                Lineup(items, season, content, Modifier.padding(top = (wordLine - screen * .13f).coerceAtLeast(0f).dp)) {
                    actions?.open?.invoke(it)
                }
            }
            Text(season.blurb, Modifier.padding(top = 24.dp).widthIn(max = 576.dp), color = CD.w(.65f), fontSize = 14.sp,
                lineHeight = 22.75.sp, textAlign = TextAlign.Center)
            PrimaryButton(season.cta, Modifier.padding(top = 20.dp, bottom = 64.dp), color = season.button, ink = season.buttonInk) {
                onCategory(season.category)
            }
        }
    }
}

/** Three overlapping pieces on phones: inner-left (44%), centre (64%, on top), inner-right (44%). */
@Composable
private fun Lineup(items: List<Product>, season: Season, contentWidth: Int, modifier: Modifier, onOpen: (Product) -> Unit) {
    if (items.isEmpty()) {
        Box(modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            Bone(Modifier.size((contentWidth * .64f).dp), (contentWidth * .32f).dp)
        }
        return
    }
    // Lineup order is [3, 1, 0, 2, 4]; phones show the middle three.
    val left = items.getOrNull(1)
    val centre = items[0]
    val right = items.getOrNull(2)
    val side = (contentWidth * .44f).dp
    val main = (contentWidth * .64f).dp
    val overlap = (contentWidth * .14f).dp
    Layout(content = {
        if (left != null) LineupPiece(left, season, side, false, onOpen)
        if (right != null) LineupPiece(right, season, side, false, onOpen)
        LineupPiece(centre, season, main, true, onOpen)
    }, modifier = modifier.fillMaxWidth()) { measurables, constraints ->
        val loose = constraints.copy(minWidth = 0, minHeight = 0, maxWidth = androidx.compose.ui.unit.Constraints.Infinity)
        val placeables = measurables.map { it.measure(loose) }
        val c = placeables.last()
        val height = placeables.maxOf { it.height }
        layout(constraints.maxWidth, height) {
            val cx = (constraints.maxWidth - c.width) / 2
            var i = 0
            if (left != null) { val p = placeables[i++]; p.place(cx - p.width + overlap.roundToPx(), height - p.height) }
            if (right != null) { val p = placeables[i++]; p.place(cx + c.width - overlap.roundToPx(), height - p.height) }
            c.place(cx, height - c.height)
        }
    }
}

@Composable
private fun LineupPiece(product: Product, season: Season, size: androidx.compose.ui.unit.Dp, centre: Boolean, onOpen: (Product) -> Unit) {
    val flicker = if (season.key != "christmas" && product.slug.contains("lantern")) {
        rememberInfiniteTransition(label = "lantern").animateFloat(.85f, .85f, infiniteRepeatable(keyframes {
            durationMillis = 3200; .85f at 0; .55f at 256; .95f at 320; .75f at 1344; 1f at 1408; .7f at 2240; .85f at 3200
        }), label = "flicker").value
    } else null
    Column(Modifier.width(size).press({ onOpen(product) }, scale = .97f), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(size)) {
            if (centre && season.centreGlow != null) Box(Modifier.matchParentSize().padding(size * .08f)
                .background(Brush.radialGradient(listOf(season.centreGlow, Color.Transparent))))
            Photo(product.photos.firstOrNull(), product.name, Modifier.matchParentSize().radialFade(),
                width = if (centre) 800 else 400, scale = ContentScale.Fit)
            if (flicker != null) Box(Modifier.matchParentSize().padding(size * .22f).graphicsLayer { alpha = flicker }
                .background(Brush.radialGradient(listOf(Color(0x476EFF32), Color.Transparent))))
        }
        if (centre) Column(Modifier.offset(y = -(size * .09f)).fillMaxWidth(.78f), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(product.name, color = CD.w(.7f), fontSize = 10.sp, lineHeight = 13.sp, fontWeight = FontWeight.SemiBold,
                textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(priceLabel(product), Modifier.padding(top = 2.dp), color = season.priceColor, fontSize = 10.sp, lineHeight = 13.sp,
                fontWeight = FontWeight.Medium)
        }
    }
}

@Composable
private fun CollectionRow(products: List<Product>?, onCategory: (String) -> Unit) {
    val width = carouselCardWidth()
    val state = rememberLazyListState()
    LazyRow(state = state, flingBehavior = rememberSnapFlingBehavior(state, SnapPosition.Start),
        contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(14.dp),
        modifier = Modifier.padding(bottom = 8.dp)) {
        items(collections, key = { it.target }) { c ->
            val cover = c.cover?.let { slug ->
                val inCat = products?.filter { it.category == c.target }.orEmpty()
                (inCat.firstOrNull { it.slug == slug } ?: inCat.firstOrNull())
            }
            Column(Modifier.width(width).graphicsLayer { alpha = if (c.comingSoon) .7f else 1f }
                .press({ onCategory(c.target) }, scale = .98f).clip(RoundedCornerShape(16.dp)).background(CD.Card)
                .border(1.dp, CD.w(.1f), RoundedCornerShape(16.dp)).padding(10.dp)) {
                Box(Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(12.dp)).background(Color.Black.copy(alpha = .4f))
                    .border(1.dp, CD.w(.05f), RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) {
                    when {
                        c.icon != null -> {
                            Box(Modifier.matchParentSize().background(Brush.radialGradient(listOf(Color(0x38FF8B64), Color.Transparent))))
                            Icon(c.icon, null, Modifier.size(48.dp), tint = if (c.comingSoon) CD.w(.35f) else CD.Clay)
                        }
                        cover != null -> Photo(cover.photos.firstOrNull(), c.title, Modifier.matchParentSize())
                        else -> Bone(Modifier.matchParentSize(), 0.dp)
                    }
                    if (c.comingSoon) Text("COMING SOON", Modifier.align(Alignment.TopStart).padding(8.dp).clip(RoundedCornerShape(50))
                        .background(Color.Black.copy(alpha = .6f)).border(1.dp, CD.w(.15f), RoundedCornerShape(50))
                        .padding(horizontal = 8.dp, vertical = 2.dp), color = CD.w(.8f), fontSize = 10.sp, lineHeight = 14.sp,
                        fontWeight = FontWeight.Bold, letterSpacing = .25.sp)
                }
                Row(Modifier.padding(top = 10.dp)) {
                    Text(c.title, Modifier.weight(1f), fontSize = 12.sp, lineHeight = 15.sp, fontWeight = FontWeight.SemiBold)
                    Text("→", color = CD.w(.4f), fontSize = 12.sp, lineHeight = 15.sp)
                }
                Text(c.desc, Modifier.padding(top = 2.dp).heightIn(min = 28.dp), color = CD.w(.5f), fontSize = 11.sp, lineHeight = 14.sp,
                    maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

@Composable
internal fun OfflineBar(onRetry: () -> Unit, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(CD.w(.04f)).border(1.dp, CD.w(.1f), RoundedCornerShape(16.dp))
        .padding(start = 16.dp, end = 8.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Text("You’re offline. Showing the last loaded shop.", Modifier.weight(1f), color = CD.w(.6f), fontSize = 13.sp)
        Text("Retry", Modifier.press(onRetry).padding(8.dp), color = CD.Clay, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
    }
}
