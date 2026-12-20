package com.creativedimensionslb.shop

import android.content.Context
import android.net.Uri
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.net.ssl.HttpsURLConnection
import kotlin.math.roundToLong

// The shop's Supabase project. The publishable key is the same public key the website ships to every browser.
private const val AUTH_ORIGIN = "https://ypevaawhxhupjxjgkwdp.supabase.co"
private const val PUBLISHABLE_KEY = "sb_publishable_N2bMYifw_3VrV6DCeusSOA_GlNxq4mU"
private const val MAX_RESPONSE_BYTES = 4_000_000
private const val GOOGLE_PROVIDER = "custom:creative-dimensions-google"

/** Where Google sign-in returns to the app. Must be in the Supabase redirect allowlist. */
internal const val GOOGLE_RETURN = "com.creativedimensionslb.shop://auth/callback"

/** Thrown with a message that can be shown to the customer as is. */
internal open class ShopError(message: String, val status: Int = 0, val code: String = "") : Exception(message)

/** An email sign-in link that can't sign in. [email] is the address the latest confirmation email went to, for the sign-in form. */
internal class LinkProblem(message: String, val email: String = "") : ShopError(message)

internal const val LINK_EXPIRED = "This sign-in link has expired. Sign in with your email and password, or ask for a new link."

/** A random PKCE code verifier and its S256 challenge, both base64url without padding. */
private fun newPkce(): Pair<String, String> {
    val bytes = ByteArray(48).also { SecureRandom().nextBytes(it) }
    val flags = Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING
    val verifier = Base64.encodeToString(bytes, flags)
    val challenge = Base64.encodeToString(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII)), flags)
    return verifier to challenge
}

/** The shop's prices changed since the customer looked: [totalCents] is the new total to confirm. */
internal class PriceChanged(message: String, val totalCents: Long) : ShopError(message, 409, "price_changed")

internal data class Session(val accessToken: String, val refreshToken: String, val expiresAt: Long, val userId: String, val email: String,
    val name: String = "", val avatar: String = "")

internal data class Address(
    val id: String = "", val label: String = "", val fullName: String = "", val phone: String = "",
    val line1: String = "", val line2: String = "", val city: String = "", val state: String = "",
    val postalCode: String = "", val country: String = "LB", val isDefault: Boolean = false,
) {
    fun oneLine() = listOf(line1, line2, city, state).filter { it.isNotBlank() }.joinToString(", ")
}

internal data class OrderItem(val productId: String, val name: String, val quantity: Int, val unitCents: Long, val lineCents: Long,
    val photo: String?, val details: String)

/** A new order or review, for the owner's notifications. createdAt is an ISO time and sorts as text. */
internal data class AdminEvent(val id: String, val createdAt: String, val title: String, val text: String)
internal class AdminFeed(val orders: List<AdminEvent>, val reviews: List<AdminEvent>)

internal data class TrackingEvent(val status: String, val at: String, val note: String)

internal data class Order(
    val id: String, val number: String, val status: String, val createdAt: String,
    val subtotalCents: Long, val discountCents: Long, val shippingCents: Long, val totalCents: Long,
    val promoCode: String, val invoiceNumber: String, val paymentStatus: String,
    val address: Address, val items: List<OrderItem>, val tracking: List<TrackingEvent>,
)

internal data class Promo(val code: String, val label: String, val type: String, val value: Double, val minSubtotal: Double,
    val maxDiscount: Double) {
    /** Same rule as app/lib/promocodes.ts. The server recalculates it on checkout. */
    fun apply(subtotalCents: Long, shippingCents: Long): Pair<Long, Long> {
        if (minSubtotal > 0 && subtotalCents < (minSubtotal * 100).roundToLong()) {
            throw ShopError("This code needs a subtotal of at least $${minSubtotal.clean()}.")
        }
        if (type == "free_shipping") return 0L to 0L
        var discount = if (type == "percent") subtotalCents * value / 100.0 else value * 100
        discount = discount.coerceIn(0.0, subtotalCents.toDouble())
        if (maxDiscount > 0) discount = minOf(discount, maxDiscount * 100)
        return discount.roundToLong() to shippingCents
    }
}

/**
 * The app-only discount (website: app/lib/app-promo.ts, AGENTS.md "App-only discount").
 * Same rule as the server in app/api/orders/route.ts: [percent]% of the items subtotal, rounded to the
 * cent, never the delivery fee, and it doesn't stack with a promo code (whichever saves more wins).
 * The server recalculates it; it only applies to orders sent with the X-CD-Client header.
 */
internal data class AppPromo(val enabled: Boolean, val percent: Double, val code: String) {
    fun discountCents(subtotalCents: Long): Long =
        if (!enabled || percent <= 0) 0L else (subtotalCents * percent / 100.0).roundToLong().coerceIn(0L, subtotalCents)
}

/** Discount, delivery and whether the app discount won, exactly like the server picks them. */
internal fun checkoutDiscount(subtotalCents: Long, deliveryCents: Long, promo: Promo?, appPromo: AppPromo?): Triple<Long, Long, Boolean> {
    val (codeDiscount, codeShipping) = runCatching { promo?.apply(subtotalCents, deliveryCents) ?: (0L to deliveryCents) }
        .getOrDefault(0L to deliveryCents)
    val app = appPromo?.discountCents(subtotalCents) ?: 0L
    val codeSaving = codeDiscount + (deliveryCents - codeShipping)
    return if (app > 0 && app >= codeSaving) Triple(app, deliveryCents, true) else Triple(codeDiscount, codeShipping, false)
}

private fun Double.clean() = if (this % 1.0 == 0.0) toLong().toString() else "%.2f".format(this)

/** Keeps the sign-in tokens encrypted with a key that never leaves this phone's keystore. */
private class SessionStore(context: Context) {
    private val prefs = context.getSharedPreferences("shop_session", Context.MODE_PRIVATE)

    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getEntry("cd_session", null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder("cd_session", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).build())
        }.generateKey()
    }

    fun load(): Session? = runCatching {
        val sealed = prefs.getString("v1", null) ?: return null
        val bytes = Base64.decode(sealed, Base64.NO_WRAP)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, 12))
        val json = JSONObject(String(cipher.doFinal(bytes, 12, bytes.size - 12), Charsets.UTF_8))
        Session(json.getString("a"), json.getString("r"), json.getLong("e"), json.getString("u"), json.optString("m"),
            json.optString("n"), json.optString("p"))
    }.getOrElse { prefs.edit().remove("v1").apply(); null }

    fun save(session: Session?) {
        if (session == null) { prefs.edit().remove("v1").apply(); return }
        val json = JSONObject().put("a", session.accessToken).put("r", session.refreshToken).put("e", session.expiresAt)
            .put("u", session.userId).put("m", session.email).put("n", session.name).put("p", session.avatar).toString()
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val sealed = cipher.iv + cipher.doFinal(json.toByteArray(Charsets.UTF_8))
        prefs.edit().putString("v1", Base64.encodeToString(sealed, Base64.NO_WRAP)).apply()
    }
}

private class Reply(val status: Int, val body: String) {
    fun json(): JSONObject = runCatching { JSONObject(body) }.getOrDefault(JSONObject())
    fun message(fallback: String): String {
        val j = json()
        return listOf("error_description", "msg", "message", "error").firstNotNullOfOrNull { k ->
            j.optString(k).takeIf { it.isNotBlank() && it.length < 240 }
        } ?: fallback
    }
}

private fun call(method: String, url: String, headers: Map<String, String> = emptyMap(), body: String? = null): Reply {
    val connection = URL(url).openConnection() as HttpsURLConnection
    try {
        connection.requestMethod = method
        connection.instanceFollowRedirects = false
        connection.connectTimeout = 10_000
        connection.readTimeout = 20_000
        connection.setRequestProperty("Accept", "application/json")
        headers.forEach { (k, v) -> connection.setRequestProperty(k, v) }
        if (body != null) {
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
        }
        val status = connection.responseCode
        val stream = if (status in 200..399) connection.inputStream else connection.errorStream
        val text = stream?.use { input ->
            val out = java.io.ByteArrayOutputStream()
            val buffer = ByteArray(16 * 1024)
            while (true) {
                val read = input.read(buffer)
                if (read < 0) break
                if (out.size() + read > MAX_RESPONSE_BYTES) throw IOException("Response too large")
                out.write(buffer, 0, read)
            }
            out.toString("UTF-8")
        }.orEmpty()
        return Reply(status, text)
    } catch (e: IOException) {
        throw ShopError("You’re offline or the shop isn’t reachable. Check your connection and try again.")
    } finally {
        connection.disconnect()
    }
}

private fun enc(value: String) = URLEncoder.encode(value, "UTF-8")

/** Sign-in with the same Creative Dimensions account as the website, and the shop's account APIs. */
internal class ShopAccount(context: Context) {
    companion object {
        @Volatile private var shared: ShopAccount? = null

        fun current(context: Context): ShopAccount = shared ?: synchronized(this) {
            shared ?: ShopAccount(context.applicationContext).also { shared = it }
        }
    }

    private val context: Context = context.applicationContext
    private val store = SessionStore(context)
    private val pkce = context.getSharedPreferences("shop_google", Context.MODE_PRIVATE)
    /** The PKCE verifier for the latest sign-up confirmation email, kept apart from Google's so neither overwrites the other. */
    private val emailPkce = context.getSharedPreferences("shop_email_link", Context.MODE_PRIVATE)
    private val lock = Mutex()
    @Volatile var session: Session? = store.load(); private set

    private fun authHeaders() = mapOf("apikey" to PUBLISHABLE_KEY)

    private fun sessionFrom(reply: Reply): Session {
        val j = reply.json()
        val access = j.optString("access_token")
        val refresh = j.optString("refresh_token")
        val user = j.optJSONObject("user")
        if (access.isBlank() || refresh.isBlank() || user == null) throw ShopError("Sign-in failed. Please try again.")
        val expiresIn = j.optLong("expires_in", 3600)
        val meta = user.optJSONObject("user_metadata") ?: JSONObject()
        fun pick(vararg keys: String) = keys.firstNotNullOfOrNull { k -> meta.optString(k).takeIf { it.isNotBlank() && it != "null" } }.orEmpty()
        val name = listOf(pick("first_name"), pick("last_name")).filter { it.isNotBlank() }.joinToString(" ").ifBlank { pick("full_name", "name") }
        val previous = session?.takeIf { it.userId == user.optString("id") }
        return Session(access, refresh, System.currentTimeMillis() + expiresIn * 1000, user.optString("id"), user.optString("email"),
            name.ifBlank { previous?.name.orEmpty() }, previous?.avatar?.ifBlank { null } ?: pick("avatar_url", "picture"))
    }

    private fun authMessage(reply: Reply, fallback: String): String {
        val code = reply.json().optString("error_code")
        return when {
            code == "invalid_credentials" -> "Wrong email or password. If you joined with Google, use Continue with Google."
            code == "email_not_confirmed" -> "Confirm your email first: open the link we sent you."
            code == "user_already_exists" -> "You already have an account with this email."
            code == "weak_password" -> "Use at least 8 characters with a capital letter, a lowercase letter and a number."
            reply.status == 429 || code == "over_request_rate_limit" || code == "over_email_send_rate_limit" ->
                "Too many attempts. Wait a few minutes and try again."
            else -> reply.message(fallback)
        }
    }

    suspend fun signIn(email: String, password: String): Session = withContext(Dispatchers.IO) {
        val reply = call("POST", "$AUTH_ORIGIN/auth/v1/token?grant_type=password", authHeaders(),
            JSONObject().put("email", email.trim().lowercase()).put("password", password).toString())
        if (reply.status != 200) throw ShopError(authMessage(reply, "Couldn’t sign in. Please try again."), reply.status,
            reply.json().optString("error_code"))
        sessionFrom(reply).also {
            lock.withLock { session = it; store.save(it) }
            trackSignIn("email")
        }
    }

    /** Creates the account. Returns true when the email still needs confirming (the shop requires it). */
    suspend fun signUp(email: String, password: String): Boolean = withContext(Dispatchers.IO) {
        val redirect = enc(GOOGLE_RETURN)
        val mail = email.trim().lowercase()
        // PKCE: the confirmation link comes back with a one-time code that only this phone's verifier can exchange.
        val (verifier, challenge) = newPkce()
        val reply = call("POST", "$AUTH_ORIGIN/auth/v1/signup?redirect_to=$redirect", authHeaders(),
            JSONObject().put("email", mail).put("password", password)
                .put("code_challenge", challenge).put("code_challenge_method", "s256").toString())
        if (reply.status !in 200..299) throw ShopError(authMessage(reply, "Couldn’t create the account. Please try again."), reply.status,
            reply.json().optString("error_code"))
        val j = reply.json()
        // Supabase answers a sign-up for an existing email with a user that has no identities (and sends no email).
        val identities = (j.optJSONObject("user") ?: j).optJSONArray("identities")
        if (identities != null && identities.length() == 0)
            throw ShopError("You already have an account with this email.", 400, "user_already_exists")
        val needsConfirmation = if (j.has("access_token")) {
            sessionFrom(reply).also { lock.withLock { session = it; store.save(it) } }
            false
        } else { rememberEmailLink(mail, verifier); true }
        Analytics.event("sign_up", "method" to "email", path = "/app/sign-in")
        needsConfirmation
    }

    private fun trackSignIn(method: String) = Analytics.event("sign_in", "method" to method, path = "/app/sign-in")

    /** Starts Google sign-in (PKCE). Open the returned address in the browser; it comes back to [GOOGLE_RETURN]. */
    fun googleSignInUrl(): String {
        val (verifier, challenge) = newPkce()
        pkce.edit().putString("verifier", verifier).putLong("at", System.currentTimeMillis()).apply()
        return "$AUTH_ORIGIN/auth/v1/authorize?provider=${enc(GOOGLE_PROVIDER)}&redirect_to=${enc(GOOGLE_RETURN)}" +
            "&code_challenge=$challenge&code_challenge_method=s256&prompt=select_account"
    }

    /** Remembers the verifier for the confirmation email just sent to [email]. Only the latest email's link can sign in. */
    private fun rememberEmailLink(email: String, verifier: String) {
        emailPkce.edit().putString("verifier", verifier).putString("email", email).putLong("at", System.currentTimeMillis()).commit()
    }

    private fun exchangeCode(code: String, verifier: String) = call("POST", "$AUTH_ORIGIN/auth/v1/token?grant_type=pkce", authHeaders(),
        JSONObject().put("auth_code", code).put("code_verifier", verifier).toString())

    /**
     * Finishes sign-in from a link that opened [GOOGLE_RETURN]: the Google browser flow or a sign-up confirmation email.
     * Only a PKCE `?code=` that matches a verifier this app saved can sign in. Session tokens inside a link are never
     * accepted (any app or page can open this address), and a link that fails never signs anyone in or out.
     * Throws [LinkProblem] for email links and [ShopError] for the Google flow.
     */
    suspend fun finishAuthLink(uri: Uri): Session = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        val fragment = Uri.parse("https://link.local/?" + uri.encodedFragment.orEmpty())
        fun param(name: String) = runCatching { uri.getQueryParameter(name) }.getOrNull()?.takeIf { it.isNotBlank() }
            ?: fragment.getQueryParameter(name)?.takeIf { it.isNotBlank() }
        val googleVerifier = pkce.getString("verifier", null)?.takeIf { now - pkce.getLong("at", 0) < 15 * 60_000 }
        if (googleVerifier == null) pkce.edit().clear().apply()
        val emailVerifier = emailPkce.getString("verifier", null)?.takeIf { now - emailPkce.getLong("at", 0) < 7 * 24 * 3_600_000L }
        val pendingEmail = emailPkce.getString("email", null).orEmpty()

        // Old-style (implicit) links, or a crafted one: never sign in with tokens handed over in a link.
        if (listOf("access_token", "refresh_token", "provider_token").any { param(it) != null }) throw LinkProblem(LINK_EXPIRED, pendingEmail)

        if (param("error") != null || param("error_code") != null || param("error_description") != null) {
            if (param("error_code") == "otp_expired") throw LinkProblem(
                "That confirmation link has expired. Sign in with your email and password, or ask for a new link.", pendingEmail)
            if (googleVerifier != null) { pkce.edit().clear().apply(); throw ShopError("Google sign-in was cancelled.") }
            throw LinkProblem("That confirmation link didn’t work. Sign in with your email and password, or ask for a new link.",
                pendingEmail)
        }

        val code = runCatching { uri.getQueryParameter("code") }.getOrNull()
        if (code.isNullOrBlank()) {
            if (googleVerifier != null) { pkce.edit().clear().apply(); throw ShopError("Google sign-in expired. Please try again.") }
            throw LinkProblem(LINK_EXPIRED, pendingEmail)
        }

        // Google first when the customer just started it here; a code that isn't Google's falls through to the email verifier.
        if (googleVerifier != null) {
            val reply = exchangeCode(code, googleVerifier)
            if (reply.status == 200) {
                pkce.edit().clear().apply()
                return@withContext sessionFrom(reply).also {
                    lock.withLock { session = it; store.save(it) }
                    trackSignIn("google")
                }
            }
            if (reply.status !in 400..499 || emailVerifier == null) {
                pkce.edit().clear().apply()
                if (reply.status in 400..499) throw ShopError("Google sign-in expired. Please try again.", reply.status)
                throw ShopError("Couldn’t finish Google sign-in. Please try again.", reply.status)
            }
        }

        if (emailVerifier == null) throw LinkProblem(LINK_EXPIRED, pendingEmail)
        val reply = try { exchangeCode(code, emailVerifier) } catch (e: ShopError) { throw LinkProblem(e.message.orEmpty(), pendingEmail) }
        val errorCode = reply.json().let { j -> j.optString("error_code").ifBlank { j.opt("code") as? String ?: "" } }
        when {
            reply.status == 200 -> {
                emailPkce.edit().clear().apply()
                sessionFrom(reply).also {
                    lock.withLock { session = it; store.save(it) }
                    trackSignIn("email")
                }
            }
            // Opening the link already confirmed the email; only the app's sign-in step timed out.
            errorCode == "flow_state_expired" -> {
                emailPkce.edit().clear().apply()
                throw LinkProblem("Your email is confirmed. Sign in with your email and password to continue.", pendingEmail)
            }
            // Already used: the code is spent, so the verifier is no use any more.
            reply.status == 404 -> { emailPkce.edit().clear().apply(); throw LinkProblem(LINK_EXPIRED, pendingEmail) }
            // Not our code (another sign-up, or someone else's link): keep the verifier for the real link.
            reply.status in 400..499 -> throw LinkProblem(LINK_EXPIRED, pendingEmail)
            else -> throw LinkProblem("Couldn’t finish signing in. Please sign in with your email and password.", pendingEmail)
        }
    }

    /** Sends the sign-up confirmation email again (opens the app when tapped on the phone). */
    suspend fun resendConfirmation(email: String) = withContext(Dispatchers.IO) {
        val mail = email.trim().lowercase()
        val (verifier, challenge) = newPkce()
        val reply = call("POST", "$AUTH_ORIGIN/auth/v1/resend?redirect_to=${enc(GOOGLE_RETURN)}", authHeaders(),
            JSONObject().put("type", "signup").put("email", mail)
                .put("code_challenge", challenge).put("code_challenge_method", "s256").toString())
        if (reply.status !in 200..299) throw ShopError(authMessage(reply, "Couldn’t send the email. Please try again."), reply.status)
        // Supabase ties the account's links to its newest challenge, so earlier emails' links now need this verifier too.
        rememberEmailLink(mail, verifier)
    }

    suspend fun signOut(onLocalSignOut: suspend () -> Unit = {}) = withContext(Dispatchers.IO) {
        val current = session
        lock.withLock { session = null; store.save(null) }
        onLocalSignOut()
        if (current != null) runCatching {
            call("POST", "$AUTH_ORIGIN/auth/v1/logout?scope=local", authHeaders() + ("Authorization" to "Bearer ${current.accessToken}"))
        }
        Unit
    }

    /** A valid access token, refreshed when it's about to expire. Signs out if the refresh token was revoked. */
    private suspend fun token(force: Boolean = false, expectedUserId: String? = null, clearExpiredSession: Boolean = true): String = lock.withLock {
        var current = session ?: throw ShopError("Sign in to continue.", 401)
        if (expectedUserId != null && current.userId != expectedUserId) throw ShopError("Sign in to continue.", 401)
        store.load()?.takeIf { it.userId == current.userId && it.expiresAt > current.expiresAt }?.let { current = it; session = it }
        if (!force && current.expiresAt - System.currentTimeMillis() > 60_000) return current.accessToken
        val reply = call("POST", "$AUTH_ORIGIN/auth/v1/token?grant_type=refresh_token", authHeaders(),
            JSONObject().put("refresh_token", current.refreshToken).toString())
        if (reply.status == 400 || reply.status == 401 || reply.status == 403) {
            if (clearExpiredSession) { session = null; store.save(null) }
            throw ShopError("Your session ended. Please sign in again.", 401)
        }
        if (reply.status != 200) throw ShopError("Couldn’t reach your account. Please try again.", reply.status)
        val next = sessionFrom(reply)
        session = next; store.save(next)
        next.accessToken
    }

    private suspend fun api(method: String, path: String, body: String? = null, extra: Map<String, String> = emptyMap()): Reply =
        withContext(Dispatchers.IO) {
            var reply = call(method, SHOP_ORIGIN + path, extra + ("Authorization" to "Bearer ${token()}"), body)
            if (reply.status == 401) reply = call(method, SHOP_ORIGIN + path, extra + ("Authorization" to "Bearer ${token(force = true)}"), body)
            // The refresh just worked, so the session is valid: a second 401 is the shop's problem, not a reason to sign out.
            // (A revoked or deleted account fails the refresh above, which signs out.)
            if (reply.status == 401) throw ShopError("Couldn\u2019t reach your account. Please try again.", 503)
            reply
        }

    /** Notification routes are optional. An error here must never end the shop session. */
    suspend fun notificationRequest(userId: String?, method: String, path: String = "", body: JSONObject? = null): String? =
        withContext(Dispatchers.IO) {
            try {
                val headers = if (userId == null) emptyMap()
                    else mapOf("Authorization" to "Bearer ${token(expectedUserId = userId, clearExpiredSession = false)}")
                val reply = call(method, "$SHOP_ORIGIN/api/notifications$path", headers, body?.toString())
                reply.body.takeIf { reply.status in 200..299 }
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (_: Exception) {
                null
            }
        }

    suspend fun orders(): List<Order> {
        val reply = api("GET", "/api/orders")
        if (reply.status != 200) throw ShopError(reply.message("Couldn’t load your orders. Please try again."), reply.status)
        return reply.json().optJSONArray("orders").objects().map(::parseOrder)
    }

    suspend fun addresses(): List<Address> {
        val reply = api("GET", "/api/addresses")
        if (reply.status != 200) throw ShopError(reply.message("Couldn’t load your addresses."), reply.status)
        return reply.json().optJSONArray("addresses").objects().map(::parseAddress)
    }

    suspend fun saveAddress(address: Address): Address {
        val body = JSONObject().put("label", address.label).put("fullName", address.fullName).put("phone", address.phone)
            .put("line1", address.line1).put("line2", address.line2).put("city", address.city).put("state", address.state)
            .put("postalCode", address.postalCode).put("country", address.country).put("isDefault", address.isDefault)
        if (address.id.isNotBlank()) body.put("id", address.id)
        val reply = api(if (address.id.isBlank()) "POST" else "PUT", "/api/addresses", body.toString())
        if (reply.status != 200) throw ShopError(reply.message("Couldn’t save this address."), reply.status)
        return parseAddress(reply.json().optJSONObject("address") ?: JSONObject())
    }

    /** Signs in with a Google ID token from the phone's account picker. */
    suspend fun signInWithGoogle(idToken: String, rawNonce: String): Session = withContext(Dispatchers.IO) {
        val reply = call("POST", "$AUTH_ORIGIN/auth/v1/token?grant_type=id_token", authHeaders(),
            JSONObject().put("provider", GOOGLE_PROVIDER).put("id_token", idToken).put("nonce", rawNonce).toString())
        if (reply.status != 200) throw ShopError("Couldn’t sign in with Google. Please try again.", reply.status)
        sessionFrom(reply).also {
            lock.withLock { session = it; store.save(it) }
            trackSignIn("google")
        }
    }

    /** Picks up the name and photo from the website profile (a photo uploaded there wins over Google's). */
    suspend fun refreshProfile(): Session? {
        val reply = runCatching { api("GET", "/api/profile") }.getOrNull() ?: return null
        if (reply.status != 200) return null
        val p = reply.json().optJSONObject("profile") ?: return null
        fun text(k: String) = p.optString(k).takeIf { it.isNotBlank() && it != "null" }.orEmpty()
        return lock.withLock {
            val current = session ?: return@withLock null
            val name = listOf(text("firstName"), text("lastName")).filter { it.isNotBlank() }.joinToString(" ").ifBlank { current.name }
            val next = current.copy(name = name, avatar = text("avatarUrl").ifBlank { current.avatar })
            if (next != current) { session = next; store.save(next) }
            next
        }
    }

    /** Whether this account is the shop owner (the server decides). */
    suspend fun isAdmin(): Boolean? {
        val status = try { api("GET", "/api/admin/me").status } catch (e: ShopError) {
            return if (e.status == 401) false else null
        }
        return when (status) { 200 -> true; 401, 403 -> false; else -> null }
    }

    /** Latest orders and reviews for the owner's notifications. */
    suspend fun adminFeed(): AdminFeed {
        val orders = api("GET", "/api/admin/orders")
        if (orders.status != 200) throw ShopError("Orders unavailable", orders.status)
        val reviews = api("GET", "/api/admin/reviews")
        if (reviews.status != 200) throw ShopError("Reviews unavailable", reviews.status)
        fun money(v: Double) = if (v % 1.0 == 0.0) "$" + v.toLong() else "$" + "%.2f".format(v)
        return AdminFeed(
            orders.json().optJSONArray("orders").objects().map { o ->
                val who = o.optJSONObject("address")?.optString("fullName").orEmpty().ifBlank { "A customer" }
                val count = o.optInt("itemsCount")
                AdminEvent("order:" + o.optString("id"), o.optString("createdAt"),
                    "New order " + o.optString("orderNumber").ifBlank { o.optString("id") },
                    "$who · $count item${if (count == 1) "" else "s"} · ${money(o.optDouble("totalUSD", 0.0))}")
            },
            reviews.json().optJSONArray("reviews").objects().map { r ->
                val stars = "★".repeat(r.optInt("rating").coerceIn(0, 5))
                val comment = r.optString("comment").takeIf { it.isNotBlank() && it != "null" }?.let { " · “" + it.take(120) + "”" }.orEmpty()
                val waiting = if (r.optString("status") == "pending") " (waiting for approval)" else ""
                AdminEvent("review:" + r.optString("id"), r.optString("createdAt"), "New review $stars$waiting",
                    r.optString("name").ifBlank { "A customer" } + comment)
            },
        )
    }

    /** Permanently deletes the signed-in account. Past orders stay with the shop, unlinked. */
    private var deleteUnanswered = false

    suspend fun deleteAccount(reason: String?, details: String) {
        val body = JSONObject().put("confirm", "DELETE").put("source", "android")
        if (reason != null) body.put("reason", reason)
        if (details.isNotBlank()) body.put("details", details.trim().take(500))
        val reply = try { api("POST", "/api/account/delete", body.toString()) } catch (e: ShopError) {
            if (e.status == 401 && deleteUnanswered) { deleteUnanswered = false; return }
            if (e.status == 0) {
                deleteUnanswered = true
                throw ShopError("We couldn\u2019t confirm the deletion. Check your connection and tap Delete again.")
            }
            throw e
        }
        deleteUnanswered = false
        if (reply.status != 200) throw ShopError(reply.message("Couldn\u2019t delete your account. Please try again."), reply.status)
        lock.withLock { session = null; store.save(null) }
    }

    /** Whether the app-only discount is on (static file on the website). Null when it can't be read. */
    suspend fun appPromo(): AppPromo? = withContext(Dispatchers.IO) {
        runCatching {
            val reply = call("GET", "$SHOP_ORIGIN/api/app-promo")
            if (reply.status != 200) return@runCatching null
            val j = reply.json()
            AppPromo(j.optBoolean("enabled", false), j.optDouble("percent", 0.0), j.optString("code", "APP20"))
        }.getOrNull()
    }

    /** Looks up one promo code. Public, no sign-in needed. */
    suspend fun promo(code: String): Promo? = withContext(Dispatchers.IO) {
        val reply = call("GET", "$SHOP_ORIGIN/api/promocodes?code=${enc(code.trim().uppercase())}")
        if (reply.status != 200) throw ShopError(reply.message("Promo codes are unavailable right now."), reply.status)
        reply.json().optJSONArray("promos").objects().firstOrNull()?.let {
            Promo(it.optString("code"), it.optString("label"), it.optString("type"), it.optDouble("value", 0.0),
                it.optDouble("minSubtotal", 0.0), it.optDouble("maxDiscount", 0.0))
        }
    }

    /**
     * Places the order through the website's checkout. Prices, options and promo are recalculated on the server.
     * [key] stays the same across retries of one checkout so a resend never creates a second order.
     */
    suspend fun placeOrder(lines: List<CartLine>, products: List<Product>, addressId: String, promoCode: String, shownTotalCents: Long): Order {
        val items = JSONArray()
        lines.forEach { line ->
            val product = products.firstOrNull { it.id == line.productId }
            val item = JSONObject().put("productId", line.productId).put("quantity", line.quantity)
            val colour = product?.colours?.firstOrNull { it.label == line.colour }
            val customization = JSONObject()
            if (colour != null) {
                // Same shape as variantCustomization() in app/lib/product-variants.ts.
                customization.put("summary", "Colour: ${colour.label}").put("slots", JSONArray().put(JSONObject()
                    .put("slot", "colour").put("label", "Colour").put("filamentId", "variant:${colour.label.lowercase()}")
                    .put("filamentLabel", colour.label).put("colorValue", colour.hex)))
                colour.photos.firstOrNull()?.let { item.put("previewImageUrl", it) }
            } else customization.put("summary", "").put("slots", JSONArray())
            if (line.option.isNotBlank()) customization.put("option", JSONObject().put("label", line.option))
            if (line.personalization.isNotBlank() && product?.personalization != null) {
                customization.put("personalization", JSONObject().put("label", product.personalization.label).put("text", line.personalization))
            }
            if (colour != null || line.option.isNotBlank() || customization.has("personalization")) item.put("customization", customization)
            items.put(item)
        }
        val body = JSONObject().put("items", items).put("addressId", addressId)
        if (promoCode.isNotBlank()) body.put("promoCode", promoCode)
        body.put("expectedTotalUSD", shownTotalCents / 100.0)
        val text = body.toString()
        // Same request, same key: a retry after a lost reply (even after the app was closed) replays the order
        // instead of placing a second one. The key is dropped once the shop gives a definite answer.
        val pending = context.getSharedPreferences("pending_order", Context.MODE_PRIVATE)
        val digest = java.security.MessageDigest.getInstance("SHA-256").digest(text.toByteArray()).joinToString("") { "%02x".format(it) }
        val key = pending.getString("key", null)?.takeIf { pending.getString("digest", null) == digest }
            ?: UUID.randomUUID().toString().also { pending.edit().putString("key", it).putString("digest", digest).apply() }
        // X-CD-Client tells the shop this order comes from the app, so the app-only discount applies (server-side).
        val headers = mapOf("Idempotency-Key" to key, "X-CD-Client" to "android/${BuildConfig.VERSION_CODE}") + Analytics.orderHeaders()
        val reply = try { api("POST", "/api/orders", text, headers) } catch (e: ShopError) {
            if (e.status == 401) pending.edit().clear().apply()
            throw e
        }
        if (reply.status in 200..499) pending.edit().clear().apply()
        if (reply.status == 409 && reply.json().optString("code") == "price_changed") {
            val total = Math.round(reply.json().optDouble("totalUSD", shownTotalCents / 100.0) * 100)
            throw PriceChanged(reply.message("Prices have changed. Please check the new total."), total)
        }
        if (reply.status != 200) throw ShopError(reply.message("Couldn\u2019t place the order. Please try again."), reply.status)
        val order = reply.json().optJSONObject("order") ?: throw ShopError("The order went through but couldn’t be shown. Check My orders.")
        return parseOrder(order)
    }
}

private fun JSONArray?.objects(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }

private fun cents(value: Double) = (value * 100).roundToLong()

private fun parseAddress(j: JSONObject) = Address(
    j.optString("id"), j.optString("label"), j.optString("fullName"), j.optString("phone"), j.optString("line1"), j.optString("line2"),
    j.optString("city"), j.optString("state"), j.optString("postalCode"), j.optString("country").ifBlank { "LB" }, j.optBoolean("isDefault"),
)

private fun parseOrder(j: JSONObject): Order {
    val invoice = j.optJSONObject("invoice") ?: JSONObject()
    return Order(
        id = j.optString("id"), number = j.optString("orderNumber"), status = j.optString("status", "pending"),
        createdAt = j.optString("createdAt"), subtotalCents = cents(j.optDouble("subtotalUSD", 0.0)),
        discountCents = cents(j.optDouble("discountUSD", 0.0)), shippingCents = cents(j.optDouble("shippingUSD", 0.0)),
        totalCents = cents(j.optDouble("totalUSD", 0.0)), promoCode = j.optString("promoCode"),
        invoiceNumber = invoice.optString("invoiceNumber"), paymentStatus = invoice.optString("paymentStatus", "pending"),
        address = parseAddress(j.optJSONObject("address") ?: JSONObject()),
        items = j.optJSONArray("items").objects().map { i ->
            val details = listOfNotNull(i.optString("customizationSummary").takeIf { it.isNotBlank() }).joinToString(" · ")
            OrderItem(i.optString("productId"), i.optString("name"), i.optInt("quantity", 1), cents(i.optDouble("unitPriceUSD", 0.0)),
                cents(i.optDouble("lineTotalUSD", 0.0)), i.optString("previewImageUrl").takeIf { it.startsWith("https://") }, details)
        },
        tracking = j.optJSONArray("trackingHistory").objects().map {
            TrackingEvent(it.optString("status"), it.optString("at"), it.optString("note"))
        },
    )
}

internal val OrderSteps = listOf("pending" to "Placed", "confirmed" to "Confirmed", "processing" to "Printing",
    "shipped" to "Shipped", "delivered" to "Delivered")

internal fun statusLabel(status: String): String {
    val key = status.lowercase()
    if (key == "cancelled") return "Cancelled"
    return OrderSteps.firstOrNull { it.first == key }?.second ?: key.replaceFirstChar { it.uppercase() }.ifBlank { "Update" }
}

internal fun orderDate(iso: String): String = runCatching {
    val instant = java.time.Instant.parse(iso)
    java.time.format.DateTimeFormatter.ofPattern("d MMM yyyy, HH:mm").withZone(java.time.ZoneId.systemDefault()).format(instant)
}.getOrDefault(iso)
