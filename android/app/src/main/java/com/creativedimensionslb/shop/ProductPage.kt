package com.creativedimensionslb.shop

import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.launch
import java.util.Locale

private fun parseHex(hex: String): Color? = runCatching { Color(android.graphics.Color.parseColor(hex.trim())) }.getOrNull()

internal fun productPathSlug(slug: String) = slug.lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]+"), "-").trim('-')

internal fun productUrl(p: Product) = "$SHOP_ORIGIN/shop/${p.category}/${productPathSlug(p.slug)}"

@Composable
internal fun ProductScreen(
    product: Product, products: List<Product>, state: LazyListState, liked: Boolean,
    onLike: () -> Unit, onAdd: (CartLine) -> Boolean, onQuote: (String) -> Unit, onShop: () -> Unit,
    onCategory: (String) -> Unit, onTarget: (String) -> Unit,
) {
    val context = LocalContext.current
    var colour by rememberSaveable(product.id) { mutableStateOf<String?>(null) }
    var option by rememberSaveable(product.id) { mutableStateOf<String?>(null) }
    var name by rememberSaveable(product.id) { mutableStateOf("") }
    var tried by rememberSaveable(product.id) { mutableStateOf(false) }
    var lightbox by rememberSaveable(product.id) { mutableStateOf<Int?>(null) }
    val photos = remember(product) { (product.photos + product.colours.flatMap { it.photos }).distinct() }
    val pager = rememberPagerState { photos.size.coerceAtLeast(1) }
    val scope = rememberCoroutineScope()
    val selColour = product.colours.firstOrNull { it.label == colour }
    val selOption = product.options.firstOrNull { it.label == option }
    val personal = product.personalization
    val missingColour = product.colours.isNotEmpty() && selColour == null
    val missingOption = product.options.isNotEmpty() && selOption == null
    val missingName = personal?.required == true && name.isBlank()
    val categoryName = categoryLabel(product.category)
    val similar = remember(product, products) {
        val others = products.filter { it.category == product.category && it.id != product.id }
        val same = if (product.subCategory.isNotBlank()) others.filter { it.subCategory == product.subCategory } else emptyList()
        (same + others).distinctBy { it.id }.take(10)
    }

    fun add(): Boolean {
        tried = true
        if (missingColour || missingOption || missingName) return false
        val photo = selColour?.photos?.firstOrNull() ?: photos.getOrNull(pager.currentPage) ?: photos.firstOrNull()
        return onAdd(CartLine(product.id, product.name, photo, colour.orEmpty(), option.orEmpty(), name.trim(),
            selOption?.cents ?: product.cents, 1))
    }

    val chrome = LocalChrome.current
    var barAdded by remember { mutableStateOf(false) }
    LaunchedEffect(barAdded) { if (barAdded) { kotlinx.coroutines.delay(1600); barAdded = false } }
    Box(Modifier.fillMaxSize()) {
    LazyColumn(Modifier.fillMaxSize(), state, contentPadding = PaddingValues(top = chrome.top, bottom = chrome.bottom + 16.dp)) {
        item(key = "gallery") {
            Box(Modifier.padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 16.dp).fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(24.dp))
                .background(Color.Black.copy(alpha = .4f)).border(1.dp, CD.w(.1f), RoundedCornerShape(24.dp))) {
                HorizontalPager(pager, Modifier.matchParentSize(), key = { it }) { page ->
                    Photo(photos.getOrNull(page), "${product.name} photo ${page + 1}", Modifier.fillMaxSize()
                        .press({ lightbox = page }, scale = 1f), width = 800)
                }
                Box(Modifier.align(Alignment.TopEnd).padding(12.dp).size(36.dp).press({ lightbox = pager.currentPage }, scale = .9f)
                    .clip(CircleShape).background(CD.Bg.copy(alpha = .7f)).border(1.dp, CD.w(.15f), CircleShape),
                    contentAlignment = Alignment.Center) {
                    Icon(Lucide.Expand, "View full screen", Modifier.size(16.dp), tint = CD.w(.9f))
                }
                if (photos.size > 1) Row(Modifier.align(Alignment.BottomCenter).padding(bottom = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    photos.indices.forEach { i ->
                        val on = i == pager.currentPage
                        val w by animateDpAsState(if (on) 20.dp else 6.dp, label = "dot")
                        Box(Modifier.size(w, 6.dp).clip(CircleShape).background(if (on) Color.White else CD.w(.4f)))
                    }
                }
            }
        }
        item(key = "info") {
            Column(Modifier.padding(horizontal = 16.dp).padding(top = 8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(categoryName.uppercase(Locale.ROOT), color = CD.w(.45f), fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
                        letterSpacing = .6.sp)
                    if (product.isNew) NewBadge(Modifier.padding(start = 8.dp))
                }
                Text(product.name, Modifier.padding(top = 8.dp), fontSize = 30.sp, lineHeight = 33.sp, fontWeight = FontWeight.ExtraBold,
                    letterSpacing = Tight)
                Row(Modifier.fillMaxWidth().padding(top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text((if (missingOption && product.options.isNotEmpty()) "From " else "") + usdShort(selOption?.cents ?: product.startingPrice),
                        Modifier.weight(1f), color = CD.Clay, fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.Bold)
                    SquareIconButton(Lucide.Heart, if (liked) "Unlike" else "Like", active = liked, onClick = onLike)
                    Spacer(Modifier.width(8.dp))
                    SquareIconButton(Lucide.Share, "Share") {
                        val code = Analytics.shareCode()
                        val url = productUrl(product)
                        context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain")
                            .putExtra(Intent.EXTRA_SUBJECT, product.name).putExtra(Intent.EXTRA_TEXT, "$url?s=$code"), null))
                        Analytics.event("share_created", "code" to code, "path" to url.removePrefix(SHOP_ORIGIN), "channel" to "native",
                            productSlug = product.slug, category = product.category)
                    }
                }
                if (product.options.isNotEmpty()) {
                    ChoiceLabel("Option", selOption?.label, "Choose an option", tried && missingOption)
                    FlowRowCompat {
                        product.options.forEach { o ->
                            val on = o.label == option
                            Row(Modifier.press({
                                if (option != o.label) Analytics.event("option_select", "slug" to product.slug, "option" to "option",
                                    "value" to o.label, productSlug = product.slug, category = product.category)
                                option = o.label
                            }).clip(RoundedCornerShape(12.dp))
                                .background(if (on) CD.Clay.copy(alpha = .1f) else CD.w(.04f))
                                .border(1.dp, if (on) CD.Clay else CD.w(.15f), RoundedCornerShape(12.dp))
                                .padding(horizontal = 14.dp, vertical = 8.dp)) {
                                Text(o.label, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                Text(usdShort(o.cents), Modifier.padding(start = 8.dp), color = if (on) CD.Clay else CD.w(.5f), fontSize = 14.sp)
                            }
                        }
                    }
                }
                if (product.colours.isNotEmpty()) {
                    ChoiceLabel("Colour", selColour?.label, "Choose a colour", tried && missingColour)
                    FlowRowCompat(spacing = 10) {
                        product.colours.forEach { c -> Swatch(c, c.label == colour) {
                            if (colour != c.label) Analytics.event("option_select", "slug" to product.slug, "option" to "colour",
                                "value" to c.label, productSlug = product.slug, category = product.category)
                            colour = c.label
                            val index = c.photos.firstOrNull()?.let(photos::indexOf) ?: -1
                            if (index >= 0) scope.launch { pager.animateScrollToPage(index) }
                        } }
                    }
                }
                if (personal != null) NameField(personal, name, tried && missingName) { name = it }
                if (product.description.isNotBlank()) Text(product.description, Modifier.padding(top = 20.dp), color = CD.w(.7f),
                    fontSize = 14.sp, lineHeight = 22.75.sp)
                SecondaryButton("Want it custom? Get a quote", Modifier.fillMaxWidth().padding(top = 24.dp), fill = CD.w(.04f),
                    textColor = CD.w(.9f)) { onQuote(product.name) }
                Row(Modifier.padding(top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Lucide.Truck, null, Modifier.size(16.dp), tint = CD.Clay)
                    Spacer(Modifier.width(8.dp))
                    Text("Delivery across Lebanon or pickup", color = CD.w(.55f), fontSize = 14.sp)
                }
            }
        }
        if (similar.isNotEmpty()) item(key = "similar") {
            Column(Modifier.padding(top = 56.dp)) {
                SectionHeader("More like this", null, "All $categoryName", Modifier.padding(horizontal = 16.dp)) {
                    onCategory(product.category)
                }
                ProductCarousel(similar) { null }
            }
        }
    }

    // Sticky purchase bar
    Row(Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(CD.Bg.copy(alpha = .96f))
        .drawBehind { drawLine(CD.w(.08f), Offset.Zero, Offset(size.width, 0f), 1.dp.toPx()) }
        .navigationBarsPadding().padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.padding(end = 16.dp)) {
            Text(if (missingOption) "FROM" else "PRICE", color = CD.w(.45f), fontSize = 11.sp, letterSpacing = .6.sp)
            Text(usdShort(selOption?.cents ?: product.startingPrice), fontSize = 20.sp, lineHeight = 26.sp, fontWeight = FontWeight.ExtraBold)
        }
        PrimaryButton(if (barAdded) "Added" else "Add to cart", Modifier.weight(1f)
            .shadow(10.dp, RoundedCornerShape(16.dp), spotColor = CD.Clay.copy(alpha = .35f)),
            icon = if (barAdded) Lucide.Check else Lucide.Cart) {
            barAdded = add()
            if (!barAdded && (missingColour || missingOption || missingName)) scope.launch { state.animateScrollToItem(1) }
        }
    }
    }

    lightbox?.let { start -> Lightbox(product.name, photos, start) { lightbox = null } }
}

@Composable
private fun ChoiceLabel(title: String, value: String?, prompt: String, error: Boolean) {
    Row(Modifier.padding(top = 20.dp, bottom = 10.dp)) {
        Text("$title: ", color = CD.w(.6f), fontSize = 14.sp)
        Text(value ?: prompt, color = when { value != null -> Color.White; error -> CD.Clay; else -> CD.w(.4f) },
            fontSize = 14.sp, fontWeight = if (value != null) FontWeight.SemiBold else FontWeight.Normal)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun FlowRowCompat(spacing: Int = 8, content: @Composable () -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(spacing.dp), verticalArrangement = Arrangement.spacedBy(spacing.dp)) {
        content()
    }
}

@Composable
private fun Swatch(c: ColourOption, on: Boolean, onClick: () -> Unit) {
    val first = parseHex(c.hex) ?: CD.w(.3f)
    val second = parseHex(c.secondHex)
    val ring by animateColorAsState(if (on) CD.Clay else Color.Transparent, label = "ring")
    Box(Modifier.size(48.dp).clip(CircleShape).border(2.dp, ring, CircleShape).padding(4.dp)) {
        Box(Modifier.fillMaxSize().press(onClick, scale = .9f).clip(CircleShape)
            .background(if (second != null) Brush.linearGradient(0f to first, .5f to first, .5f to second, 1f to second)
                else Brush.linearGradient(listOf(first, first)))
            .border(1.dp, if (on) CD.Clay else CD.w(.25f), CircleShape), contentAlignment = Alignment.Center) {
            if (on) Icon(Lucide.CheckBold, c.label, Modifier.size(16.dp),
                tint = if (second == null && first.luminance() > .6f) CD.Ink else Color.White)
        }
    }
}

@Composable
private fun NameField(p: Personalization, value: String, error: Boolean, onValue: (String) -> Unit) {
    var focused by remember { mutableStateOf(false) }
    Column(Modifier.padding(top = 20.dp)) {
        Text(p.label + if (p.required) "" else " (optional)", color = CD.w(.6f), fontSize = 14.sp)
        Box(Modifier.padding(top = 8.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(CD.w(.04f))
            .border(1.dp, when { focused -> CD.Clay; error -> CD.Clay.copy(alpha = .7f); else -> CD.w(.12f) }, RoundedCornerShape(12.dp))
            .padding(horizontal = 16.dp, vertical = 12.dp)) {
            if (value.isEmpty() && p.example.isNotBlank()) Text(p.example, color = CD.w(.3f), fontSize = 16.sp)
            BasicTextField(value, { onValue(it.take(p.maxLength)) }, Modifier.fillMaxWidth().onFocus { focused = it }, singleLine = true,
                textStyle = TextStyle(color = Color.White, fontSize = 16.sp, fontFamily = Geist), cursorBrush = SolidColor(CD.Clay))
        }
        Row(Modifier.fillMaxWidth().padding(top = 6.dp)) {
            Text(if (error) "Please enter a ${p.label.lowercase(Locale.ROOT)}." else "", Modifier.weight(1f), color = CD.Clay, fontSize = 12.sp)
            Text("${value.length}/${p.maxLength}", color = CD.w(.4f), fontSize = 12.sp)
        }
    }
}

@Composable
private fun Lightbox(name: String, photos: List<String>, start: Int, onClose: () -> Unit) {
    BackHandler(onBack = onClose)
    Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        val pager = rememberPagerState(start) { photos.size }
        val thumbs = rememberLazyListState()
        val scope = rememberCoroutineScope()
        LaunchedEffect(pager.currentPage) { thumbs.animateScrollToItem(pager.currentPage.coerceAtMost((photos.size - 1).coerceAtLeast(0))) }
        Column(Modifier.fillMaxSize().background(Color(0xF20B0B0C)).systemBarsPadding()) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(name, Modifier.weight(1f), color = CD.w(.8f), fontSize = 14.sp, fontWeight = FontWeight.Medium, maxLines = 1,
                    overflow = TextOverflow.Ellipsis)
                Text("${pager.currentPage + 1} / ${photos.size}", Modifier.padding(horizontal = 12.dp).clip(RoundedCornerShape(50))
                    .background(CD.Bg.copy(alpha = .7f)).padding(horizontal = 10.dp, vertical = 4.dp), color = CD.w(.9f), fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold)
                Box(Modifier.size(40.dp).press(onClose, scale = .9f).clip(CircleShape).background(CD.w(.05f))
                    .border(1.dp, CD.w(.15f), CircleShape), contentAlignment = Alignment.Center) {
                    Icon(Lucide.Close, "Close", Modifier.size(18.dp), tint = Color.White)
                }
            }
            HorizontalPager(pager, Modifier.weight(1f).fillMaxWidth()) { page ->
                Photo(photos[page], "$name photo ${page + 1}", Modifier.fillMaxSize().padding(8.dp), width = 1600, scale = ContentScale.Fit)
            }
            if (photos.size > 1) LazyRow(Modifier.fillMaxWidth().padding(vertical = 12.dp), thumbs,
                contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)) {
                itemsIndexed(photos) { i, src ->
                    Box(Modifier.size(56.dp).press({ scope.launch { pager.animateScrollToPage(i) } }).clip(RoundedCornerShape(8.dp))
                        .border(2.dp, if (i == pager.currentPage) CD.Clay else Color.Transparent, RoundedCornerShape(8.dp))) {
                        Photo(src, null, Modifier.matchParentSize(), width = 160)
                    }
                }
            }
        }
    }
}
