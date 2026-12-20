@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.creativedimensionslb.shop

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.util.UUID

// ── Shared bits ────────────────────────────────────────────────────────────────────────

@Composable
internal fun ErrorBox(text: String) {
    Text(text, Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(0x1AEF4444))
        .border(1.dp, Color(0x40EF4444), RoundedCornerShape(16.dp)).padding(horizontal = 16.dp, vertical = 12.dp),
        color = Color(0xFFFECACA), fontSize = 14.sp, lineHeight = 20.sp)
}

@Composable
private fun BusyButton(text: String, busy: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(modifier) {
        PrimaryButton(if (busy) "" else text, Modifier.fillMaxWidth()) { if (!busy) onClick() }
        if (busy) CircularProgressIndicator(Modifier.align(Alignment.Center).size(20.dp), color = CD.Ink, strokeWidth = 2.dp)
    }
}

@Composable
private fun SheetFooter(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().drawBehind {
        drawLine(CD.w(.07f), Offset.Zero, Offset(size.width, 0f), 1.dp.toPx())
    }.padding(horizontal = 20.dp, vertical = 14.dp), content = content)
}

@Composable
internal fun StatusBadge(status: String, modifier: Modifier = Modifier) {
    val (fg, bg) = when (status.lowercase()) {
        "pending" -> Color(0xFFFDE68A) to Color(0x1AFCD34D)
        "confirmed" -> Color(0xFFBAE6FD) to Color(0x1A7DD3FC)
        "processing" -> Color(0xFFDDD6FE) to Color(0x1AC4B5FD)
        "shipped" -> Color(0xFFFFB59B) to CD.Clay.copy(alpha = .1f)
        "delivered" -> Color(0xFFA7F3D0) to Color(0x1A6EE7B7)
        "cancelled" -> Color(0xFFFECACA) to Color(0x1AFCA5A5)
        else -> CD.w(.75f) to CD.w(.05f)
    }
    Text(statusLabel(status), modifier.clip(RoundedCornerShape(50)).background(bg).border(1.dp, fg.copy(alpha = .3f), RoundedCornerShape(50))
        .padding(horizontal = 10.dp, vertical = 3.dp), color = fg, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
}

// ── Sign in / create account ───────────────────────────────────────────────────────────

/** The website's password policy (Supabase): checked live while creating an account. */
private val PASSWORD_RULES = listOf<Pair<String, (String) -> Boolean>>(
    "At least 8 characters" to { it.length >= 8 },
    "A lowercase letter" to { p -> p.any { it.isLowerCase() } },
    "A capital letter" to { p -> p.any { it.isUpperCase() } },
    "A number" to { p -> p.any { it.isDigit() } },
)

@Composable
internal fun SignInSheet(account: ShopAccount, reason: String?, googleError: String?, linkMessage: String?, linkEmail: String,
    onGoogle: () -> Unit, onSignedIn: (Session) -> Unit, onForgot: () -> Unit, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    var creating by rememberSaveable { mutableStateOf(false) }
    var email by rememberSaveable { mutableStateOf(linkEmail) }
    var password by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<ShopError?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var sentTo by rememberSaveable { mutableStateOf<String?>(null) }
    // An email link that couldn't sign in: go to the Sign in tab with the email filled in, ready for the password.
    var linkHandled by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(linkMessage) {
        if (linkMessage == null || linkMessage == linkHandled) return@LaunchedEffect
        linkHandled = linkMessage
        creating = false; sentTo = null; error = null; notice = null; password = ""
        if (linkEmail.isNotBlank()) email = linkEmail
    }
    val mail = email.trim()
    val validEmail = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$").matches(mail)
    val strong = PASSWORD_RULES.all { it.second(password) }

    fun switchTo(create: Boolean) { creating = create; error = null; notice = null }

    fun submit() {
        error = when {
            !validEmail -> ShopError("Enter a valid email address.")
            password.isEmpty() -> ShopError("Enter your password.")
            creating && !strong -> ShopError("Your password needs everything in the list below it.")
            else -> null
        }
        if (error != null) return
        busy = true; notice = null
        scope.launch {
            try {
                if (creating) {
                    val needsConfirm = account.signUp(mail, password)
                    if (needsConfirm) sentTo = mail else account.session?.let(onSignedIn)
                } else onSignedIn(account.signIn(mail, password))
            } catch (e: CancellationException) { throw e } catch (e: ShopError) { error = e } catch (e: Exception) {
                error = ShopError("Something went wrong. Please try again.")
            } finally { busy = false }
        }
    }

    fun resend(to: String) {
        busy = true
        scope.launch {
            try { account.resendConfirmation(to); notice = "We sent a new confirmation email to $to."; error = null }
            catch (e: CancellationException) { throw e } catch (e: ShopError) { error = e } catch (e: Exception) {
                error = ShopError("Couldn’t send the email. Please try again.")
            } finally { busy = false }
        }
    }

    SiteSheet(onDismiss) {
        SheetHeader(if (creating) "Create your account" else "Welcome back", "One account for the app and the website.", null, onDismiss)
        if (sentTo != null) {
            Column(Modifier.padding(20.dp)) {
                Box(Modifier.size(56.dp).clip(CircleShape).background(CD.Clay.copy(alpha = .12f)), contentAlignment = Alignment.Center) {
                    Icon(Lucide.Mail, null, Modifier.size(24.dp), tint = CD.Clay)
                }
                Text("Check your email", Modifier.padding(top = 16.dp), fontSize = 18.sp, fontWeight = FontWeight.Bold)
                Text("We sent a confirmation link to $sentTo. Open it on this phone and the app signs you in. " +
                    "It can take a minute to arrive, and it may land in Spam.",
                    Modifier.padding(top = 6.dp), color = CD.w(.6f), fontSize = 14.sp, lineHeight = 20.sp)
                notice?.let { Text(it, Modifier.padding(top = 12.dp), color = CD.Clay, fontSize = 13.sp, lineHeight = 18.sp) }
                error?.let { Box(Modifier.padding(top = 12.dp)) { ErrorBox(it.message.orEmpty()) } }
                BusyButton("Resend the email", busy, Modifier.fillMaxWidth().padding(top = 20.dp)) { sentTo?.let(::resend) }
                SecondaryButton("Back to sign in", Modifier.fillMaxWidth().padding(top = 10.dp), fill = CD.w(.06f)) {
                    switchTo(false); sentTo = null; password = ""
                }
            }
            return@SiteSheet
        }
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)) {
            // Two clear tabs so new customers see straight away they can create an account.
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(CD.w(.06f)).padding(4.dp)) {
                listOf(false to "Sign in", true to "Create account").forEach { (create, label) ->
                    val on = creating == create
                    Box(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).background(if (on) CD.Clay else Color.Transparent)
                        .press({ if (!busy) switchTo(create) }).padding(vertical = 10.dp), contentAlignment = Alignment.Center) {
                        Text(label, color = if (on) CD.Ink else CD.w(.7f), fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
            linkMessage?.let { ErrorBox(it) }
            reason?.let { Text(it, color = CD.w(.7f), fontSize = 14.sp, lineHeight = 20.sp) }
            Column { FieldLabel("Email"); SheetInput(email, { email = it.take(254); error = null }, "you@example.com", keyboard = KeyboardType.Email) }
            Column {
                FieldLabel("Password")
                SheetInput(password, { password = it.take(128); error = null }, if (creating) "Create a password" else "Your password",
                    password = true)
                if (creating) Column(Modifier.padding(top = 10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    PASSWORD_RULES.forEach { (label, ok) ->
                        val met = ok(password)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(16.dp).clip(CircleShape).background(if (met) Color(0xFF22C55E) else CD.w(.12f)),
                                contentAlignment = Alignment.Center) {
                                if (met) Text("✓", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            }
                            Text(label, Modifier.padding(start = 8.dp), color = if (met) CD.w(.85f) else CD.w(.5f), fontSize = 13.sp)
                        }
                    }
                } else Text("Forgot password?", Modifier.padding(top = 8.dp).press(onForgot), color = CD.Clay, fontSize = 13.sp,
                    fontWeight = FontWeight.Medium)
            }
            notice?.let { Text(it, color = CD.Clay, fontSize = 13.sp, lineHeight = 18.sp) }
            error?.let { e ->
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    ErrorBox(e.message.orEmpty())
                    when (e.code) {
                        "invalid_credentials" -> if (!creating) Text("New here? Create an account →",
                            Modifier.press({ switchTo(true) }), color = CD.Clay, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                        "user_already_exists" -> Text("Sign in instead →", Modifier.press({ switchTo(false) }),
                            color = CD.Clay, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                        "email_not_confirmed" -> Text("Resend the confirmation email →", Modifier.press({ if (validEmail) resend(mail) }),
                            color = CD.Clay, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
            BusyButton(if (creating) "Create account" else "Sign in", busy, Modifier.fillMaxWidth().padding(top = 4.dp)) { submit() }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.weight(1f).height(1.dp).background(CD.w(.1f)))
                Text("or", Modifier.padding(horizontal = 12.dp), color = CD.w(.45f), fontSize = 12.sp)
                Box(Modifier.weight(1f).height(1.dp).background(CD.w(.1f)))
            }
            Image(painterResource(R.drawable.sign_in_with_google), "Continue with Google",
                Modifier.align(Alignment.CenterHorizontally).size(width = 216.dp, height = 48.dp).clip(RoundedCornerShape(6.dp))
                    .press({ if (!busy) onGoogle() }))
            googleError?.let { ErrorBox(it) }
        }
    }
}

// ── Address form ───────────────────────────────────────────────────────────────────────

@Composable
private fun AddressFields(value: Address, onValue: (Address) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.weight(1f)) { FieldLabel("Label"); SheetInput(value.label, { onValue(value.copy(label = it.take(40))) }, "Home, Work…") }
            Column(Modifier.weight(1f)) { FieldLabel("Phone"); SheetInput(value.phone, { onValue(value.copy(phone = it.take(30))) }, "+961 70 000 000", keyboard = KeyboardType.Phone) }
        }
        Column { FieldLabel("Full name"); SheetInput(value.fullName, { onValue(value.copy(fullName = it.take(100))) }, "Name for delivery") }
        Column { FieldLabel("Address"); SheetInput(value.line1, { onValue(value.copy(line1 = it.take(160))) }, "Street, building, floor") }
        Column { FieldLabel("Details (optional)"); SheetInput(value.line2, { onValue(value.copy(line2 = it.take(160))) }, "Landmark, apartment…") }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.weight(1f)) { FieldLabel("City"); SheetInput(value.city, { onValue(value.copy(city = it.take(80))) }, "Beirut") }
            Column(Modifier.weight(1f)) { FieldLabel("Region"); SheetInput(value.state, { onValue(value.copy(state = it.take(80))) }, "Mount Lebanon") }
            Column(Modifier.weight(.8f)) { FieldLabel("Postal code"); SheetInput(value.postalCode, { onValue(value.copy(postalCode = it.take(20))) }, "1100") }
        }
        Row(Modifier.press({ onValue(value.copy(isDefault = !value.isDefault)) }, scale = .99f), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(20.dp).clip(RoundedCornerShape(6.dp)).background(if (value.isDefault) CD.Clay else CD.w(.05f))
                .border(1.dp, if (value.isDefault) CD.Clay else CD.w(.2f), RoundedCornerShape(6.dp)), contentAlignment = Alignment.Center) {
                if (value.isDefault) Icon(Lucide.CheckBold, null, Modifier.size(12.dp), tint = CD.Ink)
            }
            Text("Use as my default address", Modifier.padding(start = 10.dp), color = CD.w(.75f), fontSize = 14.sp)
        }
    }
}

private fun Address.problem(): String? = when {
    fullName.isBlank() -> "Add the name for delivery."
    phone.isBlank() -> "Add a phone number so we can reach you."
    line1.isBlank() -> "Add the street and building."
    city.isBlank() -> "Add the city."
    state.isBlank() -> "Add the region."
    postalCode.isBlank() -> "Add a postal code."
    else -> null
}

@Composable
internal fun AddressSheet(account: ShopAccount, initial: Address, onSaved: (Address) -> Unit, onSessionEnded: () -> Unit, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    var form by remember { mutableStateOf(initial) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    SiteSheet(onDismiss) {
        SheetHeader(if (initial.id.isBlank()) "Add an address" else "Edit address", "Where should we deliver?", null, onDismiss)
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)) {
            AddressFields(form) { form = it; error = null }
            error?.let { ErrorBox(it) }
        }
        SheetFooter {
            BusyButton("Save address", busy, Modifier.fillMaxWidth()) {
                error = form.problem() ?: run {
                    busy = true
                    scope.launch {
                        try { onSaved(account.saveAddress(form.copy(label = form.label.ifBlank { "Home" }))) }
                        catch (e: CancellationException) { throw e }
                        catch (e: ShopError) { if (e.status == 401) onSessionEnded() else error = e.message }
                        finally { busy = false }
                    }
                    null
                }
            }
        }
    }
}

// ── Checkout ───────────────────────────────────────────────────────────────────────────

@Composable
internal fun CheckoutSheet(
    account: ShopAccount, signedIn: Boolean, lines: List<CartLine>, products: List<Product>,
    onSignIn: () -> Unit, onWhatsApp: (String) -> Boolean, onPlaced: (Order) -> Unit, onOpenOrder: (Order) -> Unit,
    onEnableUpdates: (() -> Unit)?, onSessionEnded: () -> Unit, onDismiss: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    // The total the shop confirmed after a price change; asked again if the order or promo changes.
    var confirmedTotal by remember { mutableStateOf<Long?>(null) }
    var addresses by remember { mutableStateOf<List<Address>?>(null) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var selected by remember { mutableStateOf("") }
    var editing by remember { mutableStateOf<Address?>(null) }
    var promoInput by remember { mutableStateOf("") }
    var promo by remember { mutableStateOf<Promo?>(null) }
    var promoMessage by remember { mutableStateOf<String?>(null) }
    var checkingPromo by remember { mutableStateOf(false) }
    var appPromo by remember { mutableStateOf<AppPromo?>(null) }
    var placing by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var placed by remember { mutableStateOf<Order?>(null) }
    var reload by remember { mutableIntStateOf(0) }

    LaunchedEffect(signedIn, reload) {
        if (!signedIn) return@LaunchedEffect
        loadError = null
        try {
            val list = account.addresses()
            addresses = list
            if (list.none { it.id == selected }) selected = (list.firstOrNull { it.isDefault } ?: list.firstOrNull())?.id.orEmpty()
        } catch (e: CancellationException) { throw e } catch (e: ShopError) {
            if (e.status == 401) onSessionEnded() else loadError = e.message
        }
    }

    LaunchedEffect(Unit) { appPromo = account.appPromo() }

    val subtotal = lines.sumOf { it.cents * it.quantity }
    val (discount, shipping, appDiscountWon) = checkoutDiscount(subtotal, DELIVERY_CENTS, promo, appPromo)
    val cartTotal = subtotal - discount + shipping
    LaunchedEffect(cartTotal, selected) { confirmedTotal = null }
    val total = confirmedTotal ?: cartTotal

    SiteSheet(onDismiss) {
        val done = placed
        if (done != null) {
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally) {
                Box(Modifier.padding(top = 8.dp).size(64.dp).clip(CircleShape).background(Color(0x1A6EE7B7)), contentAlignment = Alignment.Center) {
                    Icon(Lucide.CheckBold, null, Modifier.size(28.dp), tint = Color(0xFF6EE7B7))
                }
                Text("Order placed!", Modifier.padding(top = 16.dp), fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = Tight)
                Text("Thanks for your order. We’ll be in touch to confirm the details.", Modifier.padding(top = 6.dp),
                    color = CD.w(.6f), fontSize = 14.sp, textAlign = TextAlign.Center)
                Card(Modifier.padding(top = 20.dp).fillMaxWidth(), RoundedCornerShape(16.dp), fill = CD.w(.03f)) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        DetailRow("Order", done.number.ifBlank { done.id })
                        if (done.invoiceNumber.isNotBlank()) DetailRow("Invoice", done.invoiceNumber)
                        DetailRow("Total", usd(done.totalCents))
                    }
                }
                if (onEnableUpdates != null) SecondaryButton("Get updates about this order?", Modifier.fillMaxWidth().padding(top = 16.dp),
                    onClick = onEnableUpdates)
                PrimaryButton("Track order", Modifier.fillMaxWidth().padding(top = 20.dp)) { onOpenOrder(done) }
                SecondaryButton("Keep shopping", Modifier.fillMaxWidth().padding(top = 10.dp), fill = CD.w(.06f), onClick = onDismiss)
            }
            return@SiteSheet
        }

        SheetHeader("Checkout", if (signedIn) "Delivery across Lebanon. We confirm the details with you." else "Sign in to place your order.", null, onDismiss)
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp)) {
            if (!signedIn) {
                Text("Your order goes to your Creative Dimensions account so you can track it here and on the website.",
                    color = CD.w(.65f), fontSize = 14.sp, lineHeight = 20.sp)
            } else Column {
                FieldLabel("Deliver to")
                val list = addresses
                when {
                    loadError != null -> Column(Modifier.padding(top = 8.dp)) {
                        ErrorBox(loadError!!)
                        Text("Try again", Modifier.padding(top = 8.dp).press({ reload++ }), color = CD.Clay, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    }
                    list == null -> Bone(Modifier.padding(top = 8.dp).fillMaxWidth().height(72.dp), 16.dp)
                    else -> Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        list.forEach { a ->
                            val on = a.id == selected
                            Row(Modifier.fillMaxWidth().press({ selected = a.id }, scale = .99f).clip(RoundedCornerShape(16.dp))
                                .background(if (on) CD.Clay.copy(alpha = .08f) else CD.w(.03f))
                                .border(1.dp, if (on) CD.Clay.copy(alpha = .6f) else CD.w(.1f), RoundedCornerShape(16.dp))
                                .padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.size(18.dp).clip(CircleShape).border(2.dp, if (on) CD.Clay else CD.w(.3f), CircleShape),
                                    contentAlignment = Alignment.Center) { if (on) Box(Modifier.size(8.dp).clip(CircleShape).background(CD.Clay)) }
                                Column(Modifier.weight(1f).padding(start = 12.dp)) {
                                    Text(listOf(a.label, a.fullName).filter { it.isNotBlank() }.joinToString(" · "), fontSize = 14.sp,
                                        fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(a.oneLine(), color = CD.w(.55f), fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                    Text(a.phone, color = CD.w(.4f), fontSize = 12.sp)
                                }
                                Text("Edit", Modifier.press({ editing = a }).padding(8.dp), color = CD.w(.6f), fontSize = 13.sp)
                            }
                        }
                        Row(Modifier.fillMaxWidth().press({ editing = Address(isDefault = list.isEmpty()) }, scale = .99f)
                            .clip(RoundedCornerShape(16.dp)).dashedBorder().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Lucide.Plus, null, Modifier.size(18.dp), tint = CD.Clay)
                            Text(if (list.isEmpty()) "Add a delivery address" else "Add another address", Modifier.padding(start = 10.dp),
                                color = CD.w(.85f), fontSize = 14.sp, fontWeight = FontWeight.Medium)
                        }
                    }
                }
            }

            Column {
                FieldLabel("Your order")
                Column(Modifier.padding(top = 8.dp)) {
                    lines.forEach { l ->
                        Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                            Column(Modifier.weight(1f)) {
                                Text("${l.quantity}× ${l.name}", color = CD.w(.85f), fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                val extra = listOfNotNull(l.colour.ifBlank { null }, l.option.ifBlank { null }, l.personalization.ifBlank { null }?.let { "“$it”" })
                                if (extra.isNotEmpty()) Text(extra.joinToString(" · "), color = CD.w(.45f), fontSize = 12.sp, maxLines = 1)
                            }
                            Text(usd(l.cents * l.quantity), Modifier.padding(start = 12.dp), color = CD.w(.85f), fontSize = 14.sp)
                        }
                    }
                }
            }

            if (signedIn) Column {
                FieldLabel("Promo code")
                Row(verticalAlignment = Alignment.CenterVertically) {
                    SheetInput(promoInput, { promoInput = it.uppercase().filter { c -> c.isLetterOrDigit() || c == '-' || c == '_' }.take(40); promoMessage = null },
                        "Enter code", Modifier.weight(1f))
                    Spacer(Modifier.width(8.dp))
                    SecondaryButton(if (promo != null) "Remove" else if (checkingPromo) "…" else "Apply", Modifier.padding(top = 6.dp),
                        fill = CD.w(.08f), radius = 12.dp, vertical = 11.dp, horizontal = 16.dp) {
                        if (promo != null) { promo = null; promoInput = ""; promoMessage = null; return@SecondaryButton }
                        if (promoInput.isBlank() || checkingPromo) return@SecondaryButton
                        checkingPromo = true
                        scope.launch {
                            try {
                                val found = account.promo(promoInput)
                                if (found == null) promoMessage = "That code isn’t valid."
                                else {
                                    found.apply(subtotal, DELIVERY_CENTS)
                                    promo = found
                                    promoMessage = found.label.ifBlank { "Code ${found.code} applied." }
                                }
                            } catch (e: CancellationException) { throw e } catch (e: ShopError) { promoMessage = e.message } finally { checkingPromo = false }
                        }
                    }
                }
                promoMessage?.let { Text(it, Modifier.padding(top = 6.dp), color = if (promo != null) Color(0xFF6EE7B7) else CD.Clay, fontSize = 13.sp) }
            }

            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(CD.w(.03f)).border(1.dp, CD.w(.08f), RoundedCornerShape(16.dp))
                .padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                DetailRow("Subtotal", usd(subtotal))
                if (discount > 0) {
                    val pct = appPromo?.percent?.let { if (it % 1.0 == 0.0) it.toLong().toString() else it.toString() }.orEmpty()
                    DetailRow(if (appDiscountWon) "App discount ($pct%)" else "Discount", "−" + usd(discount))
                }
                if (appDiscountWon && promo != null) Text("The app discount saves you more, so it's used instead of your code.",
                    color = CD.w(.45f), fontSize = 12.sp, lineHeight = 17.sp)
                DetailRow("Delivery", if (shipping == 0L) "Free" else usd(shipping))
                Row(Modifier.fillMaxWidth().padding(top = 6.dp)) {
                    Text("Total", Modifier.weight(1f), fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                    Text(usd(total), fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                }
                Text("We’ll be in touch to confirm the details, delivery and payment before printing.", Modifier.padding(top = 4.dp),
                    color = CD.w(.45f), fontSize = 12.sp, lineHeight = 17.sp)
            }
            error?.let { ErrorBox(it) }
        }
        SheetFooter {
            if (!signedIn) {
                PrimaryButton("Sign in to order", Modifier.fillMaxWidth(), onClick = onSignIn)
                Text("Or send this order on WhatsApp", Modifier.fillMaxWidth().padding(top = 12.dp).press({ onWhatsApp(orderMessage(lines)) }),
                    color = CD.w(.55f), fontSize = 13.sp, textAlign = TextAlign.Center)
            } else BusyButton("Place order · ${usd(total)}", placing, Modifier.fillMaxWidth()) {
                if (selected.isBlank()) { error = "Add a delivery address first."; return@BusyButton }
                error = null
                placing = true
                scope.launch {
                    try {
                        val order = account.placeOrder(lines, products, selected, promo?.code.orEmpty(), total)
                        placed = order
                        onPlaced(order)
                    } catch (e: CancellationException) { throw e } catch (e: PriceChanged) {
                        confirmedTotal = e.totalCents
                        error = e.message
                    } catch (e: ShopError) {
                        if (e.status == 401) onSessionEnded() else error = e.message
                    } finally { placing = false }
                }
            }
        }
    }

    editing?.let { a ->
        AddressSheet(account, a, onSaved = { saved ->
            editing = null
            selected = saved.id
            reload++
        }, onSessionEnded = { editing = null; onSessionEnded() }) { editing = null }
    }
}

@Composable
private fun DetailRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth()) {
        Text(label, Modifier.weight(1f), color = CD.w(.55f), fontSize = 14.sp)
        Text(value, color = CD.w(.9f), fontSize = 14.sp, fontWeight = FontWeight.Medium)
    }
}

// ── Orders ─────────────────────────────────────────────────────────────────────────────

@Composable
internal fun OrdersScreen(orders: List<Order>?, error: String?, state: LazyListState, onOpen: (Order) -> Unit, onRetry: () -> Unit,
    onShop: () -> Unit) {
    val chrome = LocalChrome.current
    LazyColumn(Modifier.fillMaxSize(), state, contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = chrome.top + 16.dp,
        bottom = chrome.bottom + 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { Text("My orders", fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = Tight) }
        when {
            error != null && orders == null -> item { EmptyCard("Couldn’t load your orders", error, "Try again", onAction = onRetry) }
            orders == null -> items(3) { Bone(Modifier.fillMaxWidth().height(96.dp), 20.dp) }
            orders.isEmpty() -> item { EmptyCard("No orders yet", "When you place an order it shows up here.", "Browse the shop", onAction = onShop) }
            else -> items(orders, key = { it.id }) { o ->
                Card(Modifier.fillMaxWidth().press({ onOpen(o) }, scale = .99f), RoundedCornerShape(20.dp), fill = CD.Card) {
                    Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(56.dp).clip(RoundedCornerShape(14.dp)).background(CD.w(.04f))) {
                            Photo(o.items.firstOrNull()?.photo, null, Modifier.matchParentSize(), 200)
                        }
                        Column(Modifier.weight(1f).padding(horizontal = 14.dp)) {
                            Text(o.number.ifBlank { "Order" }, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                            Text("${orderDate(o.createdAt)} · ${o.items.sumOf { it.quantity }} item${if (o.items.sumOf { it.quantity } == 1) "" else "s"}",
                                color = CD.w(.5f), fontSize = 12.sp)
                            StatusBadge(o.status, Modifier.padding(top = 6.dp))
                        }
                        Text(usd(o.totalCents), fontSize = 15.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

@Composable
internal fun OrderScreen(order: Order, state: LazyListState, onWhatsApp: () -> Unit, onProduct: (String) -> Unit) {
    val chrome = LocalChrome.current
    val key = order.status.lowercase()
    val current = OrderSteps.indexOfFirst { it.first == key }.coerceAtLeast(0)
    LazyColumn(Modifier.fillMaxSize(), state, contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = chrome.top + 16.dp,
        bottom = chrome.bottom + 24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(order.number.ifBlank { "Order" }, fontSize = 26.sp, lineHeight = 32.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = Tight)
                    Text("Placed ${orderDate(order.createdAt)}", color = CD.w(.5f), fontSize = 13.sp)
                }
                StatusBadge(order.status)
            }
        }
        if (key != "cancelled") item {
            Card(Modifier.fillMaxWidth(), RoundedCornerShape(20.dp), fill = CD.Card) {
                Row(Modifier.padding(horizontal = 12.dp, vertical = 16.dp)) {
                    OrderSteps.forEachIndexed { i, (_, label) ->
                        val done = i < current || (i == current && key == "delivered")
                        val active = i == current && key != "delivered"
                        Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                            Box(Modifier.size(28.dp).clip(CircleShape).background(when { done -> CD.Clay; active -> CD.Clay.copy(alpha = .15f); else -> CD.w(.04f) })
                                .border(1.5.dp, if (done || active) CD.Clay else CD.w(.2f), CircleShape), contentAlignment = Alignment.Center) {
                                if (done) Icon(Lucide.CheckBold, null, Modifier.size(13.dp), tint = CD.Ink)
                                else Text("${i + 1}", color = if (active) Color.White else CD.w(.35f), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                            }
                            Text(label, Modifier.padding(top = 6.dp), color = if (active) Color.White else if (done) CD.w(.7f) else CD.w(.35f),
                                fontSize = 11.sp, fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1)
                        }
                    }
                }
            }
        }
        item {
            Card(Modifier.fillMaxWidth().animateContentSize(), RoundedCornerShape(20.dp), fill = CD.Card) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    FieldLabel("Items")
                    order.items.forEach { item ->
                        Row(Modifier.fillMaxWidth().press({ onProduct(item.productId) }, scale = .99f), verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(52.dp).clip(RoundedCornerShape(12.dp)).background(CD.w(.04f))) {
                                Photo(item.photo, null, Modifier.matchParentSize(), 200)
                            }
                            Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                                Text(item.name, fontSize = 14.sp, fontWeight = FontWeight.Medium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                Text("${item.quantity} × ${usd(item.unitCents)}" + if (item.details.isNotBlank()) " · ${item.details}" else "",
                                    color = CD.w(.5f), fontSize = 12.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            }
                            Text(usd(item.lineCents), fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                    Column(Modifier.fillMaxWidth().drawBehind { drawLine(CD.w(.08f), Offset.Zero, Offset(size.width, 0f), 1.dp.toPx()) }
                        .padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        DetailRow("Subtotal", usd(order.subtotalCents))
                        if (order.discountCents > 0) DetailRow("Discount" + if (order.promoCode.isNotBlank()) " (${order.promoCode})" else "", "−" + usd(order.discountCents))
                        DetailRow("Delivery", if (order.shippingCents == 0L) "Free" else usd(order.shippingCents))
                        Row(Modifier.fillMaxWidth().padding(top = 4.dp)) {
                            Text("Total", Modifier.weight(1f), fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                            Text(usd(order.totalCents), fontWeight = FontWeight.ExtraBold, fontSize = 17.sp)
                        }
                        DetailRow("Payment", order.paymentStatus.replaceFirstChar { it.uppercase() })
                        if (order.invoiceNumber.isNotBlank()) DetailRow("Invoice", order.invoiceNumber)
                    }
                }
            }
        }
        item {
            Card(Modifier.fillMaxWidth(), RoundedCornerShape(20.dp), fill = CD.Card) {
                Column(Modifier.padding(16.dp)) {
                    FieldLabel("Delivery")
                    Text(order.address.fullName, Modifier.padding(top = 8.dp), fontSize = 14.sp, fontWeight = FontWeight.Medium)
                    Text(order.address.oneLine(), color = CD.w(.6f), fontSize = 13.sp, lineHeight = 18.sp)
                    if (order.address.phone.isNotBlank()) Text(order.address.phone, color = CD.w(.45f), fontSize = 13.sp)
                }
            }
        }
        if (order.tracking.isNotEmpty()) item {
            Card(Modifier.fillMaxWidth(), RoundedCornerShape(20.dp), fill = CD.Card) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    FieldLabel("Updates")
                    order.tracking.asReversed().forEach { e ->
                        Row {
                            Box(Modifier.padding(top = 6.dp).size(8.dp).clip(CircleShape).background(CD.Clay))
                            Column(Modifier.padding(start = 12.dp)) {
                                Text(statusLabel(e.status) + if (e.note.isNotBlank()) " · ${e.note}" else "", fontSize = 14.sp)
                                Text(orderDate(e.at), color = CD.w(.45f), fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }
        item {
            SecondaryButton("Ask about this order on WhatsApp", Modifier.fillMaxWidth(), fill = CD.w(.06f), onClick = onWhatsApp)
        }
    }
}

// ── Saved addresses ────────────────────────────────────────────────────────────────────

@Composable
internal fun AddressesScreen(account: ShopAccount, state: LazyListState, onSessionEnded: () -> Unit) {
    val chrome = LocalChrome.current
    var list by remember { mutableStateOf<List<Address>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var editing by remember { mutableStateOf<Address?>(null) }
    var reload by remember { mutableIntStateOf(0) }
    LaunchedEffect(reload) {
        error = null
        try { list = account.addresses() } catch (e: CancellationException) { throw e } catch (e: ShopError) {
            if (e.status == 401) onSessionEnded() else error = e.message
        }
    }
    LazyColumn(Modifier.fillMaxSize(), state, contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = chrome.top + 16.dp,
        bottom = chrome.bottom + 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { Text("Addresses", fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = Tight) }
        val l = list
        when {
            error != null && l == null -> item { EmptyCard("Couldn’t load your addresses", error!!, "Try again") { reload++ } }
            l == null -> items(2) { Bone(Modifier.fillMaxWidth().height(80.dp), 20.dp) }
            else -> {
                items(l, key = { it.id }) { a ->
                    Card(Modifier.fillMaxWidth().press({ editing = a }, scale = .99f), RoundedCornerShape(20.dp), fill = CD.Card) {
                        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(a.label.ifBlank { "Address" }, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                                    if (a.isDefault) Text("Default", Modifier.padding(start = 8.dp).clip(RoundedCornerShape(50))
                                        .background(CD.Clay.copy(alpha = .12f)).padding(horizontal = 8.dp, vertical = 2.dp), color = CD.Clay, fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold)
                                }
                                Text(a.fullName, Modifier.padding(top = 4.dp), color = CD.w(.8f), fontSize = 14.sp)
                                Text(a.oneLine(), color = CD.w(.55f), fontSize = 13.sp)
                                Text(a.phone, color = CD.w(.4f), fontSize = 12.sp)
                            }
                            Icon(Lucide.ChevronRight, null, Modifier.size(16.dp), tint = CD.w(.3f))
                        }
                    }
                }
                item {
                    Row(Modifier.fillMaxWidth().press({ editing = Address(isDefault = l.isEmpty()) }, scale = .99f).clip(RoundedCornerShape(20.dp))
                        .dashedBorder().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Lucide.Plus, null, Modifier.size(18.dp), tint = CD.Clay)
                        Text("Add an address", Modifier.padding(start = 10.dp), fontSize = 14.sp, fontWeight = FontWeight.Medium)
                    }
                }
            }
        }
    }
    editing?.let { a ->
        AddressSheet(account, a, onSaved = { editing = null; reload++ }, onSessionEnded = { editing = null; onSessionEnded() }) { editing = null }
    }
}
