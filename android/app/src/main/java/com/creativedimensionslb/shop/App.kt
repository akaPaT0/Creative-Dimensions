@file:OptIn(ExperimentalMaterial3Api::class)

package com.creativedimensionslb.shop

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.ui.input.pointer.pointerInput
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.snapshots.SnapshotStateList
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Space the screens leave for the top bar and bottom tab bar. */
internal data class ChromeInsets(val top: Dp, val bottom: Dp)
internal val LocalChrome = staticCompositionLocalOf { ChromeInsets(0.dp, 0.dp) }

internal enum class Tab(val label: String, val icon: ImageVector) {
    Home("Home", Lucide.Home), Shop("Shop", Lucide.Grid), Custom("Custom", Lucide.Sparkles),
    Cart("Cart", Lucide.Cart), Account("Account", Lucide.User)
}

/** A pushed page on top of a tab: product, category, favourites, about, contact. */
internal data class Page(val kind: String, val arg: String = "")

@Composable
internal fun CreativeShop(data: ShopData, photos: CatalogPhotos, shortcut: String?, shortcutEvent: Int, authReturn: Uri? = null,
    authEvent: Int = 0, shopLink: ShopLink? = null, shopLinkEvent: Int = 0, foregroundVisit: Int = 0,
    notificationOpens: Flow<NotificationTarget> = emptyFlow(), pushAvailable: Boolean = false, onUpdate: () -> Unit = {}) {
    val context = LocalContext.current
    val activity = context as? NativeShopActivity
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    var tab by rememberSaveable { mutableStateOf(Tab.Home) }
    val stack = rememberSaveable(saver = listSaver<SnapshotStateList<Page>, String>(
        { it.map { p -> "${p.kind}|${p.arg}" } },
        { it.map { s -> Page(s.substringBefore('|'), s.substringAfter('|')) }.toMutableStateList() })) { mutableStateListOf() }
    var products by remember { mutableStateOf<List<Product>?>(null) }
    var offline by remember { mutableStateOf(false) }
    var refreshing by remember { mutableStateOf(false) }
    var refresh by remember { mutableIntStateOf(0) }
    var cart by remember { mutableStateOf(data.cartLines()) }
    var likes by remember { mutableStateOf(data.likes()) }
    var quote by remember { mutableStateOf<Pair<String?, String?>?>(null) }
    var checkout by remember { mutableStateOf(false) }
    var signIn by remember { mutableStateOf(false) }
    var signInReason by remember { mutableStateOf<String?>(null) }
    var checkoutAfterSignIn by rememberSaveable { mutableStateOf(false) }
    var googleError by remember { mutableStateOf<String?>(null) }
    /** Why an email link that opened the app couldn't sign in, shown at the top of the sign-in sheet. */
    var linkProblem by remember { mutableStateOf<LinkProblem?>(null) }
    var googleBusy by remember { mutableStateOf(false) }
    /** Full-screen “Opening Google…” / “Signing you in…” while Google sign-in works. */
    var googleStage by remember { mutableStateOf<String?>(null) }
    var isAdmin by remember { mutableStateOf(false) }
    val account = remember { ShopAccount.current(context) }
    var session by remember { mutableStateOf(account.session) }
    val inbox = remember(session?.userId) { NotificationInbox(account, session?.userId) }
    val pushRevision by ShopMessagingService.revision.collectAsState()
    val notificationsAllowed = activity?.notificationsAllowed == true
    var promos by remember { mutableStateOf(Push.promos(context)) }
    var pendingOrder by rememberSaveable { mutableStateOf<String?>(null) }
    var pendingRead by rememberSaveable { mutableStateOf<String?>(null) }
    var orders by remember { mutableStateOf<List<Order>?>(null) }
    var ordersError by remember { mutableStateOf<String?>(null) }
    var ordersLoad by remember { mutableIntStateOf(0) }
    var toast by remember { mutableStateOf<String?>(null) }
    var handledShortcut by remember { mutableIntStateOf(0) }
    var handledShopLink by remember { mutableIntStateOf(0) }
    fun showShopLink(link: ShopLink) {
        stack.clear()
        tab = Tab.Shop
        link.category?.let { stack.add(Page("category", it)) }
        if (link.slug != null) stack.add(Page("product", link.path))
    }

    LaunchedEffect(session?.userId, notificationsAllowed, pushAvailable) {
        if (pushAvailable) Push.sync(context)
    }
    LaunchedEffect(inbox, foregroundVisit, pushRevision) {
        if (foregroundVisit > 0) inbox.refresh()
    }
    LaunchedEffect(shortcutEvent) {
        if (shortcutEvent > 0) {
            stack.clear()
            tab = when (shortcut) { "Cart" -> Tab.Cart; "Shop" -> Tab.Shop; "Quote" -> Tab.Custom; else -> tab }
            handledShortcut = shortcutEvent
        }
    }
    LaunchedEffect(shopLinkEvent) {
        if (shopLinkEvent == 0 || shopLink == null) return@LaunchedEffect
        showShopLink(shopLink)
        handledShopLink = shopLinkEvent
    }
    LaunchedEffect(refresh) {
        if (products == null) data.cachedProducts().takeIf { it.isNotEmpty() }?.let { products = it }
        try {
            val fresh = data.fetchProducts()
            products = fresh
            offline = false
            photos.prefetch(context, fresh)
        } catch (e: CancellationException) { throw e } catch (_: Exception) {
            offline = true
            if (products == null) products = emptyList()
        } finally { refreshing = false }
    }
    LaunchedEffect(ordersLoad, session?.userId) {
        if (ordersLoad == 0 || session == null) return@LaunchedEffect
        ordersError = null
        try { orders = account.orders() } catch (e: CancellationException) { throw e } catch (e: ShopError) {
            if (e.status == 401) { session = null; orders = null } else ordersError = e.message
        } finally { refreshing = false }
    }
    LaunchedEffect(session?.userId) {
        if (session != null) account.refreshProfile()?.let { session = it }
        // null = couldn't tell (offline): keep the current state and the alerts as they are.
        val admin = if (session == null) false else account.isAdmin() ?: return@LaunchedEffect
        isAdmin = admin
        if (isAdmin) AdminAlerts.schedule(context) else AdminAlerts.cancel(context)
    }
    LaunchedEffect(authEvent) {
        val uri = authReturn ?: return@LaunchedEffect
        if (authEvent == 0) return@LaunchedEffect
        googleStage = "Signing you in…"
        try {
            session = account.finishAuthLink(uri)
            signIn = false; orders = null; googleError = null; linkProblem = null
            toast = "Signed in"
            if (checkoutAfterSignIn) { checkoutAfterSignIn = false; checkout = true }
        } catch (e: CancellationException) { throw e } catch (e: LinkProblem) {
            // A link that can't sign in changes nothing: a signed-in customer stays signed in.
            if (session != null) toast = "That link can’t be used. You’re still signed in."
            else { linkProblem = e; googleError = null; signIn = true }
        } catch (e: ShopError) { googleError = e.message; signIn = true }
        catch (e: Exception) { googleError = "That sign-in link didn’t work. Please sign in."; signIn = true }
        finally { googleStage = null }
    }
    LaunchedEffect(toast) { if (toast != null) { delay(2200); toast = null } }

    fun saveCart(lines: List<CartLine>) { data.saveCart(lines); cart = lines }
    fun push(page: Page) { stack.add(page) }
    fun go(to: Tab) { stack.clear(); tab = to }
    fun trackCartChange(line: CartLine, change: Int) {
        if (change == 0) return
        val item = products?.firstOrNull { it.id == line.productId }
        val slug = line.slug ?: item?.slug
        if (change > 0) {
            Analytics.event("add_to_cart", "slug" to slug, "qty" to change, "price_usd" to line.cents / 100.0,
                "option" to line.option.ifBlank { line.colour }.ifBlank { null }, productSlug = slug, category = item?.category)
        } else {
            Analytics.event("remove_from_cart", "slug" to slug, "qty" to -change, productSlug = slug, category = item?.category,
                path = "/app/cart")
        }
    }
    fun add(line: CartLine, product: Product): Boolean {
        val selection = line.copy(slug = product.slug)
        val next = addCartLine(cart, selection)
        if (next == null) { toast = "Cart limit reached"; return false }
        saveCart(next)
        trackCartChange(selection, line.quantity)
        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
        toast = "Added to cart"
        return true
    }
    fun target(t: String) {
        when {
            t == "shop" -> go(Tab.Shop)
            t == "quote" -> quote = null to null
            t == "about" -> push(Page("about"))
            t == "contact" -> push(Page("contact"))
            t.startsWith("cat:") -> push(Page("category", t.removePrefix("cat:")))
            t.startsWith("web:") -> openLink(context, Uri.parse(SHOP_ORIGIN + t.removePrefix("web:")))
            t.startsWith("link:") -> openContactLink(context, Uri.parse(t.removePrefix("link:")))
        }
    }
    fun googleSignedIn(s: Session) {
        session = s; signIn = false; orders = null; googleError = null
        toast = "Signed in"
        if (checkoutAfterSignIn) { checkoutAfterSignIn = false; checkout = true }
    }
    /**
     * Android's own Google account sheet. [thenSheet]: show the email sign-in sheet if the customer closes Google's
     * sheet or no Google account is available. [browserFallback]: use the browser flow when the sheet can't open.
     */
    fun googleSignIn(browserFallback: Boolean, explicit: Boolean = browserFallback, thenSheet: Boolean = false) {
        if (googleBusy) return
        googleBusy = true; googleError = null
        // A tap gets instant feedback; the automatic prompt stays quiet until an account is picked.
        if (explicit) googleStage = "Opening Google…"
        scope.launch {
            try {
                val pick = pickGoogleAccount(context, explicit = explicit)
                if (pick is GooglePick.Picked) googleStage = "Signing you in…" else googleStage = null
                when (pick) {
                    is GooglePick.Picked -> googleSignedIn(account.signInWithGoogle(pick.idToken, pick.rawNonce))
                    GooglePick.Cancelled -> if (thenSheet) signIn = true
                    GooglePick.Unavailable -> when {
                        thenSheet -> signIn = true
                        browserFallback && !openLink(context, Uri.parse(account.googleSignInUrl())) ->
                            googleError = "Couldn’t open Google sign-in. Install or enable a browser."
                    }
                }
            } catch (e: CancellationException) { throw e } catch (e: ShopError) {
                googleError = e.message
                if (thenSheet) signIn = true
                else if (browserFallback && !openLink(context, Uri.parse(account.googleSignInUrl())))
                    googleError = "Couldn’t open Google sign-in. Install or enable a browser."
            } catch (e: Exception) {
                googleError = "Google sign-in didn’t work. Please try again."
                if (thenSheet || browserFallback) signIn = true
            } finally { googleBusy = false; googleStage = null }
        }
    }
    /** Google's chooser first, on its own; the email sheet only appears if they close it. */
    fun askSignIn(reason: String? = null) {
        signInReason = reason
        signIn = true
    }
    fun sessionEnded() {
        session = null; orders = null; checkout = false
        askSignIn("Your session ended. Please sign in again.")
    }
    fun openOrders() { if (session == null) askSignIn("Sign in to see your orders.") else { push(Page("orders")); ordersLoad++ } }
    fun whatsapp(text: String) = openContactLink(context, Uri.parse(WHATSAPP).buildUpon().appendQueryParameter("text", text).build())
    fun openNotification(target: NotificationTarget) {
        scope.launch { inbox.markRead(target.id) }
        val path = target.url?.takeIf { it.startsWith("/") && !it.startsWith("//") }
        val uri = path?.let { Uri.parse(SHOP_ORIGIN + it) }
        val parts = uri?.pathSegments.orEmpty()
        val orderId = parts.getOrNull(1)?.takeIf { it.length <= 128 && it.all { c -> c.isLetterOrDigit() || c == '-' || c == '_' } }
        val link = uri?.let { ShopLink.from(it) }
        pendingOrder = null
        pendingRead = null
        when {
            parts.firstOrNull() == "orders" && parts.size == 2 && orderId != null -> {
                if (session == null) {
                    go(Tab.Account)
                    askSignIn("Sign in to see your order.")
                    pendingRead = target.id
                }
                pendingOrder = orderId
            }
            link != null -> showShopLink(link)
            path == null || path == "/" -> go(Tab.Home)
            else -> go(Tab.Shop)
        }
    }
    val handlePushOpen by rememberUpdatedState<(NotificationTarget) -> Unit> { target ->
        Analytics.event("notification_open", "kind" to target.kind, "id" to target.id)
        quote = null
        checkout = false
        checkoutAfterSignIn = false
        signIn = false
        openNotification(target)
    }
    LaunchedEffect(notificationOpens) { notificationOpens.collect { handlePushOpen(it) } }
    LaunchedEffect(pendingOrder, session?.userId) {
        val id = pendingOrder ?: return@LaunchedEffect
        if (session == null) return@LaunchedEffect
        go(Tab.Account)
        push(Page("orders"))
        push(Page("order", id))
        ordersLoad++
        pendingRead?.let { notificationId -> scope.launch { inbox.markRead(notificationId) } }
        pendingRead = null
        pendingOrder = null
    }

    val actions = remember(products, likes, cart) {
        ShopActions(
            open = { push(Page("product", it.id)) },
            quickAdd = { p -> add(CartLine(p.id, p.name, p.photos.firstOrNull(), "", "", "", p.cents, 1), p) },
            toggleLike = { p ->
                likes = if (p.id in likes) likes - p.id else likes + p.id
                data.saveLikes(likes)
                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            },
            isLiked = { it.id in likes },
        )
    }

    BackHandler(stack.isNotEmpty() || tab != Tab.Home) { if (stack.isNotEmpty()) stack.removeAt(stack.lastIndex) else tab = Tab.Home }

    val page = stack.lastOrNull()
    fun productFor(arg: String): Product? = products?.firstOrNull {
        if (arg.startsWith("/shop/")) productUrl(it).removePrefix(SHOP_ORIGIN) == arg else it.id == arg
    }
    val product = page?.takeIf { it.kind == "product" }?.let { productFor(it.arg) }
    val analyticsScreen = when {
        signIn -> AnalyticsScreen("/app/sign-in", "Sign in")
        checkout -> AnalyticsScreen("/app/checkout", "Checkout")
        quote != null -> AnalyticsScreen("/app/custom/quote", "Custom 3D Print quote")
        page?.kind == "product" -> {
            val slug = product?.slug ?: page.arg.takeIf { it.startsWith("/shop/") }?.substringAfterLast('/')
            slug?.let {
                AnalyticsScreen("/app/product/${productPathSlug(it)}", product?.name ?: "Product", it,
                    product?.category ?: page.arg.takeIf { arg -> arg.startsWith("/shop/") }?.split('/')?.getOrNull(2), product)
            }
        }
        page?.kind == "category" -> AnalyticsScreen("/app/shop/${Uri.encode(page.arg)}", categoryLabel(page.arg), category = page.arg)
        page?.kind == "order" -> AnalyticsScreen("/app/order", "Order", key = "order:${page.arg}")
        page?.kind == "orders" -> AnalyticsScreen("/app/orders", "My orders")
        page?.kind == "addresses" -> AnalyticsScreen("/app/addresses", "Addresses")
        page?.kind == "notifications" -> AnalyticsScreen("/app/notifications", "Notifications")
        page?.kind == "favourites" -> AnalyticsScreen("/app/favourites", "Favourites")
        page?.kind == "about" -> AnalyticsScreen("/app/about", "About Creative Dimensions")
        page?.kind == "contact" -> AnalyticsScreen("/app/contact", "Contact")
        page != null -> null
        else -> AnalyticsScreen("/app/${tab.name.lowercase(java.util.Locale.ROOT)}", tab.label)
    }
    LaunchedEffect(analyticsScreen, foregroundVisit, handledShortcut, handledShopLink) {
        if (foregroundVisit == 0 || handledShortcut != shortcutEvent || handledShopLink != shopLinkEvent) return@LaunchedEffect
        val screen = analyticsScreen ?: return@LaunchedEffect
        Analytics.screen(screen, cart.takeIf { screen.path == "/app/cart" })
    }
    val showTabs = page?.kind != "product"
    val density = LocalDensity.current
    val statusTop = with(density) { WindowInsets.statusBars.getTop(this).toDp() }
    val navBottom = with(density) { WindowInsets.navigationBars.getBottom(this).toDp() }
    val chrome = ChromeInsets(statusTop + 60.dp, if (showTabs) navBottom + 68.dp else navBottom + 88.dp)

    // One scroll state per screen so going back keeps your place.
    val homeState = rememberLazyListState()
    val shopState = rememberLazyGridState()
    val cartState = rememberLazyListState()
    val accountState = rememberLazyListState()
    val customState = rememberLazyListState()
    val pageLists = remember { mutableMapOf<String, LazyListState>() }
    val pageGrids = remember { mutableMapOf<String, LazyGridState>() }
    fun listFor(p: Page) = pageLists.getOrPut("${p.kind}|${p.arg}") { LazyListState() }
    fun gridFor(p: Page) = pageGrids.getOrPut("${p.kind}|${p.arg}") { LazyGridState() }

    val scrolled = when {
        page == null -> when (tab) {
            Tab.Home -> homeState.isScrolled(); Tab.Shop -> shopState.firstVisibleItemIndex > 0 || shopState.firstVisibleItemScrollOffset > 8
            Tab.Cart -> cartState.isScrolled(); Tab.Account -> accountState.isScrolled(); Tab.Custom -> customState.isScrolled()
        }
        page.kind == "category" || page.kind == "favourites" -> gridFor(page).let { it.firstVisibleItemIndex > 0 || it.firstVisibleItemScrollOffset > 8 }
        else -> listFor(page).isScrolled()
    }

    SiteTheme {
        CompositionLocalProvider(LocalCatalogPhotos provides photos, LocalShopActions provides actions, LocalChrome provides chrome) {
            Box(Modifier.fillMaxSize().background(CD.Bg)) {
                SiteBackground()
                AnimatedContent(page to tab, Modifier.fillMaxSize(), transitionSpec = {
                    val forward = targetState.first != null && (initialState.first == null || stack.size > 0 && targetState.first == stack.last())
                    if (targetState.first == null && initialState.first == null) fadeIn(tween(180)) togetherWith fadeOut(tween(120))
                    else if (forward) (slideInHorizontally(tween(260)) { it / 3 } + fadeIn(tween(200))) togetherWith fadeOut(tween(150))
                    else fadeIn(tween(200)) togetherWith (slideOutHorizontally(tween(240)) { it / 3 } + fadeOut(tween(180)))
                }, label = "screen") { (p, t) ->
                    val cat = p?.arg.orEmpty()
                    when (p?.kind) {
                        "product" -> {
                            val item = productFor(p.arg)
                            if (item == null) ProductLoading(products != null) { stack.removeAt(stack.lastIndex) }
                            else ProductScreen(item, products.orEmpty(), listFor(p), item.id in likes,
                                onLike = { actions.toggleLike(item) }, onAdd = { add(it, item) },
                                onQuote = { quote = it to productUrl(item) }, onShop = { go(Tab.Shop) },
                                onCategory = { push(Page("category", it)) }, onTarget = ::target)
                        }
                        "category" -> CategoryScreen(cat, categoryLabel(cat), CategoryIntros[cat] ?: "", products, gridFor(p),
                            onShop = { go(Tab.Shop) }, onQuote = { quote = null to null }, onTarget = ::target)
                        "favourites" -> CategoryScreen("favourites", "Favourites", "Prints you’ve liked, saved on this phone.", products,
                            gridFor(p), onShop = { go(Tab.Shop) }, onQuote = { quote = null to null }, onTarget = ::target,
                            select = { it.id in likes }, labelByCategory = true, emptyTitle = "No favourites yet",
                            emptyText = "Tap the heart on any print to save it here.")
                        "about" -> AboutScreen(products, listFor(p), { go(Tab.Shop) }, { quote = null to null }, ::target)
                        "contact" -> ContactScreen(listFor(p), { quote = null to null }, ::target)
                        "orders" -> Refreshable(refreshing, { refreshing = true; ordersLoad++ }) {
                            OrdersScreen(orders, ordersError, listFor(p), onOpen = { push(Page("order", it.id)) },
                                onRetry = { ordersLoad++ }, onShop = { go(Tab.Shop) })
                        }
                        "order" -> {
                            val o = orders?.firstOrNull { it.id == p.arg }
                            if (o != null) OrderScreen(o, listFor(p), onWhatsApp = {
                                whatsapp("Hi Creative Dimensions, I have a question about my order ${o.number.ifBlank { o.id }}.")
                            }, onProduct = { id -> if (products?.any { it.id == id } == true) push(Page("product", id)) })
                            else if (ordersError != null || orders != null || session == null) {
                                Box(Modifier.fillMaxSize().padding(16.dp), contentAlignment = Alignment.Center) {
                                    when {
                                        session == null -> EmptyCard("Sign in to see your order.", "",
                                            "Sign in", onAction = { askSignIn("Sign in to see your order.") })
                                        ordersError != null -> EmptyCard("Couldn’t load this order.", ordersError.orEmpty(),
                                            "Try again", onAction = { ordersLoad++ })
                                        else -> EmptyCard("Order unavailable", "You can see your other orders in My orders.",
                                            "My orders", onAction = { stack.removeAt(stack.lastIndex) })
                                    }
                                }
                            } else ProductLoading(false) { stack.removeAt(stack.lastIndex) }
                        }
                        "addresses" -> AddressesScreen(account, listFor(p), ::sessionEnded)
                        "notifications" -> NotificationsScreen(inbox, session != null, listFor(p), pushAvailable,
                            showPermission = (pushAvailable || isAdmin) && !notificationsAllowed,
                            ordersEnabled = activity?.orderNotificationsEnabled == true, promos = promos,
                            onPermission = { activity?.manageNotifications() },
                            onOrders = { activity?.manageNotifications(orderChannel = true) },
                            onPromos = { enabled -> promos = enabled; Push.setPromos(context, enabled) },
                            onSignIn = { askSignIn("Sign in to see order updates.") },
                            onRefresh = { if (!inbox.refreshing) scope.launch { inbox.refresh() } },
                            onOlder = { if (!inbox.refreshing) scope.launch { inbox.refresh(older = true) } },
                            onReadAll = { scope.launch { inbox.markRead() } }, onOpen = ::openNotification)
                        else -> when (t) {
                            Tab.Home -> Refreshable(refreshing, { refreshing = true; refresh++ }) {
                                HomeScreen(products, offline, homeState, onCategory = { push(Page("category", it)) },
                                    onShop = { go(Tab.Shop) }, onQuote = { quote = null to null }, onTarget = ::target,
                                    onRetry = { refresh++ })
                            }
                            Tab.Shop -> Refreshable(refreshing, { refreshing = true; refresh++ }) {
                                ShopScreen(products, offline, shopState, "", trackSearch = analyticsScreen?.path == "/app/shop",
                                    onQuote = { quote = null to null }, onTarget = ::target,
                                    onRetry = { refresh++ })
                            }
                            Tab.Custom -> CustomScreen(customState) { quote = null to null }
                            Tab.Cart -> CartScreen(cart, cartState, onShop = { go(Tab.Shop) }, onQuote = { quote = null to null },
                                onOpen = { push(Page("product", it)) },
                                onQuantity = { i, q ->
                                    val line = cart[i]
                                    val quantity = q.coerceIn(0, MAX_QUANTITY)
                                    val next = cart.toMutableList()
                                    if (quantity == 0) next.removeAt(i) else next[i] = line.copy(quantity = quantity)
                                    saveCart(next)
                                    trackCartChange(line, quantity - line.quantity)
                                }, onCheckout = {
                                    Analytics.event("checkout_start", "items" to cart.sumOf { it.quantity },
                                        "total_usd" to (cart.sumOf { it.cents * it.quantity } + DELIVERY_CENTS) / 100.0, path = "/app/checkout")
                                    checkout = true
                                }, onTarget = ::target)
                            Tab.Account -> AccountScreen(accountState, session?.email, session?.name.orEmpty(), session?.avatar.orEmpty(), isAdmin,
                                likes.size, inbox.unread, onSignIn = { askSignIn() },
                                onFavourites = { push(Page("favourites")) }, onOrders = ::openOrders,
                                onNotifications = { push(Page("notifications")); scope.launch { inbox.refresh() } },
                                onAddresses = { push(Page("addresses")) },
                                onSignOut = { scope.launch {
                                    account.signOut {
                                        withContext(Dispatchers.Main) {
                                            session = null; orders = null; toast = "Signed out"
                                            Push.signedOut(context)
                                        }
                                    }
                                    forgetGoogleAutoSignIn(context)
                                } },
                                onDelete = { reason, details ->
                                    try {
                                        account.deleteAccount(reason, details)
                                        session = null; orders = null; toast = "Your account was deleted"
                                        Push.signedOut(context)
                                        forgetGoogleAutoSignIn(context)
                                        null
                                    } catch (e: CancellationException) { throw e } catch (e: ShopError) {
                                        if (e.status == 401) { session = null; orders = null }
                                        e.message
                                    }
                                }, onTarget = ::target)
                        }
                    }
                }

                // Christmas snow over the screens, under the top bar, tabs and sheets. Taps go through it.
                // On/off and dates: HolidayTheme in HolidayDecor.kt. See AGENTS.md "Holiday theme".
                HolidaySnow()

                TopBar(page, product, tab, scrolled, cart.sumOf { it.quantity },
                    onBack = { if (stack.isNotEmpty()) stack.removeAt(stack.lastIndex) },
                    onCart = { go(Tab.Cart) }, onHome = { go(Tab.Home); scope.launch { homeState.animateScrollToItem(0) } })

                AnimatedVisibility(showTabs, Modifier.align(Alignment.BottomCenter),
                    enter = slideInVertically { it } + fadeIn(), exit = slideOutVertically { it } + fadeOut()) {
                    TabBar(tab, cart.sumOf { it.quantity }, inbox.unread) { picked ->
                        if (picked == tab && stack.isEmpty()) scope.launch {
                            when (picked) {
                                Tab.Home -> homeState.animateScrollToItem(0); Tab.Shop -> shopState.animateScrollToItem(0)
                                Tab.Cart -> cartState.animateScrollToItem(0); Tab.Account -> accountState.animateScrollToItem(0)
                                Tab.Custom -> customState.animateScrollToItem(0)
                            }
                        } else go(picked)
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    }
                }

                // A newer version is on Google Play.
                AnimatedVisibility(updateOffered && toast == null, Modifier.align(Alignment.BottomCenter).padding(bottom = chrome.bottom + 12.dp),
                    enter = slideInVertically { it / 2 } + fadeIn(), exit = fadeOut()) {
                    Row(Modifier.padding(horizontal = 16.dp).clip(RoundedCornerShape(16.dp)).background(CD.CardSolid)
                        .border(1.dp, CD.Clay.copy(alpha = .5f), RoundedCornerShape(16.dp)).padding(start = 16.dp, end = 8.dp, top = 6.dp, bottom = 6.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        Icon(Lucide.Sparkles, null, Modifier.size(16.dp), tint = CD.Clay)
                        Text("A new version is available", Modifier.padding(start = 8.dp, end = 12.dp), fontSize = 14.sp, fontWeight = FontWeight.Medium)
                        Text("Update", Modifier.press(onUpdate).padding(horizontal = 10.dp, vertical = 8.dp), color = CD.Clay,
                            fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
                AnimatedVisibility(toast != null, Modifier.align(Alignment.BottomCenter).padding(bottom = chrome.bottom + 12.dp),
                    enter = slideInVertically { it / 2 } + fadeIn(), exit = fadeOut()) {
                    val message = toast ?: ""
                    Row(Modifier.padding(horizontal = 16.dp).clip(RoundedCornerShape(16.dp)).background(CD.CardSolid)
                        .border(1.dp, CD.w(.12f), RoundedCornerShape(16.dp)).padding(start = 16.dp, end = 8.dp, top = 6.dp, bottom = 6.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        Icon(Lucide.Check, null, Modifier.size(16.dp), tint = CD.Clay)
                        Text(message, Modifier.padding(start = 8.dp, end = 12.dp), fontSize = 14.sp, fontWeight = FontWeight.Medium)
                        if (message == "Added to cart") Text("View cart", Modifier.press({ toast = null; go(Tab.Cart) })
                            .padding(horizontal = 10.dp, vertical = 8.dp), color = CD.Clay, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            quote?.let { (about, url) -> QuoteSheet(about, url, ::whatsapp) { quote = null } }
            if (checkout) CheckoutSheet(account, session != null, cart, products.orEmpty(),
                onSignIn = { checkoutAfterSignIn = true; checkout = false; askSignIn("Sign in or create an account to place your order.") },
                onWhatsApp = ::whatsapp,
                onPlaced = { order ->
                    saveCart(emptyList())
                    orders = listOf(order) + orders.orEmpty().filter { it.id != order.id }
                    haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                },
                onOpenOrder = { order -> checkout = false; stack.clear(); tab = Tab.Account; push(Page("orders")); push(Page("order", order.id)); ordersLoad++ },
                onEnableUpdates = if (pushAvailable && !notificationsAllowed) ({ activity?.manageNotifications() }) else null,
                onSessionEnded = ::sessionEnded) { checkout = false }
            googleStage?.let { SignInLoading(it) }
            // The phone's own Google account picker; the browser only if it can't be used or the server rejects it.
            if (signIn) SignInSheet(account, signInReason, googleError, linkProblem?.message, linkProblem?.email.orEmpty(),
                onGoogle = { googleSignIn(browserFallback = true) }, onSignedIn = { s ->
                session = s; signIn = false; orders = null; linkProblem = null
                toast = "Signed in"
                if (checkoutAfterSignIn) { checkoutAfterSignIn = false; checkout = true }
            }, onForgot = { openLink(context, Uri.parse("$SHOP_ORIGIN/sign-in")) }) {
                signIn = false; checkoutAfterSignIn = false; googleError = null; linkProblem = null
            }
        }
    }
}

private fun LazyListState.isScrolled() = firstVisibleItemIndex > 0 || firstVisibleItemScrollOffset > 8

@Composable
private fun Refreshable(refreshing: Boolean, onRefresh: () -> Unit, content: @Composable () -> Unit) {
    PullToRefreshBox(refreshing, onRefresh, Modifier.fillMaxSize()) { content() }
}

// ── Top bar: logo on tabs, back + title on pages ───────────────────────────────────────

@Composable
private fun TopBar(page: Page?, product: Product?, tab: Tab, scrolled: Boolean, cartCount: Int, onBack: () -> Unit,
    onCart: () -> Unit, onHome: () -> Unit) {
    val solid = scrolled || page != null && page.kind == "product" && scrolled
    val bg by animateColorAsState(if (scrolled) CD.Bg else Color.Transparent, label = "bar")
    val line by animateColorAsState(if (scrolled) CD.w(.08f) else Color.Transparent, label = "line")
    val title = when (page?.kind) {
        "product" -> product?.name.orEmpty(); "category" -> categoryLabel(page.arg); "favourites" -> "Favourites"
        "about" -> "About"; "contact" -> "Contact"; "orders" -> "My orders"; "order" -> "Order"
        "addresses" -> "Addresses"; "notifications" -> "Notifications"; else -> null
    }
    Row(Modifier.fillMaxWidth().background(bg).drawBehind {
        drawLine(line, Offset(0f, size.height), Offset(size.width, size.height), 1.dp.toPx())
    }.statusBarsPadding().height(60.dp).padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        if (page != null) {
            RoundBarButton(Lucide.ChevronLeft, "Back", solid, onBack)
            AnimatedVisibility(scrolled, Modifier.weight(1f), enter = fadeIn(), exit = fadeOut()) {
                Text(title.orEmpty(), Modifier.padding(horizontal = 12.dp), fontSize = 16.sp, fontWeight = FontWeight.SemiBold,
                    maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
            }
            if (!scrolled) Spacer(Modifier.weight(1f))
            Box {
                RoundBarButton(Lucide.Cart, "Cart", solid, onCart)
                if (cartCount > 0) CountBadge(cartCount, Modifier.align(Alignment.TopEnd))
            }
        } else {
            Box {
                Text("Creative Dimensions", Modifier.padding(start = 4.dp).press(onHome), style = TextStyle(brush = CD.LogoGradient,
                    fontFamily = Ubuntu, fontWeight = FontWeight.Bold, fontSize = 19.sp, letterSpacing = Tight))
                // Christmas hat on the "C", sized and placed from the logo's font size like on the website.
                HolidayHat(19.sp, startInset = 4.dp)
            }
            Spacer(Modifier.weight(1f))
            if (tab != Tab.Cart) Box {
                RoundBarButton(Lucide.Cart, "Cart", true, onCart)
                if (cartCount > 0) CountBadge(cartCount, Modifier.align(Alignment.TopEnd))
            }
        }
    }
}

@Composable
private fun RoundBarButton(icon: ImageVector, label: String, filled: Boolean, onClick: () -> Unit) {
    Box(Modifier.size(40.dp).press(onClick, scale = .9f).clip(CircleShape).background(if (filled) CD.w(.06f) else CD.Bg.copy(alpha = .55f))
        .border(1.dp, CD.w(.1f), CircleShape), contentAlignment = Alignment.Center) {
        Icon(icon, label, Modifier.size(19.dp), tint = Color.White)
    }
}

@Composable
private fun CountBadge(count: Int, modifier: Modifier) {
    Text(if (count > 99) "99+" else "$count", modifier.offset(3.dp, (-3).dp).defaultMinSize(18.dp).clip(RoundedCornerShape(50))
        .background(CD.Clay).padding(horizontal = 4.dp), color = Color.Black, fontSize = 10.sp, lineHeight = 18.sp,
        fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
}

// ── Bottom tab bar ─────────────────────────────────────────────────────────────────────

@Composable
private fun TabBar(active: Tab, cartCount: Int, notificationUnread: Int, onPick: (Tab) -> Unit) {
    Row(Modifier.fillMaxWidth().background(Color(0xFF0E0E10)).drawBehind {
        drawLine(CD.w(.08f), Offset.Zero, Offset(size.width, 0f), 1.dp.toPx())
    }.navigationBarsPadding().height(68.dp).padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Tab.entries.forEach { t ->
            val on = t == active
            val tint by animateColorAsState(if (on) CD.Clay else CD.w(.5f), label = "tab")
            val pill by animateColorAsState(if (on) CD.Clay.copy(alpha = .14f) else Color.Transparent, label = "pill")
            Column(Modifier.weight(1f).press({ onPick(t) }, scale = .92f), horizontalAlignment = Alignment.CenterHorizontally) {
                Box {
                    Box(Modifier.clip(RoundedCornerShape(50)).background(pill).padding(horizontal = 18.dp, vertical = 5.dp)) {
                        Icon(t.icon, t.label, Modifier.size(21.dp), tint = tint)
                    }
                    if (t == Tab.Cart && cartCount > 0) CountBadge(cartCount, Modifier.align(Alignment.TopEnd))
                    if (t == Tab.Account && notificationUnread > 0) CountBadge(notificationUnread, Modifier.align(Alignment.TopEnd))
                }
                Text(t.label, Modifier.padding(top = 3.dp), color = tint, fontSize = 11.sp, lineHeight = 14.sp,
                    fontWeight = if (on) FontWeight.SemiBold else FontWeight.Medium)
            }
        }
    }
}

// ── Custom tab ─────────────────────────────────────────────────────────────────────────

@Composable
private fun CustomScreen(state: LazyListState, onStart: () -> Unit) {
    val chrome = LocalChrome.current
    LazyColumn(Modifier.fillMaxSize(), state, contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = chrome.top + 16.dp,
        bottom = chrome.bottom + 24.dp)) {
        item {
            Text("CUSTOM ORDERS", color = CD.Clay, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 2.sp)
            Text("Made exactly how you want it", Modifier.padding(top = 10.dp), fontSize = 32.sp, lineHeight = 36.sp,
                fontWeight = FontWeight.ExtraBold, letterSpacing = Tight)
            Text("Custom parts, prototypes, props, gifts and business pieces, designed and printed in-house in Lebanon.",
                Modifier.padding(top = 12.dp), color = CD.w(.7f), fontSize = 15.sp, lineHeight = 23.sp)
            PrimaryButton("Start a request", Modifier.fillMaxWidth().padding(top = 24.dp), fontSize = 16, onClick = onStart)
        }
        item {
            Column(Modifier.padding(top = 32.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                listOf(
                    Triple(Lucide.FileUp, "Send the idea", "An STL file, a photo, a sketch or a reference link."),
                    Triple(Lucide.Palette, "We plan and quote", "Size, material and colour, with a clear price and timing."),
                    Triple(Lucide.Sparkles, "You see a preview", "We check the details with you before anything is printed."),
                    Triple(Lucide.Truck, "Printed and delivered", "Pickup or delivery across Lebanon."),
                ).forEachIndexed { i, (icon, title, text) ->
                    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(CD.Card)
                        .border(1.dp, CD.w(.1f), RoundedCornerShape(20.dp)).padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(44.dp).clip(RoundedCornerShape(14.dp)).background(CD.Clay.copy(alpha = .12f)),
                            contentAlignment = Alignment.Center) { Icon(icon, null, Modifier.size(20.dp), tint = CD.Clay) }
                        Column(Modifier.weight(1f).padding(horizontal = 14.dp)) {
                            Text(title, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                            Text(text, Modifier.padding(top = 2.dp), color = CD.w(.55f), fontSize = 13.sp, lineHeight = 18.sp)
                        }
                        Text("0${i + 1}", color = CD.w(.15f), fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
                    }
                }
            }
        }
        item {
            Text("Questions first? Message us on WhatsApp from the Account tab.", Modifier.fillMaxWidth().padding(top = 24.dp),
                color = CD.w(.4f), fontSize = 12.sp, textAlign = TextAlign.Center)
        }
    }
}

// ── Account tab ────────────────────────────────────────────────────────────────────────

/** Same ids as the website (app/lib/deletion-reasons.ts). */
private val LEAVE_REASONS = listOf(
    "not-using" to "I don’t use it anymore",
    "privacy" to "Privacy concerns",
    "order-problem" to "A problem with an order",
    "prices" to "Prices or delivery costs",
    "other-account" to "I have another account",
    "other" to "Something else",
)

@Composable
private fun AccountScreen(state: LazyListState, email: String?, name: String, avatar: String, isAdmin: Boolean, favourites: Int,
    notificationUnread: Int, onSignIn: () -> Unit, onFavourites: () -> Unit, onOrders: () -> Unit, onNotifications: () -> Unit,
    onAddresses: () -> Unit, onSignOut: () -> Unit, onDelete: suspend (String?, String) -> String?, onTarget: (String) -> Unit) {
    val chrome = LocalChrome.current
    var confirmDelete by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    var deleteError by remember { mutableStateOf<String?>(null) }
    var leaveReason by remember { mutableStateOf<String?>(null) }
    var leaveDetails by remember { mutableStateOf("") }
    val deleteScope = rememberCoroutineScope()
    LazyColumn(Modifier.fillMaxSize(), state, contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = chrome.top + 16.dp,
        bottom = chrome.bottom + 24.dp)) {
        item {
            Text("Account", fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = Tight)
            Card(Modifier.padding(top = 20.dp).fillMaxWidth(), RoundedCornerShape(20.dp), fill = CD.Card) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(48.dp).clip(CircleShape).background(CD.Clay.copy(alpha = .15f)), contentAlignment = Alignment.Center) {
                        if (email != null) Text((name.ifBlank { email }).take(1).uppercase(), color = CD.Clay, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                        else Icon(Lucide.User, null, Modifier.size(22.dp), tint = CD.Clay)
                        if (email != null && avatar.startsWith("https://")) coil3.compose.AsyncImage(avatar, "Profile photo",
                            Modifier.matchParentSize(), contentScale = androidx.compose.ui.layout.ContentScale.Crop)
                    }
                    Column(Modifier.weight(1f).padding(horizontal = 14.dp)) {
                        Text(if (email != null) name.ifBlank { "Signed in" } else "Guest", fontSize = 16.sp, fontWeight = FontWeight.SemiBold,
                            maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(email ?: "Sign in to order, track orders and save addresses.", color = CD.w(.55f), fontSize = 13.sp,
                            lineHeight = 18.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                }
                if (email == null) SecondaryButton("Sign in or create account",
                    Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp).fillMaxWidth(),
                    fill = CD.w(.06f), radius = 12.dp, vertical = 12.dp, onClick = onSignIn)
            }
        }
        if (isAdmin) item { AccountGroup(listOf(
            Triple(Lucide.Shield, "Shop admin") { onTarget("web:/admin") },
        )) }
        item { AccountGroup(listOfNotNull(
            Triple(Lucide.Package, "My orders", onOrders),
            if (email != null) Triple(Lucide.Home, "Addresses", onAddresses) else null,
            Triple(Lucide.Heart, if (favourites > 0) "Favourites · $favourites" else "Favourites", onFavourites),
            Triple(Lucide.Bell, "Notifications", onNotifications),
        ), lastBadge = notificationUnread) }
        item { AccountGroup(listOf(
            Triple(Lucide.Sparkles, "About Creative Dimensions") { onTarget("about") },
            Triple(Lucide.Message, "Contact us") { onTarget("contact") },
            Triple(Lucide.Instagram, "Instagram") { onTarget("link:$INSTAGRAM") },
        )) }
        item { AccountGroup(listOf(
            Triple(Lucide.Star, "Reviews") { onTarget("web:/reviews") },
            Triple(Lucide.Shield, "Privacy Policy") { onTarget("web:/privacy") },
            Triple(Lucide.FileText, "Terms of Service") { onTarget("web:/terms") },
        )) }
        if (email != null) item { AccountGroup(listOf(
            Triple(Lucide.ArrowRight, "Sign out", onSignOut),
            Triple(Lucide.Trash, "Delete my account") { deleteError = null; confirmDelete = true },
        )) }
        item {
            Column(Modifier.fillMaxWidth().padding(top = 28.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Creative Dimensions", style = TextStyle(brush = CD.LogoGradient, fontFamily = Ubuntu, fontWeight = FontWeight.Bold,
                    fontSize = 15.sp))
                Text("Designed with taste. Printed with precision.", Modifier.padding(top = 4.dp), color = CD.w(.4f), fontSize = 12.sp)
                Text("Version ${BuildConfig.VERSION_NAME}", Modifier.padding(top = 4.dp), color = CD.w(.25f), fontSize = 11.sp)
                lastGoogleIssue?.takeIf { BuildConfig.VERSION_NAME.contains("beta") }?.let {
                    Text("Google prompt: $it", Modifier.padding(top = 4.dp, start = 24.dp, end = 24.dp), color = CD.w(.3f),
                        fontSize = 10.sp, lineHeight = 13.sp, textAlign = TextAlign.Center)
                }
            }
        }
    }
    if (confirmDelete) SiteSheet({ if (!deleting) confirmDelete = false }) {
        SheetHeader("Delete your account?", "This can’t be undone.", null) { if (!deleting) confirmDelete = false }
        Column(Modifier.weight(1f, fill = false).verticalScroll(androidx.compose.foundation.rememberScrollState()).padding(20.dp)) {
            Text("We’ll delete your sign-in, profile, saved addresses and favourites right away. Orders you already placed stay with " +
                "Creative Dimensions for our records, no longer linked to an account.", color = CD.w(.65f), fontSize = 14.sp, lineHeight = 20.sp)
            Text("Why are you leaving? (optional)", Modifier.padding(top = 18.dp), fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            LEAVE_REASONS.forEach { (id, label) ->
                val on = leaveReason == id
                Row(Modifier.padding(top = 8.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp))
                    .background(if (on) CD.Clay.copy(alpha = .12f) else CD.w(.04f))
                    .press({ leaveReason = if (on) null else id }).padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(18.dp).clip(CircleShape).background(if (on) CD.Clay else CD.w(.15f)))
                    Text(label, Modifier.padding(start = 12.dp), fontSize = 14.sp, color = if (on) Color.White else CD.w(.8f))
                }
            }
            Box(Modifier.padding(top = 12.dp)) {
                SheetInput(leaveDetails, { leaveDetails = it.take(500) }, "Anything we could do better? (optional)")
            }
            deleteError?.let { Box(Modifier.padding(top = 16.dp)) { ErrorBox(it) } }
            PrimaryButton(if (deleting) "Deleting…" else "Delete my account", Modifier.fillMaxWidth().padding(top = 20.dp),
                color = Color(0xFFDC2626), ink = Color.White) {
                if (!deleting) deleteScope.launch {
                    deleting = true; deleteError = null
                    val error = onDelete(leaveReason, leaveDetails)
                    deleting = false
                    if (error == null) confirmDelete = false else deleteError = error
                }
            }
            SecondaryButton("Keep my account", Modifier.fillMaxWidth().padding(top = 10.dp), fill = CD.w(.06f)) { if (!deleting) confirmDelete = false }
        }
    }
}

@Composable
private fun AccountGroup(rows: List<Triple<ImageVector, String, () -> Unit>>, lastBadge: Int = 0) {
    Column(Modifier.padding(top = 16.dp).fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(CD.Card)
        .border(1.dp, CD.w(.1f), RoundedCornerShape(20.dp))) {
        rows.forEachIndexed { i, (icon, label, onClick) ->
            Row(Modifier.fillMaxWidth().press(onClick, scale = .99f).drawBehind {
                if (i < rows.lastIndex) drawLine(CD.w(.07f), Offset(56.dp.toPx(), size.height), Offset(size.width, size.height), 1.dp.toPx())
            }.padding(horizontal = 16.dp, vertical = 15.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(icon, null, Modifier.size(20.dp), tint = CD.w(.7f))
                Text(label, Modifier.weight(1f).padding(start = 20.dp), fontSize = 15.sp, fontWeight = FontWeight.Medium)
                if (i == rows.lastIndex && lastBadge > 0) CountBadge(lastBadge, Modifier.padding(end = 10.dp))
                Icon(Lucide.ChevronRight, null, Modifier.size(16.dp), tint = CD.w(.3f))
            }
        }
    }
}

@Composable
private fun ProductLoading(failed: Boolean, onBack: () -> Unit) {
    val chrome = LocalChrome.current
    if (failed) Box(Modifier.fillMaxSize().padding(16.dp), contentAlignment = Alignment.Center) {
        EmptyCard("We couldn’t find that product.", "It may have been renamed or removed.", "Go back", onAction = onBack)
    } else Column(Modifier.fillMaxSize().padding(start = 16.dp, end = 16.dp, top = chrome.top + 8.dp)) {
        Bone(Modifier.fillMaxWidth().aspectRatio(1f), 24.dp)
        Bone(Modifier.padding(top = 20.dp).width(90.dp).height(12.dp))
        Bone(Modifier.padding(top = 12.dp).fillMaxWidth(.8f).height(30.dp))
        Bone(Modifier.padding(top = 16.dp).width(70.dp).height(30.dp))
        Bone(Modifier.padding(top = 20.dp).fillMaxWidth().height(60.dp))
    }
}

internal fun openLink(context: Context, uri: Uri): Boolean = try {
    context.startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE))
    true
} catch (_: ActivityNotFoundException) {
    false
}


/** Blocks the screen with a spinner while Google sign-in is in progress, so it never looks frozen. */
@Composable
private fun SignInLoading(text: String) {
    Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = .55f))
        .pointerInput(Unit) { awaitPointerEventScope { while (true) awaitPointerEvent() } },
        contentAlignment = Alignment.Center) {
        Column(Modifier.clip(RoundedCornerShape(20.dp)).background(CD.Card).padding(horizontal = 28.dp, vertical = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            androidx.compose.material3.CircularProgressIndicator(Modifier.size(28.dp), color = CD.Clay, strokeWidth = 3.dp)
            Text(text, Modifier.padding(top = 14.dp), fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}
