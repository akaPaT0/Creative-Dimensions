@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.creativedimensionslb.shop

import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

internal const val DELIVERY_CENTS = 500L

// ── Cart (app/cart/page.tsx) ───────────────────────────────────────────────────────────

@Composable
internal fun CartScreen(
    lines: List<CartLine>, state: LazyListState, onShop: () -> Unit, onQuote: () -> Unit, onOpen: (String) -> Unit,
    onQuantity: (Int, Int) -> Unit, onCheckout: () -> Unit, onTarget: (String) -> Unit,
) {
    val count = lines.sumOf { it.quantity }
    val subtotal = lines.sumOf { it.cents * it.quantity }
    val total = if (lines.isEmpty()) 0 else subtotal + DELIVERY_CENTS
    Box(Modifier.fillMaxSize()) {
        val chrome = LocalChrome.current
        LazyColumn(Modifier.fillMaxSize(), state, contentPadding = PaddingValues(start = 16.dp, end = 16.dp,
            bottom = chrome.bottom + if (lines.isEmpty()) 24.dp else 110.dp)) {
            item(key = "head") {
                Column(Modifier.padding(top = chrome.top + 8.dp)) {
                    Text("Your cart", fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = Tight)
                    Text(if (count == 0) "Nothing here yet" else "$count ${if (count == 1) "item" else "items"}",
                        Modifier.padding(top = 4.dp), color = CD.w(.55f), fontSize = 14.sp)
                }
            }
            if (lines.isEmpty()) item(key = "empty") {
                Card(Modifier.padding(top = 24.dp).fillMaxWidth(), fill = CD.Card) {
                    Column(Modifier.fillMaxWidth().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Box(Modifier.size(56.dp).clip(CircleShape).background(CD.Clay.copy(alpha = .12f)), contentAlignment = Alignment.Center) {
                            Icon(Lucide.Cart, null, Modifier.size(24.dp), tint = CD.Clay)
                        }
                        Text("Your cart is empty", Modifier.padding(top = 16.dp), fontSize = 20.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold)
                        Text("Find something in the shop, or tell us what you want made.", Modifier.padding(top = 6.dp),
                            color = CD.w(.55f), fontSize = 14.sp, lineHeight = 20.sp, textAlign = TextAlign.Center)
                        PrimaryButton("Browse the shop", Modifier.fillMaxWidth().padding(top = 24.dp), onClick = onShop)
                        SecondaryButton("Get a Quote", Modifier.fillMaxWidth().padding(top = 12.dp), fill = CD.w(.04f), onClick = onQuote)
                    }
                }
            } else {
                item(key = "gap") { Spacer(Modifier.height(24.dp)) }
                itemsIndexed(lines, key = { _, l -> "${l.productId}|${l.colour}|${l.option}|${l.personalization}" }) { i, line ->
                    CartRow(line, Modifier.padding(bottom = 12.dp), { onOpen(line.productId) }, { onQuantity(i, it) })
                }
                item(key = "summary") {
                    Card(Modifier.padding(top = 12.dp).fillMaxWidth()) {
                        Column(Modifier.padding(20.dp)) {
                            Text("Order summary", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                            SummaryRow("Subtotal", usd(subtotal), Modifier.padding(top = 16.dp))
                            SummaryRow("Delivery (Lebanon)", usd(DELIVERY_CENTS), Modifier.padding(top = 10.dp))
                            Row(Modifier.fillMaxWidth().padding(top = 12.dp).drawBehind {
                                drawLine(CD.w(.1f), Offset.Zero, Offset(size.width, 0f), 1.dp.toPx())
                            }.padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text("Total", Modifier.weight(1f), fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                                Text(usd(total), fontSize = 20.sp, fontWeight = FontWeight.ExtraBold)
                            }
                            Text("Promo codes and final delivery are applied at checkout.", Modifier.padding(top = 8.dp),
                                color = CD.w(.4f), fontSize = 12.sp)
                            Text("Continue shopping", Modifier.align(Alignment.CenterHorizontally).padding(top = 12.dp).press(onShop),
                                color = CD.w(.55f), fontSize = 14.sp)
                        }
                    }
                }
            }
        }
        if (lines.isNotEmpty()) Row(Modifier.align(Alignment.BottomCenter).padding(bottom = LocalChrome.current.bottom).fillMaxWidth()
            .background(CD.Bg.copy(alpha = .95f))
            .drawBehind { drawLine(CD.w(.1f), Offset.Zero, Offset(size.width, 0f), 1.dp.toPx()) }
            .padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 12.dp),
            verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.padding(end = 16.dp)) {
                Text("TOTAL", color = CD.w(.45f), fontSize = 11.sp, letterSpacing = .6.sp)
                Text(usd(total), fontSize = 18.sp, fontWeight = FontWeight.ExtraBold)
            }
            PrimaryButton("Checkout", Modifier.weight(1f), trailing = Lucide.ArrowRight, onClick = onCheckout)
        }
    }
}

@Composable
private fun SummaryRow(label: String, value: String, modifier: Modifier) {
    Row(modifier.fillMaxWidth()) {
        Text(label, Modifier.weight(1f), color = CD.w(.65f), fontSize = 14.sp)
        Text(value, color = CD.w(.65f), fontSize = 14.sp)
    }
}

@Composable
private fun CartRow(line: CartLine, modifier: Modifier, onOpen: () -> Unit, onQuantity: (Int) -> Unit) {
    Row(modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(CD.Card).border(1.dp, CD.w(.1f), RoundedCornerShape(16.dp))
        .padding(12.dp)) {
        Box(Modifier.size(96.dp).press(onOpen).clip(RoundedCornerShape(12.dp)).background(Color.Black.copy(alpha = .4f))
            .border(1.dp, CD.w(.05f), RoundedCornerShape(12.dp))) {
            Photo(line.photo, line.name, Modifier.matchParentSize())
        }
        Column(Modifier.weight(1f).padding(start = 12.dp).heightIn(min = 96.dp)) {
            Row {
                Text(line.name, Modifier.weight(1f).press(onOpen, scale = 1f), fontSize = 14.sp, lineHeight = 19.sp,
                    fontWeight = FontWeight.SemiBold, maxLines = 2)
                Box(Modifier.offset(4.dp, (-4).dp).size(32.dp).press({ onQuantity(0) }, scale = .9f).clip(RoundedCornerShape(8.dp)),
                    contentAlignment = Alignment.Center) {
                    Icon(Lucide.Trash, "Remove ${line.name}", Modifier.size(16.dp), tint = CD.w(.4f))
                }
            }
            if (line.colour.isNotBlank()) Text("Colour: ${line.colour}", Modifier.padding(top = 4.dp), color = CD.w(.6f), fontSize = 12.sp)
            if (line.option.isNotBlank()) Text(line.option, Modifier.padding(top = 4.dp), color = CD.w(.6f), fontSize = 12.sp)
            if (line.personalization.isNotBlank()) Row(Modifier.padding(top = 4.dp)) {
                Text("Name: ", color = CD.w(.6f), fontSize = 12.sp)
                Text(line.personalization, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
            Text("${usd(line.cents)} each", Modifier.padding(top = 4.dp), color = CD.w(.45f), fontSize = 12.sp)
            Spacer(Modifier.weight(1f).heightIn(min = 8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Row(Modifier.clip(RoundedCornerShape(12.dp)).background(CD.w(.04f)).border(1.dp, CD.w(.15f), RoundedCornerShape(12.dp)),
                    verticalAlignment = Alignment.CenterVertically) {
                    StepButton(Lucide.Minus, "Decrease", line.quantity > 1) { onQuantity(line.quantity - 1) }
                    Text("${line.quantity}", Modifier.widthIn(min = 32.dp), fontSize = 14.sp, fontWeight = FontWeight.SemiBold,
                        textAlign = TextAlign.Center)
                    StepButton(Lucide.Plus, "Increase", line.quantity < MAX_QUANTITY) { onQuantity(line.quantity + 1) }
                }
                Spacer(Modifier.weight(1f))
                Text(usd(line.cents * line.quantity), color = CD.Clay, fontSize = 16.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun StepButton(icon: ImageVector, label: String, enabled: Boolean, onClick: () -> Unit) {
    Box(Modifier.size(36.dp).press(onClick, enabled, .9f), contentAlignment = Alignment.Center) {
        Icon(icon, label, Modifier.size(16.dp), tint = CD.w(if (enabled) .8f else .25f))
    }
}

// ── About and contact ──────────────────────────────────────────────────────────────────

@Composable
internal fun AboutScreen(products: List<Product>?, state: LazyListState, onShop: () -> Unit, onQuote: () -> Unit,
    onTarget: (String) -> Unit) {
    val showcase = listOf("full-scale-retractable-katana", "qr-payment-stand", "halloween-coffin-lantern", "minecraft-armor-stand")
        .mapNotNull { slug -> products?.firstOrNull { it.slug == slug } }
    val actions = LocalShopActions.current
    LazyColumn(Modifier.fillMaxSize(), state, contentPadding = PaddingValues(start = 16.dp, end = 16.dp,
        bottom = LocalChrome.current.bottom + 24.dp)) {
        item {
            Column(Modifier.padding(top = LocalChrome.current.top + 8.dp)) {
                Text("ABOUT US", color = CD.Clay, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, letterSpacing = .2.em)
                Text("A 3D printing studio in Lebanon", Modifier.padding(top = 12.dp), fontSize = 36.sp, lineHeight = 39.sp,
                    fontWeight = FontWeight.ExtraBold, letterSpacing = Tight)
                Text("Creative Dimensions turns ideas into things you can actually hold, use, gift or display. We care about clean design, solid print quality and custom work that fits real use, not just cool renders.",
                    Modifier.padding(top = 20.dp), color = CD.w(.7f), fontSize = 16.sp, lineHeight = 26.sp)
                Text("Have an STL file? Perfect. Don’t have one? Send a photo, sketch or reference and we’ll help you shape it: the right size, material and colour, printed so it comes out strong and clean.",
                    Modifier.padding(top = 16.dp), color = CD.w(.6f), fontSize = 16.sp, lineHeight = 26.sp)
                Row(Modifier.padding(top = 28.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    SecondaryButton("Browse the shop", Modifier.weight(1f), horizontal = 12.dp, onClick = onShop)
                    PrimaryButton("Start a custom order", Modifier.weight(1.2f), onClick = onQuote)
                }
            }
        }
        if (showcase.isNotEmpty()) item {
            Row(Modifier.padding(top = 40.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                listOf(0, 1).forEach { col ->
                    Column(Modifier.weight(1f).padding(top = if (col == 1) 24.dp else 0.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        showcase.filterIndexed { i, _ -> i % 2 == col }.forEach { p ->
                            Box(Modifier.fillMaxWidth().aspectRatio(1f).press({ actions?.open?.invoke(p) }, scale = .98f)
                                .clip(RoundedCornerShape(24.dp)).border(1.dp, CD.w(.1f), RoundedCornerShape(24.dp))) {
                                Photo(p.photos.firstOrNull(), p.name, Modifier.matchParentSize())
                                Text(p.name, Modifier.align(Alignment.BottomStart).fillMaxWidth()
                                    .background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = .8f))))
                                    .padding(start = 12.dp, end = 12.dp, bottom = 12.dp, top = 32.dp),
                                    color = CD.w(.9f), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }
            }
        }
        item {
            Column(Modifier.padding(top = 56.dp)) {
                Text("What we make", fontSize = 24.sp, lineHeight = 32.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = Tight)
                Text("Clean, durable FDM prints. If you’re not sure what will work, we’ll steer the design toward something that prints well and holds up.",
                    Modifier.padding(top = 8.dp), color = CD.w(.6f), fontSize = 16.sp, lineHeight = 24.sp)
                AboutList("FOR PEOPLE", listOf("Figurines, props and collectibles", "Gifts with names, dates or inside jokes",
                    "Car keychains and everyday accessories", "Desk pieces, stands and organisers"))
                AboutList("FOR BUSINESSES", listOf("Branded stands, signs and logo pieces", "QR payment stands and counter displays",
                    "Small batches for events and launches", "Custom parts and prototypes from your files"))
            }
        }
        item {
            Column(Modifier.padding(top = 56.dp)) {
                Text("How we work", fontSize = 24.sp, lineHeight = 32.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = Tight)
                Text("From a rough idea to a finished piece.", Modifier.padding(top = 8.dp), color = CD.w(.6f), fontSize = 16.sp)
                listOf(
                    "Send the idea" to "An STL file, a photo, a sketch or a reference link. Anything that shows what you want.",
                    "We plan and quote" to "We confirm size, material and colour, then send a clear price and timing.",
                    "You see a preview" to "We check the details with you before anything is printed.",
                    "Printed and delivered" to "Printed with care, cleaned up, and ready for pickup or delivery across Lebanon.",
                ).forEachIndexed { i, (title, text) ->
                    Row(Modifier.padding(top = 24.dp)) {
                        Text("0${i + 1}", Modifier.width(52.dp), color = CD.w(.15f), fontSize = 30.sp, lineHeight = 30.sp,
                            fontWeight = FontWeight.ExtraBold)
                        Column {
                            Text(title, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                            Text(text, Modifier.padding(top = 4.dp), color = CD.w(.6f), fontSize = 14.sp, lineHeight = 20.sp)
                        }
                    }
                }
            }
        }
        item { CustomOrderBand(onQuote, Modifier.padding(top = 56.dp)) }
        item {
            Column(Modifier.fillMaxWidth().padding(top = 24.dp), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SmallLink(Lucide.Instagram, "@creativedimensions.lb") { onTarget("link:$INSTAGRAM") }
                SmallLink(Lucide.Message, "+961 70 304 007") { onTarget("link:$WHATSAPP") }
            }
        }
    }
}

@Composable
private fun AboutList(title: String, items: List<String>) {
    Text(title, Modifier.padding(top = 24.dp, bottom = 4.dp), color = CD.Clay, fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
        letterSpacing = .1.em)
    items.forEach { text ->
        Text(text, Modifier.fillMaxWidth().drawBehind {
            drawLine(CD.w(.08f), Offset(0f, size.height), Offset(size.width, size.height), 1.dp.toPx())
        }.padding(vertical = 14.dp), color = CD.w(.85f), fontSize = 15.sp)
    }
}

@Composable
private fun SmallLink(icon: ImageVector, text: String, onClick: () -> Unit) {
    Row(Modifier.press(onClick).clip(RoundedCornerShape(50)).background(CD.w(.04f)).border(1.dp, CD.w(.12f), RoundedCornerShape(50))
        .padding(horizontal = 14.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(16.dp), tint = CD.w(.8f))
        Spacer(Modifier.width(8.dp))
        Text(text, color = CD.w(.85f), fontSize = 13.sp)
    }
}

@Composable
internal fun ContactScreen(state: LazyListState, onQuote: () -> Unit, onTarget: (String) -> Unit) {
    LazyColumn(Modifier.fillMaxSize(), state, contentPadding = PaddingValues(start = 16.dp, end = 16.dp,
        bottom = LocalChrome.current.bottom + 24.dp)) {
        item {
            Column(Modifier.padding(top = LocalChrome.current.top + 8.dp)) {
                Text("Get in touch", fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = Tight)
                Text("Questions, custom pieces or business orders. Reach us whichever way suits you.", Modifier.padding(top = 8.dp),
                    color = CD.w(.6f), fontSize = 14.sp, lineHeight = 20.sp)
                Column(Modifier.padding(top = 24.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(CD.Clay.copy(alpha = .07f))
                    .border(1.dp, CD.Clay.copy(alpha = .3f), RoundedCornerShape(16.dp)).padding(16.dp)) {
                    Row {
                        Box(Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)).background(CD.Clay.copy(alpha = .15f)),
                            contentAlignment = Alignment.Center) { Icon(Lucide.Sparkles, null, Modifier.size(18.dp), tint = CD.Clay) }
                        Column(Modifier.padding(start = 12.dp)) {
                            Text("Want something made?", fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
                            Text("Send a photo, sketch or idea and we’ll get back to you with a preview and a price.",
                                Modifier.padding(top = 2.dp), color = CD.w(.6f), fontSize = 14.sp, lineHeight = 20.sp)
                        }
                    }
                    PrimaryButton("Get a Quote", Modifier.fillMaxWidth().padding(top = 16.dp), radius = 12.dp, onClick = onQuote)
                }
                Column(Modifier.padding(top = 16.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(CD.w(.03f))
                    .border(1.dp, CD.w(.1f), RoundedCornerShape(16.dp))) {
                    ContactRow(Lucide.Message, "WhatsApp", "+961 70 304 007 · fastest reply", Modifier.background(CD.WhatsApp), CD.WhatsAppInk) {
                        onTarget("link:$WHATSAPP?text=" + Uri.encode("Hi Creative Dimensions, I want to ask about..."))
                    }
                    ContactRow(Lucide.Phone, "Call", "+961 70 304 007", Modifier.background(CD.w(.1f)), Color.White) {
                        onTarget("link:tel:+96170304007")
                    }
                    ContactRow(Lucide.Instagram, "Instagram", "@creativedimensions.lb", Modifier.background(CD.Instagram), Color.White) {
                        onTarget("link:$INSTAGRAM")
                    }
                    ContactRow(Lucide.Mail, "Email", "support@creativedimensionslb.com", Modifier.background(CD.w(.1f)), Color.White, last = true) {
                        onTarget("link:mailto:support@creativedimensionslb.com")
                    }
                }
                Text("Based in Lebanon · Delivery across Lebanon", Modifier.fillMaxWidth().padding(top = 16.dp), color = CD.w(.4f),
                    fontSize = 12.sp, textAlign = TextAlign.Center)
            }
        }
    }
}

@Composable
private fun ContactRow(icon: ImageVector, label: String, detail: String, iconBg: Modifier, tint: Color, last: Boolean = false,
    onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().press(onClick, scale = .99f).drawBehind {
        if (!last) drawLine(CD.w(.07f), Offset(0f, size.height), Offset(size.width, size.height), 1.dp.toPx())
    }.padding(horizontal = 16.dp, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)).then(iconBg), contentAlignment = Alignment.Center) {
            Icon(icon, null, Modifier.size(18.dp), tint = tint)
        }
        Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
            Text(label, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            Text(detail, color = CD.w(.55f), fontSize = 12.sp, maxLines = 1)
        }
        Icon(Lucide.ChevronRight, null, Modifier.size(16.dp), tint = CD.w(.3f))
    }
}

// ── Sheets: custom request, checkout and sign-in ───────────────────────────────────────

private val projectTypes = listOf("Custom part / prototype", "Business / branded", "Prop / cosplay", "Gift / personal", "Other")

@Composable
private fun SiteSheet(onDismiss: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(onDismiss, sheetState = state, containerColor = CD.Sheet, scrimColor = Color.Black.copy(alpha = .75f),
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp), dragHandle = null, contentWindowInsets = { WindowInsets(0) }) {
        Column(Modifier.border(1.dp, CD.w(.1f), RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)).navigationBarsPadding().imePadding(),
            content = content)
    }
}

@Composable
private fun SheetHeader(title: String, subtitle: String, context: String?, onClose: () -> Unit) {
    Row(Modifier.fillMaxWidth().drawBehind {
        drawLine(CD.w(.07f), Offset(0f, size.height), Offset(size.width, size.height), 1.dp.toPx())
    }.padding(start = 20.dp, end = 20.dp, top = 20.dp, bottom = 14.dp)) {
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 18.sp, lineHeight = 26.sp, fontWeight = FontWeight.Bold, letterSpacing = Tight)
            Text(subtitle, Modifier.padding(top = 2.dp), color = CD.w(.55f), fontSize = 13.sp)
            if (context != null) Text("About: $context", Modifier.padding(top = 8.dp).clip(RoundedCornerShape(50))
                .background(CD.Clay.copy(alpha = .1f)).border(1.dp, CD.Clay.copy(alpha = .3f), RoundedCornerShape(50))
                .padding(horizontal = 10.dp, vertical = 4.dp), color = Color(0xFFFFB59B), fontSize = 12.sp, maxLines = 1)
        }
        Box(Modifier.press(onClose, scale = .9f).clip(RoundedCornerShape(12.dp)).background(CD.w(.05f))
            .border(1.dp, CD.w(.12f), RoundedCornerShape(12.dp)).padding(8.dp)) {
            Icon(Lucide.Close, "Close", Modifier.size(18.dp), tint = CD.w(.7f))
        }
    }
}

@Composable
private fun FieldLabel(text: String) =
    Text(text.uppercase(), color = CD.w(.55f), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, letterSpacing = .6.sp)

@Composable
private fun SheetInput(value: String, onValue: (String) -> Unit, placeholder: String, modifier: Modifier = Modifier,
    minHeight: Int = 0, number: Boolean = false) {
    var focused by remember { mutableStateOf(false) }
    Box(modifier.padding(top = 6.dp).fillMaxWidth().heightIn(min = minHeight.dp).clip(RoundedCornerShape(12.dp))
        .background(CD.w(if (focused) .06f else .04f)).border(1.dp, if (focused) CD.Clay.copy(alpha = .6f) else CD.w(.12f), RoundedCornerShape(12.dp))
        .padding(horizontal = 14.dp, vertical = 10.dp)) {
        if (value.isEmpty()) Text(placeholder, color = CD.w(.3f), fontSize = 14.sp, lineHeight = 20.sp)
        BasicTextField(value, onValue, Modifier.fillMaxWidth().onFocus { focused = it }, singleLine = minHeight == 0,
            textStyle = TextStyle(color = Color.White, fontSize = 14.sp, lineHeight = 20.sp, fontFamily = Geist),
            cursorBrush = SolidColor(CD.Clay),
            keyboardOptions = if (number) KeyboardOptions(keyboardType = KeyboardType.Number) else KeyboardOptions.Default)
    }
}

/** The custom request popup (CustomRequestModal.tsx). */
@Composable
internal fun QuoteSheet(about: String?, aboutUrl: String?, onSend: (String) -> Boolean, onDismiss: () -> Unit) {
    var type by rememberSaveable { mutableStateOf<String?>(null) }
    var details by rememberSaveable { mutableStateOf("") }
    var size by rememberSaveable { mutableStateOf("") }
    var quantity by rememberSaveable { mutableStateOf("") }
    var neededBy by rememberSaveable { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    SiteSheet(onDismiss) {
        SheetHeader("Tell us about your project", "We’ll reply on WhatsApp with questions and a quote.", about, onDismiss)
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Column {
                FieldLabel("What do you need?")
                FlowRow(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    projectTypes.forEach { t ->
                        val on = type == t
                        Text(t, Modifier.press({ type = if (on) null else t }).clip(RoundedCornerShape(50))
                            .background(if (on) CD.Clay else CD.w(.04f)).border(1.dp, if (on) CD.Clay else CD.w(.12f), RoundedCornerShape(50))
                            .padding(horizontal = 12.dp, vertical = 6.dp), color = if (on) CD.Ink else CD.w(.75f), fontSize = 13.sp,
                            fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal)
                    }
                }
            }
            Column {
                FieldLabel("Describe it")
                SheetInput(details, { details = it.take(1500); error = null },
                    "What is it, what's it for, colours, logo or text, material if you know it…", minHeight = 84)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Column(Modifier.weight(1f)) { FieldLabel("Size"); SheetInput(size, { size = it.take(60) }, "20 × 10 cm") }
                Column(Modifier.weight(1f)) { FieldLabel("Quantity"); SheetInput(quantity, { quantity = it.filter(Char::isDigit).take(6) }, "1", number = true) }
                Column(Modifier.weight(1f)) { FieldLabel("Needed by"); SheetInput(neededBy, { neededBy = it.take(60) }, "Flexible") }
            }
            Column {
                FieldLabel("Photos, sketches or 3D files")
                Row(Modifier.padding(top = 8.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(CD.w(.03f))
                    .dashedBorder16().padding(horizontal = 16.dp, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Lucide.ImagePlus, null, Modifier.size(22.dp), tint = CD.Clay)
                    Column(Modifier.padding(start = 12.dp)) {
                        Text("Attach them in WhatsApp", color = CD.w(.85f), fontSize = 14.sp, fontWeight = FontWeight.Medium)
                        Text("Your request opens in the chat. Add JPG, PNG, STL, 3MF, OBJ or ZIP there.", color = CD.w(.4f), fontSize = 12.sp)
                    }
                }
            }
            error?.let {
                Text(it, Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(0x1AEF4444))
                    .border(1.dp, Color(0x40EF4444), RoundedCornerShape(16.dp)).padding(horizontal = 16.dp, vertical = 12.dp),
                    color = Color(0xFFFECACA), fontSize = 14.sp)
            }
        }
        Column(Modifier.fillMaxWidth().drawBehind {
            drawLine(CD.w(.07f), Offset.Zero, Offset(this.size.width, 0f), 1.dp.toPx())
        }.padding(horizontal = 20.dp, vertical = 14.dp)) {
            PrimaryButton("Send on WhatsApp", Modifier.fillMaxWidth(), color = CD.WhatsApp, ink = CD.WhatsAppInk, icon = Lucide.Message) {
                if (details.isBlank() && type == null) { error = "Tell us a little about what you need first."; return@PrimaryButton }
                val lines = mutableListOf("*New custom request*")
                type?.let { lines += "*Type:* $it" }
                if (about != null) lines += "*About:* $about" + (aboutUrl?.let { " ($it)" } ?: "")
                if (details.isNotBlank()) lines += listOf("", "*Details:*", details.trim())
                val specs = listOfNotNull(size.trim().takeIf { it.isNotEmpty() }?.let { "*Size:* $it" },
                    quantity.trim().takeIf { it.isNotEmpty() }?.let { "*Quantity:* $it" },
                    neededBy.trim().takeIf { it.isNotEmpty() }?.let { "*Needed by:* $it" })
                if (specs.isNotEmpty()) lines += listOf("") + specs
                if (onSend(lines.joinToString("\n"))) onDismiss() else error = "Couldn’t open WhatsApp on this phone."
            }
            Text("Opens WhatsApp with your request filled in. Review it and hit send.", Modifier.fillMaxWidth().padding(top = 8.dp),
                color = CD.w(.4f), fontSize = 12.sp, textAlign = TextAlign.Center)
        }
    }
}

private fun Modifier.dashedBorder16() = drawBehind {
    val stroke = androidx.compose.ui.graphics.drawscope.Stroke(1.dp.toPx(),
        pathEffect = androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 4.dp.toPx())))
    drawRoundRect(CD.w(.15f), style = stroke, cornerRadius = androidx.compose.ui.geometry.CornerRadius(16.dp.toPx()))
}

internal fun orderMessage(lines: List<CartLine>): String {
    val subtotal = lines.sumOf { it.cents * it.quantity }
    return buildString {
        appendLine("*New order (Android app)*")
        appendLine()
        lines.forEach { l ->
            appendLine("• ${l.quantity}× ${l.name} — ${usd(l.cents * l.quantity)}")
            val extra = listOfNotNull(l.colour.takeIf { it.isNotBlank() }?.let { "Colour: $it" }, l.option.takeIf { it.isNotBlank() },
                l.personalization.takeIf { it.isNotBlank() }?.let { "Name: $it" })
            if (extra.isNotEmpty()) appendLine("   ${extra.joinToString(" · ")}")
        }
        appendLine()
        appendLine("Subtotal: ${usd(subtotal)}")
        appendLine("Delivery (Lebanon): ${usd(DELIVERY_CENTS)}")
        append("*Total: ${usd(subtotal + DELIVERY_CENTS)}*")
    }
}

@Composable
internal fun CheckoutSheet(lines: List<CartLine>, onSend: (String) -> Boolean, onDismiss: () -> Unit) {
    var error by remember { mutableStateOf(false) }
    SiteSheet(onDismiss) {
        SheetHeader("Place your order", "We’ll confirm delivery and payment with you on WhatsApp.", null, onDismiss)
        Column(Modifier.padding(20.dp)) {
            lines.forEach { l ->
                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Text("${l.quantity}× ${l.name}", Modifier.weight(1f), color = CD.w(.8f), fontSize = 14.sp, maxLines = 1)
                    Text(usd(l.cents * l.quantity), color = CD.w(.8f), fontSize = 14.sp)
                }
            }
            Row(Modifier.fillMaxWidth().padding(top = 12.dp).drawBehind {
                drawLine(CD.w(.1f), Offset.Zero, Offset(size.width, 0f), 1.dp.toPx())
            }.padding(top = 12.dp)) {
                Text("Total with delivery", Modifier.weight(1f), fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                Text(usd(lines.sumOf { it.cents * it.quantity } + DELIVERY_CENTS), fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
            }
            Text("In-app card checkout and order tracking come with sign-in in the next beta. For now your order goes straight to us on WhatsApp.",
                Modifier.padding(top = 16.dp), color = CD.w(.5f), fontSize = 13.sp, lineHeight = 19.sp)
            if (error) Text("Couldn’t open WhatsApp on this phone.", Modifier.padding(top = 8.dp), color = CD.Clay, fontSize = 13.sp)
            PrimaryButton("Send order on WhatsApp", Modifier.fillMaxWidth().padding(top = 16.dp), color = CD.WhatsApp,
                ink = CD.WhatsAppInk, icon = Lucide.Message) { if (onSend(orderMessage(lines))) onDismiss() else error = true }
        }
    }
}

@Composable
internal fun SignInSheet(onWhatsApp: () -> Unit, onDismiss: () -> Unit) {
    SiteSheet(onDismiss) {
        SheetHeader("Your account", "Same Creative Dimensions account as the website.", null, onDismiss)
        Column(Modifier.padding(20.dp)) {
            Box(Modifier.size(56.dp).clip(CircleShape).background(CD.Clay.copy(alpha = .12f)), contentAlignment = Alignment.Center) {
                Icon(Lucide.User, null, Modifier.size(24.dp), tint = CD.Clay)
            }
            Text("Sign-in is coming in the next beta", Modifier.padding(top = 16.dp), fontSize = 18.sp, fontWeight = FontWeight.Bold)
            Text("It’s being connected to your existing shop account with the security fixes it needs first. Your cart and favourites are already saved on this phone.",
                Modifier.padding(top = 6.dp), color = CD.w(.6f), fontSize = 14.sp, lineHeight = 20.sp)
            SecondaryButton("Ask about an order on WhatsApp", Modifier.fillMaxWidth().padding(top = 20.dp), fill = CD.w(.06f),
                onClick = onWhatsApp)
        }
    }
}
