@file:OptIn(ExperimentalMaterial3Api::class)

package com.creativedimensionslb.shop

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.layout
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

internal val ShopTabs = listOf("all" to "All Prints", "christmas" to "Christmas", "halloween" to "Halloween",
    "keychains" to "Keychains", "desk-add-ons" to "Desk Add-Ons", "accessories" to "Accessories",
    "fanboys" to "Fanboys & Gaming", "tools" to "Tools", "new-arrivals" to "New Arrivals")

private val sorts = listOf("default" to "Sort: Featured", "price-asc" to "Price: Low to High", "price-desc" to "Price: High to Low")

internal val CategoryIntros = mapOf(
    "christmas" to "Christmas trees, ornaments, nativity scenes, figurines and personalised gifts for your festive display.",
    "halloween" to "Ghost bowls, skulls, bats and colourful coffin lanterns for your spooky display.",
    "keychains" to "Car fronts, logos and small fun pieces, printed to order.",
    "accessories" to "Lighter covers and pocket gear, printed to order.",
    "desk-add-ons" to "Holders and stands for your desk, counter or shop.",
    "fanboys" to "Figurines and props from the games and shows you love.",
    "new-arrivals" to "The latest prints from every category.",
    "tools" to "Maker gear and utilities.",
)

/** Lets a full-width row (carousels) escape the grid's side padding, like `-mx-4`. */
internal fun Modifier.bleed(h: Dp) = layout { m, c ->
    val px = h.roundToPx()
    val p = m.measure(c.copy(minWidth = c.maxWidth + 2 * px, maxWidth = c.maxWidth + 2 * px))
    layout(c.maxWidth, p.height) { p.place(-px, 0) }
}

private fun LazyGridScope.full(key: String, content: @Composable () -> Unit) =
    item(key = key, span = { GridItemSpan(maxLineSpan) }) { content() }

internal fun matches(p: Product, category: String) =
    category == "all" || p.category == category || (category == "new-arrivals" && p.isNew)

@Composable
internal fun ShopScreen(
    products: List<Product>?, offline: Boolean, state: LazyGridState, initialQuery: String, trackSearch: Boolean,
    onQuote: () -> Unit, onTarget: (String) -> Unit, onRetry: () -> Unit,
) {
    var category by rememberSaveable { mutableStateOf("all") }
    var sub by rememberSaveable { mutableStateOf("all") }
    var sort by rememberSaveable { mutableStateOf("default") }
    var search by rememberSaveable { mutableStateOf(initialQuery) }
    var lastTrackedQuery by rememberSaveable { mutableStateOf("") }
    var filters by remember { mutableStateOf(false) }
    val subs = remember(products, category) {
        if (category == "all") emptyList() else products.orEmpty().filter { matches(it, category) }
            .map { it.subCategory }.filter { it.isNotBlank() }.distinct().sorted()
    }
    val shown = remember(products, category, sub, sort, search) {
        val words = search.trim().lowercase().split(Regex("\\s+")).filter { it.isNotBlank() }
        val list = products.orEmpty().filter { p ->
            matches(p, category) && (sub == "all" || p.subCategory == sub) && words.all { w ->
                listOf(p.name, p.description, p.category, p.subCategory, p.slug).any { it.lowercase().contains(w) }
            }
        }
        when (sort) {
            "price-asc" -> list.sortedBy { it.startingPrice }
            "price-desc" -> list.sortedByDescending { it.startingPrice }
            else -> list
        }
    }
    val activeFilters = listOf(category != "all", sub != "all", sort != "default", search.isNotBlank()).count { it }
    val signature = products?.filter { it.featured }?.ifEmpty { products.take(6) }
    val query = search.trim()
    val resultCount by rememberUpdatedState(shown.size)
    LaunchedEffect(query, products != null, trackSearch) {
        if (query.isEmpty()) lastTrackedQuery = ""
        if (!trackSearch || products == null || query.isEmpty() || query == lastTrackedQuery || '@' in query) return@LaunchedEffect
        delay(650L)
        Analytics.event("search", "query" to query.take(120), "results" to resultCount, path = "/app/shop")
        lastTrackedQuery = query
    }

    Box(Modifier.fillMaxSize()) {
        LazyVerticalGrid(GridCells.Fixed(2), Modifier.fillMaxSize(), state,
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = LocalChrome.current.bottom + 24.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            full("head") {
                Column(Modifier.padding(top = LocalChrome.current.top + 8.dp, bottom = 28.dp).drawBehind {
                    drawCircle(HeadlineGlow, 180.dp.toPx(), Offset(size.width / 2, 48.dp.toPx()))
                }) {
                    Row {
                        Text("Shop ", fontSize = 30.sp, lineHeight = 34.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = Tight)
                        Text("All", style = TextStyle(brush = CD.HeadlineGradient, fontFamily = Geist, fontSize = 30.sp,
                            lineHeight = 34.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = Tight))
                    }
                    Text("Ready-made prints you can order today, or send us your own idea and we’ll make it.",
                        Modifier.padding(top = 12.dp), color = CD.w(.7f), fontSize = 14.sp, lineHeight = 22.75.sp)
                    PrimaryButton("Custom Request", Modifier.padding(top = 24.dp), onClick = onQuote)
                }
            }
            if (offline) full("offline") { OfflineBar(onRetry, Modifier.padding(bottom = 16.dp)) }
            full("signature") {
                Column(Modifier.bleed(16.dp)) {
                    SectionHeader("Signature Prints", "Handpicked signature models and community favorites", "Browse all",
                        Modifier.padding(horizontal = 16.dp))
                    ProductCarousel(signature) { categoryLabel(it.category) }
                }
            }
            full("all-head") {
                Column(Modifier.padding(top = 72.dp)) {
                    Text("All Products", fontSize = 20.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold, letterSpacing = Tight)
                    LazyRow(Modifier.bleed(16.dp).padding(top = 16.dp), contentPadding = PaddingValues(horizontal = 16.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(ShopTabs, key = { it.first }) { (id, label) ->
                            Pill(label, category == id, strong = true) { category = id; sub = "all" }
                        }
                    }
                    Row(Modifier.padding(top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                        SearchField(search, { search = it }, Modifier.weight(1f))
                        Spacer(Modifier.width(10.dp))
                        Box {
                            Box(Modifier.size(46.dp).press({ filters = true }, scale = .92f).clip(RoundedCornerShape(12.dp))
                                .background(Color(0xCC141417)).border(1.dp, CD.w(.1f), RoundedCornerShape(12.dp)),
                                contentAlignment = Alignment.Center) { Icon(Lucide.Filter, "Filters", Modifier.size(18.dp), tint = Color.White) }
                            if (activeFilters > 0) Text("$activeFilters", Modifier.align(Alignment.TopEnd).offset(4.dp, (-4).dp).size(18.dp)
                                .clip(CircleShape).background(CD.Clay), color = Color.Black, fontSize = 10.sp, lineHeight = 18.sp,
                                fontWeight = FontWeight.Bold, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                        }
                    }
                    Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        if (subs.isNotEmpty()) Select(if (sub == "all") "All types" else subLabel(sub),
                            listOf("all" to "All types") + subs.map { it to subLabel(it) }) { sub = it }
                        Select(sorts.first { it.first == sort }.second, sorts) { sort = it }
                        if (activeFilters > 0) Text("Reset", Modifier.press({ category = "all"; sub = "all"; sort = "default"; search = "" })
                            .padding(6.dp), color = CD.Clay, fontSize = 12.sp)
                    }
                    Spacer(Modifier.height(4.dp))
                }
            }
            if (products == null) items(6, key = { "s$it" }) { CardSkeleton() }
            else if (shown.isEmpty()) full("empty") {
                EmptyCard("No prints match that", "Try another search or category.", "Clear filters") {
                    category = "all"; sub = "all"; search = ""
                }
            }
            else items(shown, key = { it.id }) { ShopCard(it) }
            full("custom") {
                Row(Modifier.fillMaxWidth().padding(top = 28.dp), horizontalArrangement = Arrangement.Center) {
                    Text("Want something specific? Hit ", color = CD.w(.5f), fontSize = 14.sp)
                    Text("Custom Request", Modifier.press(onQuote), color = CD.w(.8f), fontSize = 14.sp)
                }
            }
        }
    }

    if (filters) {
        val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet({ filters = false }, sheetState = sheet, containerColor = CD.FilterSheet,
            shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp), scrimColor = Color.Black.copy(alpha = .6f),
            dragHandle = { Box(Modifier.padding(top = 20.dp, bottom = 20.dp).size(40.dp, 4.dp).clip(CircleShape).background(CD.w(.2f))) }) {
            Column(Modifier.padding(start = 20.dp, end = 20.dp, bottom = 40.dp).navigationBarsPadding()) {
                Row(Modifier.fillMaxWidth().padding(bottom = 16.dp)) {
                    Text("Filter & Search", Modifier.weight(1f), fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    if (activeFilters > 0) Text("Reset all", Modifier.press({ category = "all"; sub = "all"; sort = "default"; search = "" }),
                        color = CD.Clay, fontSize = 12.sp)
                }
                SheetLabel("Category")
                SheetSelect(ShopTabs.first { it.first == category }.second, ShopTabs) { category = it; sub = "all" }
                if (subs.isNotEmpty()) {
                    SheetLabel("Subcategory", Modifier.padding(top = 14.dp))
                    SheetSelect(if (sub == "all") "All" else subLabel(sub), listOf("all" to "All") + subs.map { it to subLabel(it) }) { sub = it }
                }
                SheetLabel("Sort By", Modifier.padding(top = 14.dp))
                SheetSelect(sorts.first { it.first == sort }.second.removePrefix("Sort: "),
                    sorts.map { it.first to it.second.removePrefix("Sort: ") }) { sort = it }
                PrimaryButton("Show Results", Modifier.fillMaxWidth().padding(top = 16.dp), radius = 12.dp) { filters = false }
            }
        }
    }
}

@Composable
private fun SheetLabel(text: String, modifier: Modifier = Modifier) =
    Text(text.uppercase(), modifier.padding(bottom = 6.dp), color = CD.w(.5f), fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
        letterSpacing = .6.sp)

@Composable
private fun SheetSelect(value: String, options: List<Pair<String, String>>, onPick: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        Row(Modifier.fillMaxWidth().press({ open = true }, scale = .99f).clip(RoundedCornerShape(12.dp)).background(Color(0xFF1C1A18))
            .border(1.dp, CD.w(.15f), RoundedCornerShape(12.dp)).padding(horizontal = 14.dp, vertical = 11.dp),
            verticalAlignment = Alignment.CenterVertically) {
            Text(value, Modifier.weight(1f), fontSize = 14.sp)
            Icon(Lucide.ChevronDown, null, Modifier.size(16.dp), tint = CD.w(.5f))
        }
        DarkMenu(open, { open = false }, options) { onPick(it); open = false }
    }
}

@Composable
private fun Select(value: String, options: List<Pair<String, String>>, onPick: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        Row(Modifier.press({ open = true }).clip(RoundedCornerShape(12.dp)).background(Color(0xCC141417))
            .border(1.dp, CD.w(.1f), RoundedCornerShape(12.dp)).padding(start = 14.dp, end = 10.dp, top = 10.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically) {
            Text(value, color = CD.w(.8f), fontSize = 14.sp, fontWeight = FontWeight.Medium, maxLines = 1)
            Spacer(Modifier.width(8.dp))
            Icon(Lucide.ArrowUpDown, null, Modifier.size(14.dp), tint = CD.w(.4f))
        }
        DarkMenu(open, { open = false }, options) { onPick(it); open = false }
    }
}

@Composable
private fun DarkMenu(open: Boolean, onDismiss: () -> Unit, options: List<Pair<String, String>>, onPick: (String) -> Unit) {
    DropdownMenu(open, onDismiss, containerColor = Color(0xFF141417), shape = RoundedCornerShape(16.dp),
        border = androidx.compose.foundation.BorderStroke(1.dp, CD.w(.1f))) {
        options.forEach { (id, label) ->
            DropdownMenuItem(text = { Text(label, fontSize = 14.sp, color = CD.w(.9f)) }, onClick = { onPick(id) })
        }
    }
}

@Composable
internal fun SearchField(value: String, onValue: (String) -> Unit, modifier: Modifier = Modifier,
    placeholder: String = "Search by title, car, anime, keyword…") {
    var focused by remember { mutableStateOf(false) }
    Row(modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Color(0xCC141417))
        .border(1.dp, if (focused) CD.Clay.copy(alpha = .6f) else CD.w(.1f), RoundedCornerShape(12.dp))
        .padding(horizontal = 14.dp, vertical = 11.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(Lucide.Search, null, Modifier.size(16.dp), tint = CD.w(.4f))
        Spacer(Modifier.width(10.dp))
        Box(Modifier.weight(1f)) {
            if (value.isEmpty()) Text(placeholder, color = CD.w(.4f), fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            BasicTextField(value, { onValue(it.take(80)) },
                Modifier.fillMaxWidth().onFocus { focused = it }, singleLine = true,
                textStyle = TextStyle(color = Color.White, fontSize = 16.sp, fontFamily = Geist), cursorBrush = SolidColor(CD.Clay))
        }
        if (value.isNotEmpty()) Icon(Lucide.Close, "Clear search", Modifier.size(18.dp).press({ onValue("") }).padding(2.dp),
            tint = CD.w(.4f))
    }
}

internal fun Modifier.onFocus(onChange: (Boolean) -> Unit) = onFocusChanged { onChange(it.isFocused) }

@Composable
internal fun EmptyCard(title: String, text: String, action: String?, modifier: Modifier = Modifier, onAction: () -> Unit = {}) {
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(CD.w(.02f))
        .dashedBorder().padding(horizontal = 24.dp, vertical = 48.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(title, fontSize = 18.sp, lineHeight = 28.sp, fontWeight = FontWeight.SemiBold,
            textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        Text(text, Modifier.padding(top = 4.dp), color = CD.w(.55f), fontSize = 14.sp,
            textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        if (action != null) SecondaryButton(action, Modifier.padding(top = 20.dp), fill = CD.w(.05f), vertical = 10.dp,
            onClick = onAction)
    }
}

internal fun Modifier.dashedBorder() = drawBehind {
    val stroke = androidx.compose.ui.graphics.drawscope.Stroke(1.dp.toPx(),
        pathEffect = androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 4.dp.toPx())))
    drawRoundRect(CD.w(.15f), style = stroke, cornerRadius = androidx.compose.ui.geometry.CornerRadius(24.dp.toPx()))
}

/** A category page (CategoryPage.tsx): breadcrumb, title, intro, type chips and a product grid. */
@Composable
internal fun CategoryScreen(
    category: String, title: String, intro: String, products: List<Product>?, state: LazyGridState,
    onShop: () -> Unit, onQuote: () -> Unit, onTarget: (String) -> Unit,
    select: (Product) -> Boolean = { matches(it, category) }, labelByCategory: Boolean = category == "new-arrivals",
    emptyTitle: String = "Nothing here yet", emptyText: String = "New prints land here first. Check back soon.",
) {
    val items = products?.filter(select)
    val group: (Product) -> String = { if (labelByCategory) it.category else it.subCategory }
    val groups = items.orEmpty().map(group).filter { it.isNotBlank() }.distinct()
    val labelFor: (String) -> String = { if (labelByCategory) categoryLabel(it) else subLabel(it) }
    var active by rememberSaveable(category) { mutableStateOf<String?>(null) }
    val shown = items?.filter { active == null || group(it) == active }
    LazyVerticalGrid(GridCells.Fixed(2), Modifier.fillMaxSize(), state,
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = LocalChrome.current.bottom + 24.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        full("head") {
            Column(Modifier.padding(top = LocalChrome.current.top + 4.dp, bottom = 10.dp)) {
                Text(title, fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.ExtraBold,
                    letterSpacing = Tight)
                Text(intro, Modifier.padding(top = 8.dp), color = CD.w(.6f), fontSize = 14.sp, lineHeight = 20.sp)
                if (groups.size > 1) LazyRow(Modifier.bleed(16.dp).padding(top = 24.dp), contentPadding = PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    item { Pill("All", active == null) { active = null } }
                    items(groups) { g -> Pill(labelFor(g), active == g) { active = g } }
                }
            }
        }
        when {
            shown == null -> items(6, key = { "s$it" }) { CardSkeleton() }
            shown.isEmpty() -> full("empty") { EmptyCard(emptyTitle, emptyText, "Browse the shop", onAction = onShop) }
            else -> items(shown, key = { it.id }) { p ->
                ProductCard(p, if (groups.size > 1) labelFor(group(p)) else null)
            }
        }
        if (category != "favourites") full("band") { CustomOrderBand(onQuote, Modifier.padding(top = 42.dp)) }
    }
}

@Composable
internal fun Breadcrumb(path: List<Pair<String, () -> Unit>>, current: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        path.forEach { (label, go) ->
            Text(label, Modifier.press(go), color = CD.w(.45f), fontSize = 12.sp)
            Icon(Lucide.ChevronRight, null, Modifier.padding(horizontal = 6.dp).size(14.dp), tint = CD.w(.45f))
        }
        Text(current, color = CD.w(.75f), fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}
