package com.creativedimensionslb.shop

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.snapping.SnapPosition
import androidx.compose.foundation.gestures.snapping.rememberSnapFlingBehavior
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import java.util.Locale

/** Everything a card needs to talk back to the app. */
internal class ShopActions(
    val open: (Product) -> Unit,
    val quickAdd: (Product) -> Boolean,
    val toggleLike: (Product) -> Unit,
    val isLiked: (Product) -> Boolean,
)

internal val LocalShopActions = staticCompositionLocalOf<ShopActions?> { null }

internal fun priceLabel(p: Product) = (if (p.options.isNotEmpty()) "From " else "") + usdShort(p.startingPrice)

/** `$8`, `$6.50` like the site (no `.00`). */
internal fun usdShort(cents: Long): String =
    if (cents % 100 == 0L) "$${cents / 100}" else String.format(Locale.US, "$%.2f", cents / 100.0)

internal fun Product.needsChoice() = colours.isNotEmpty() || options.isNotEmpty() || personalization?.required == true

@Composable
private fun CardActions(product: Product, modifier: Modifier) {
    val actions = LocalShopActions.current ?: return
    var added by remember { mutableStateOf(false) }
    LaunchedEffect(added) { if (added) { delay(1400); added = false } }
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        PhotoChip(Lucide.Heart, "Like ${product.name}", actions.isLiked(product)) { actions.toggleLike(product) }
        PhotoChip(if (added) Lucide.Check else Lucide.Cart,
            if (product.needsChoice()) "Choose options for ${product.name}" else "Add ${product.name} to cart", added) {
            if (product.needsChoice()) actions.open(product) else if (actions.quickAdd(product)) added = true
        }
    }
}

/** The website's ProductCard (home Featured, category grids, "More like this"). */
@Composable
internal fun ProductCard(product: Product, label: String?, modifier: Modifier = Modifier) {
    val actions = LocalShopActions.current
    Column(modifier.shadow(6.dp, RoundedCornerShape(16.dp), ambientColor = Color.Black, spotColor = Color.Black)
        .press({ actions?.open?.invoke(product) }, scale = .98f).clip(RoundedCornerShape(16.dp)).background(CD.Card)
        .border(1.dp, CD.w(.1f), RoundedCornerShape(16.dp)).padding(10.dp)) {
        CardPhoto(product)
        Column(Modifier.padding(top = 10.dp)) {
            if (!label.isNullOrBlank()) Text(label.uppercase(Locale.ROOT), color = CD.w(.4f), fontSize = 10.sp, lineHeight = 14.sp,
                fontWeight = FontWeight.Medium, letterSpacing = .5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(product.name, Modifier.padding(top = 2.dp).heightIn(min = 30.dp), fontSize = 12.sp, lineHeight = 15.sp,
                fontWeight = FontWeight.SemiBold, maxLines = 2, minLines = 2, overflow = TextOverflow.Ellipsis)
            Text(priceLabel(product), Modifier.padding(top = 6.dp), color = CD.Clay, fontSize = 12.sp, lineHeight = 16.sp,
                fontWeight = FontWeight.Bold)
        }
    }
}

/** The shop grid card: one-line name and "Category · Sub". */
@Composable
internal fun ShopCard(product: Product, modifier: Modifier = Modifier) {
    val actions = LocalShopActions.current
    Column(modifier.shadow(6.dp, RoundedCornerShape(16.dp), ambientColor = Color.Black, spotColor = Color.Black)
        .press({ actions?.open?.invoke(product) }, scale = .98f).clip(RoundedCornerShape(16.dp)).background(CD.Card)
        .border(1.dp, CD.w(.1f), RoundedCornerShape(16.dp)).padding(10.dp)) {
        CardPhoto(product)
        Text(product.name, Modifier.padding(top = 10.dp), fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.SemiBold,
            maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(listOf(categoryLabel(product.category), subLabel(product.subCategory)).filter { it.isNotBlank() }.joinToString(" · "),
            Modifier.padding(top = 2.dp), color = CD.w(.4f), fontSize = 11.sp, lineHeight = 14.sp, maxLines = 1,
            overflow = TextOverflow.Ellipsis)
        Text(priceLabel(product), Modifier.padding(top = 6.dp), color = CD.Clay, fontSize = 12.sp, lineHeight = 16.sp,
            fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun CardPhoto(product: Product) {
    Box(Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(12.dp)).background(Color.Black.copy(alpha = .4f))
        .border(1.dp, CD.w(.05f), RoundedCornerShape(12.dp))) {
        Photo(product.photos.firstOrNull(), product.name, Modifier.matchParentSize())
        if (product.isNew) NewBadge(Modifier.align(Alignment.TopStart).padding(8.dp))
        CardActions(product, Modifier.align(Alignment.BottomEnd).padding(8.dp))
    }
}

@Composable
internal fun CardSkeleton(modifier: Modifier = Modifier) {
    Column(modifier.clip(RoundedCornerShape(16.dp)).background(CD.Card).border(1.dp, CD.w(.1f), RoundedCornerShape(16.dp))
        .padding(10.dp)) {
        Bone(Modifier.fillMaxWidth().aspectRatio(1f))
        Bone(Modifier.padding(top = 12.dp).fillMaxWidth(.33f).height(10.dp))
        Bone(Modifier.padding(top = 8.dp).fillMaxWidth(.8f).height(14.dp))
        Bone(Modifier.padding(top = 12.dp).fillMaxWidth(.25f).height(14.dp))
    }
}

/** Card width on phones: `w-[42%]` of the content width. */
@Composable
internal fun carouselCardWidth(): Dp = ((LocalConfiguration.current.screenWidthDp - 32) * .42f).dp

/** Horizontal, snapping product row (FeaturedCarousel). */
@Composable
internal fun ProductCarousel(products: List<Product>?, label: (Product) -> String?) {
    val width = carouselCardWidth()
    val state = rememberLazyListState()
    LazyRow(state = state, flingBehavior = rememberSnapFlingBehavior(state, SnapPosition.Start),
        contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(14.dp),
        modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)) {
        if (products == null) items(4) { CardSkeleton(Modifier.width(width)) }
        else items(products, key = { it.id }) { ProductCard(it, label(it), Modifier.width(width)) }
    }
}

internal val CategoryLabels = mapOf(
    "christmas" to "Christmas", "halloween" to "Halloween", "keychains" to "Keychains", "accessories" to "Accessories",
    "fanboys" to "Fanboys", "desk-add-ons" to "Desk Add-Ons", "tools" to "Tools", "new-arrivals" to "New Arrivals",
)

internal fun categoryLabel(value: String) = CategoryLabels[value] ?: value.replace('-', ' ')
    .replaceFirstChar { it.titlecase(Locale.ROOT) }

internal fun subLabel(value: String) = value.replace('-', ' ').replace('_', ' ').split(' ')
    .joinToString(" ") { it.replaceFirstChar { c -> c.titlecase(Locale.ROOT) } }.trim()

/** Radial glow used behind headlines (`bg-[#FF8B64]/12 blur-3xl`). */
internal val HeadlineGlow = Brush.radialGradient(listOf(Color(0x24FF8B64), Color.Transparent))
