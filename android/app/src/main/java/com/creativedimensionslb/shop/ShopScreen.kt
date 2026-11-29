@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)

package com.creativedimensionslb.shop

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.util.Locale

private val Ink = Color(0xFF221C19)
private val Muted = Color(0xFF62544B)
private val Clay = Color(0xFF943A1D)
private val Canvas = Color(0xFFFFF9F3)
private val Paper = Color(0xFFFFFFFF)
private val Tint = Color(0xFFF4E9DF)
private val Outline = Color(0xFFD8C9BF)
private val Tile = RoundedCornerShape(18.dp)
private val shopColors = lightColorScheme(
    primary = Clay, onPrimary = Paper, primaryContainer = Color(0xFFF8DDC9),
    secondaryContainer = Color(0xFFF8DDC9), onSecondaryContainer = Ink,
    inverseSurface = Ink, inverseOnSurface = Canvas, inversePrimary = Color(0xFFF9C5A2),
    onPrimaryContainer = Ink, background = Canvas, onBackground = Ink,
    surface = Paper, onSurface = Ink, surfaceVariant = Tint, onSurfaceVariant = Muted, outline = Outline,
)

@Composable
internal fun CreativeShop(data: ShopData, shortcut: String?, shortcutEvent: Int) {
    var tab by rememberSaveable { mutableStateOf(shortcut ?: "Home") }
    var productId by rememberSaveable { mutableStateOf<String?>(null) }
    var query by rememberSaveable { mutableStateOf("") }
    var category by rememberSaveable { mutableStateOf("") }
    var refresh by remember { mutableIntStateOf(0) }
    var products by remember { mutableStateOf(emptyList<Product>()) }
    var cart by remember { mutableStateOf(data.cartLines()) }
    var loading by remember { mutableStateOf(true) }
    var offline by remember { mutableStateOf(false) }
    val catalogScroll = rememberLazyGridState()
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()

    LaunchedEffect(shortcutEvent) {
        if (shortcutEvent > 0 && shortcut != null) {
            productId = null
            tab = shortcut
        }
    }
    LaunchedEffect(refresh) {
        loading = true
        offline = false
        if (products.isEmpty()) products = data.cachedProducts()
        try {
            products = data.fetchProducts()
        } catch (error: CancellationException) {
            throw error
        } catch (_: Exception) {
            offline = true
        } finally {
            loading = false
        }
    }

    fun updateCart(lines: List<CartLine>) {
        data.saveCart(lines)
        cart = lines
    }

    val product = products.firstOrNull { it.id == productId }
    BackHandler(productId != null || tab != "Home") {
        if (productId != null) productId = null else tab = "Home"
    }
    MaterialTheme(colorScheme = shopColors) {
        Scaffold(
            containerColor = Canvas,
            topBar = {
                TopAppBar(
                    title = {
                        if (productId == null) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                                Image(painterResource(R.drawable.shop_icon), null, Modifier.size(32.dp).clip(CircleShape))
                                Text("Creative Dimensions", fontWeight = FontWeight.Bold, maxLines = 1,
                                    overflow = TextOverflow.Ellipsis)
                            }
                        } else {
                            Text(product?.name ?: "Product", maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    },
                    navigationIcon = {
                        if (productId != null) IconButton(onClick = { productId = null }) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back")
                        }
                    },
                    actions = {
                        if (productId != null) IconButton(onClick = { productId = null; tab = "Cart" }) {
                            CartIcon(cart.sumOf { it.quantity })
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = Canvas),
                )
            },
            bottomBar = {
                if (productId == null) NavigationBar(containerColor = Paper) {
                    NavigationBarItem(tab == "Home", { tab = "Home" }, { Icon(Icons.Default.Home, null) }, label = { Text("Home") })
                    NavigationBarItem(tab == "Shop", { tab = "Shop" }, { Icon(Icons.AutoMirrored.Filled.List, null) }, label = { Text("Shop") })
                    NavigationBarItem(tab == "Cart", { tab = "Cart" }, { CartIcon(cart.sumOf { it.quantity }) }, label = { Text("Cart") })
                }
            },
            snackbarHost = { SnackbarHost(snackbar) },
        ) { padding ->
            val body = Modifier.padding(padding).fillMaxSize().imePadding()
            when {
                product != null -> key(product.id) {
                    ProductDetail(product, body) { selection ->
                        val next = addCartLine(cart, selection)
                        if (next != null) updateCart(next)
                        scope.launch {
                            snackbar.currentSnackbarData?.dismiss()
                            val action = snackbar.showSnackbar(
                                if (next != null) "Added to cart" else "Cart quantity limit reached",
                                actionLabel = if (next != null) "View cart" else null,
                                duration = SnackbarDuration.Short,
                            )
                            if (action == SnackbarResult.ActionPerformed) {
                                productId = null
                                tab = "Cart"
                            }
                        }
                    }
                }
                productId != null && !loading -> StatePanel(
                    body, "Product unavailable", "This product could not be loaded.", "Back to shop",
                ) { productId = null }
                tab == "Cart" && productId == null -> CartScreen(cart, body, { tab = "Shop" }) { index, quantity ->
                    val next = cart.toMutableList()
                    if (quantity <= 0) next.removeAt(index)
                    else next[index] = next[index].copy(quantity = quantity.coerceAtMost(MAX_QUANTITY))
                    updateCart(next)
                }
                products.isEmpty() && loading -> Box(body, contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(Modifier.size(32.dp))
                }
                products.isEmpty() && offline -> StatePanel(
                    body, "Shop unavailable", "Check your connection and try again.", "Try again",
                ) { refresh++ }
                tab == "Home" -> HomeScreen(products, offline, body,
                    onBrowse = { value ->
                        query = ""
                        category = value
                        tab = "Shop"
                        catalogScroll.requestScrollToItem(0)
                    },
                    onProduct = { productId = it.id })
                else -> CatalogScreen(products, query, category, offline, body, catalogScroll,
                    { query = it }, { category = it }, { productId = it.id })
            }
        }
    }
}

@Composable
private fun CartIcon(count: Int) {
    BadgedBox(badge = { if (count > 0) Badge { Text(if (count > 99) "99+" else count.toString()) } }) {
        Icon(Icons.Default.ShoppingCart, "Cart")
    }
}

@Composable
private fun HomeScreen(products: List<Product>, offline: Boolean, modifier: Modifier,
    onBrowse: (String) -> Unit, onProduct: (Product) -> Unit) {
    val featured = products.filter { it.featured }.ifEmpty { products }.take(8)
    val seasonal = products.filter { it.category == "christmas" && it.photos.isNotEmpty() }
    val hero = seasonal.firstOrNull { it.name.contains("reindeer", true) } ?: featured.firstOrNull()
    val collections = products.map { it.category }.distinct()
        .sortedWith(compareBy<String> { it != "christmas" }.thenBy { collectionName(it) })
    LazyColumn(modifier, contentPadding = PaddingValues(horizontal = 18.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp)) {
        if (offline) item { OfflineNotice() }
        item {
            Box(Modifier.fillMaxWidth().heightIn(min = 310.dp).clip(RoundedCornerShape(24.dp)).background(Ink)) {
                AsyncImage(hero?.photos?.firstOrNull(), null, Modifier.matchParentSize(), contentScale = ContentScale.Crop)
                Box(Modifier.matchParentSize().background(Brush.horizontalGradient(
                    listOf(Color(0xEE1F1916), Color(0xBB1F1916), Color(0x1A1F1916)),
                )))
                Column(Modifier.padding(23.dp).widthIn(max = 420.dp).align(Alignment.BottomStart),
                    verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("DESIGNED & PRINTED IN LEBANON", color = Color(0xFFFFC298),
                        fontSize = 11.sp, letterSpacing = 1.4.sp, fontWeight = FontWeight.Bold)
                    Text("Custom 3D prints\nmade different", color = Color.White, fontSize = 33.sp,
                        lineHeight = 37.sp, fontWeight = FontWeight.Bold)
                    Text("Discover prints, gifts and pieces you can make your own.", color = Color(0xFFF5E5DC),
                        modifier = Modifier.widthIn(max = 245.dp))
                    Button(onClick = { onBrowse("") }, colors = ButtonDefaults.buttonColors(
                        containerColor = Color(0xFFF9C5A2), contentColor = Ink,
                    )) { Text("Browse shop", fontWeight = FontWeight.SemiBold) }
                }
            }
        }
        if (collections.isNotEmpty()) item {
            SectionTitle("Collections")
            Spacer(Modifier.height(10.dp))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                items(collections) { name ->
                    val sample = products.firstOrNull { it.category == name && it.photos.isNotEmpty() }
                    Surface(shape = Tile, color = Paper, onClick = { onBrowse(name) }) {
                        Column(Modifier.width(124.dp)) {
                            ProductImage(sample?.photos?.firstOrNull(), null, Modifier.fillMaxWidth().height(86.dp))
                            Text(collectionName(name), Modifier.padding(10.dp), fontWeight = FontWeight.SemiBold,
                                maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }
        if (featured.isNotEmpty()) item {
            SectionTitle("Featured prints")
            Spacer(Modifier.height(10.dp))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                items(featured, key = { it.id }) { product ->
                    ProductCard(product, Modifier.width(158.dp), onProduct)
                }
            }
        }
    }
}

@Composable
private fun CatalogScreen(products: List<Product>, query: String, category: String, offline: Boolean,
    modifier: Modifier, state: androidx.compose.foundation.lazy.grid.LazyGridState,
    onQuery: (String) -> Unit, onCategory: (String) -> Unit, onProduct: (Product) -> Unit) {
    val categories = remember(products) { products.map { it.category }.distinct().sortedBy(::collectionName) }
    val shown = remember(products, query, category) {
        val words = query.trim().split(Regex("\\s+")).filter { it.isNotBlank() }
        products.filter { product ->
            (category.isEmpty() || product.category == category) &&
                words.all { term ->
                    listOf(product.name, product.description, collectionName(product.category),
                        collectionName(product.subCategory)).any { it.contains(term, ignoreCase = true) }
                }
        }
    }
    LazyVerticalGrid(GridCells.Adaptive(145.dp), modifier = modifier, state = state,
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, bottom = 20.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item(span = { GridItemSpan(maxLineSpan) }) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionTitle("Shop")
                OutlinedTextField(
                    query, onQuery, Modifier.fillMaxWidth(), singleLine = true,
                    label = { Text("Search prints") }, leadingIcon = { Icon(Icons.Default.Search, null) },
                    trailingIcon = {
                        if (query.isNotEmpty()) IconButton(onClick = { onQuery("") }) {
                            Icon(Icons.Default.Close, "Clear search")
                        }
                    },
                    shape = Tile,
                )
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                    FilterChip(category.isEmpty(), { onCategory("") }, label = { Text("All prints") })
                    categories.forEach { name ->
                        FilterChip(category == name, { onCategory(name) }, label = { Text(collectionName(name)) })
                    }
                }
                if (offline) OfflineNotice()
                Text("${shown.size} ${if (shown.size == 1) "print" else "prints"}", color = Muted,
                    style = MaterialTheme.typography.labelLarge)
            }
        }
        if (shown.isEmpty()) item(span = { GridItemSpan(maxLineSpan) }) {
            StatePanel(Modifier.fillMaxWidth(), "No matching prints", "Try another search or collection.", "Clear filters") {
                onQuery("")
                onCategory("")
            }
        }
        items(shown, key = { it.id }) { product -> ProductCard(product, Modifier.fillMaxWidth(), onProduct) }
    }
}

@Composable
private fun ProductCard(product: Product, modifier: Modifier, onProduct: (Product) -> Unit) {
    Surface(modifier = modifier, shape = Tile, color = Paper, onClick = { onProduct(product) }) {
        Column {
            ProductImage(product.photos.firstOrNull(), null, Modifier.fillMaxWidth().aspectRatio(1f))
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(collectionName(product.category).uppercase(Locale.ROOT), color = Muted,
                    fontSize = 10.sp, letterSpacing = .8.sp, fontWeight = FontWeight.Medium, maxLines = 1,
                    overflow = TextOverflow.Ellipsis)
                Text(product.name, color = Ink, fontWeight = FontWeight.SemiBold, maxLines = 2,
                    overflow = TextOverflow.Ellipsis, minLines = 2, lineHeight = 18.sp)
                Text((if (product.options.isEmpty()) "" else "From ") + usd(product.startingPrice),
                    color = Clay, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun ProductDetail(product: Product, modifier: Modifier, onAdd: (CartLine) -> Unit) {
    var colour by rememberSaveable { mutableStateOf<String?>(null) }
    var option by rememberSaveable { mutableStateOf<String?>(null) }
    var text by rememberSaveable { mutableStateOf("") }
    var photoIndex by rememberSaveable { mutableIntStateOf(0) }
    var showErrors by rememberSaveable { mutableStateOf(false) }
    val selectedColour = product.colours.firstOrNull { it.label == colour }
    val selectedOption = product.options.firstOrNull { it.label == option }
    val photos = selectedColour?.photos.orEmpty().ifEmpty { product.photos }
    val photo = photos.getOrNull(photoIndex) ?: photos.firstOrNull()
    val personal = product.personalization
    val missingColour = product.colours.isNotEmpty() && selectedColour == null
    val missingOption = product.options.isNotEmpty() && selectedOption == null
    val missingText = personal?.required == true && text.isBlank()
    val price = selectedOption?.cents ?: product.startingPrice

    Column(modifier) {
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(18.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)) {
            item {
                ProductImage(photo, product.name, Modifier.fillMaxWidth().heightIn(max = 420.dp)
                    .aspectRatio(1f).clip(Tile), scale = ContentScale.Fit)
            }
            if (photos.size > 1) item {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    items(photos.size) { index ->
                        ProductImage(photos[index], "Product photo ${index + 1}",
                            Modifier.size(62.dp).clip(RoundedCornerShape(10.dp)).clickable { photoIndex = index }
                                .border(if (index == photoIndex) 2.dp else 0.dp, Clay, RoundedCornerShape(10.dp)))
                    }
                }
            }
            item {
                Text(collectionName(product.category).uppercase(Locale.ROOT), color = Clay, fontSize = 12.sp,
                    fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                SectionTitle(product.name)
            }
            if (product.colours.isNotEmpty()) item {
                Text("Colour", fontWeight = FontWeight.SemiBold)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                    product.colours.forEach { value ->
                        FilterChip(colour == value.label, { colour = value.label; photoIndex = 0 },
                            label = { Text(value.label) }, leadingIcon = { Swatch(value) })
                    }
                }
                if (showErrors && missingColour) Text("Choose a colour.", color = MaterialTheme.colorScheme.error)
            }
            if (product.options.isNotEmpty()) item {
                Text("Options", fontWeight = FontWeight.SemiBold)
                Column {
                    product.options.forEach { value ->
                        Row(Modifier.fillMaxWidth().clickable { option = value.label },
                            verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(option == value.label, onClick = { option = value.label })
                            Text(value.label, Modifier.weight(1f))
                            Text(usd(value.cents), fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
                if (showErrors && missingOption) Text("Choose an option.", color = MaterialTheme.colorScheme.error)
            }
            if (personal != null) item {
                OutlinedTextField(text, { text = it.take(personal.maxLength) }, Modifier.fillMaxWidth(),
                    label = { Text(if (personal.required) personal.label else "${personal.label} (optional)") },
                    placeholder = { if (personal.example.isNotBlank()) Text(personal.example) },
                    isError = showErrors && missingText, singleLine = true, shape = Tile,
                    supportingText = {
                        Text(if (showErrors && missingText) "${personal.label} is required."
                        else "${text.length}/${personal.maxLength}")
                    })
            }
            if (product.description.isNotBlank()) item {
                Text(product.description, color = Muted, style = MaterialTheme.typography.bodyLarge)
            }
        }
        Surface(color = Paper, tonalElevation = 2.dp) {
            Row(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 18.dp, vertical = 11.dp),
                horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Text((if (missingOption) "From " else "") + usd(price), color = Ink, fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.titleLarge)
                Button(modifier = Modifier.weight(1f).heightIn(min = 48.dp), onClick = {
                    showErrors = true
                    if (!missingColour && !missingOption && !missingText) {
                        onAdd(CartLine(product.id, product.name, photo, colour.orEmpty(), option.orEmpty(),
                            text.trim(), price, 1))
                    }
                }) { Text("Add to cart") }
            }
        }
    }
}

@Composable
private fun Swatch(option: ColourOption) {
    val first = runCatching { Color(android.graphics.Color.parseColor(option.hex)) }.getOrDefault(Outline)
    val second = runCatching { Color(android.graphics.Color.parseColor(option.secondHex)) }.getOrDefault(first)
    Box(Modifier.size(16.dp).clip(CircleShape).background(Brush.horizontalGradient(listOf(first, second)))
        .border(1.dp, Outline, CircleShape))
}

@Composable
private fun CartScreen(lines: List<CartLine>, modifier: Modifier, onShop: () -> Unit,
    onQuantity: (Int, Int) -> Unit) {
    if (lines.isEmpty()) {
        StatePanel(modifier, "Your cart is empty", "Browse the shop to find something you like.", "Browse shop", onShop)
        return
    }
    LazyColumn(modifier, contentPadding = PaddingValues(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            SectionTitle("Your cart")
            Text("${lines.sumOf { it.quantity }} items", color = Muted)
        }
        items(lines.size) { index ->
            val line = lines[index]
            Surface(color = Paper, shape = Tile) {
                Column(Modifier.fillMaxWidth().padding(12.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
                        ProductImage(line.photo, null, Modifier.size(76.dp).clip(RoundedCornerShape(10.dp)))
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(line.name, fontWeight = FontWeight.SemiBold)
                            val details = listOf(line.colour, line.option, line.personalization)
                                .filter { it.isNotBlank() }.joinToString(" · ")
                            if (details.isNotBlank()) Text(details, color = Muted,
                                style = MaterialTheme.typography.bodyMedium)
                            Text(usd(line.cents), color = Clay)
                        }
                        IconButton(onClick = { onQuantity(index, 0) }) {
                            Icon(Icons.Default.Close, "Remove ${line.name}")
                        }
                    }
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        TextButton(onClick = { onQuantity(index, line.quantity - 1) }, enabled = line.quantity > 1) {
                            Text("−", fontSize = 22.sp)
                        }
                        Text(line.quantity.toString())
                        TextButton(onClick = { onQuantity(index, line.quantity + 1) }, enabled = line.quantity < MAX_QUANTITY) {
                            Text("+", fontSize = 22.sp)
                        }
                        Spacer(Modifier.weight(1f))
                        Text(usd(line.cents * line.quantity), fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
        item {
            Surface(color = Tint, shape = Tile) {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("Subtotal", fontWeight = FontWeight.SemiBold)
                        Text(usd(lines.sumOf { it.cents * it.quantity }), fontWeight = FontWeight.Bold)
                    }
                    Text("Checkout will be available in a later Android beta.", color = Muted)
                }
            }
        }
    }
}

@Composable
private fun ProductImage(url: String?, description: String?, modifier: Modifier, scale: ContentScale = ContentScale.Crop) {
    Box(modifier.background(Tint), contentAlignment = Alignment.Center) {
        AsyncImage(url, description, Modifier.matchParentSize(), contentScale = scale)
    }
}

@Composable
private fun SectionTitle(text: String) {
    Text(text, color = Ink, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
}

@Composable
private fun OfflineNotice() {
    Text("Showing the last loaded catalog", Modifier.fillMaxWidth().clip(Tile).background(Tint).padding(12.dp),
        color = Muted)
}

@Composable
private fun StatePanel(modifier: Modifier, title: String, message: String, action: String, onAction: () -> Unit) {
    Box(modifier, contentAlignment = Alignment.Center) {
        Column(Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(9.dp)) {
            SectionTitle(title)
            Text(message, color = Muted)
            Button(onClick = onAction) { Text(action) }
        }
    }
}
