package com.creativedimensionslb.shop

import android.content.Context
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import com.android.installreferrer.api.InstallReferrerClient
import com.android.installreferrer.api.InstallReferrerStateListener
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import org.json.JSONObject
import java.net.URL
import java.time.Instant
import java.util.Locale
import java.util.UUID
import javax.net.ssl.HttpsURLConnection
import kotlin.random.Random

private const val SESSION_TIMEOUT = 30 * 60_000L
private const val FLUSH_INTERVAL = 30_000L
private const val EVENT_TTL = 7 * 24 * 60 * 60_000L
private const val QUEUE_LIMIT = 500
private const val FLUSH_THRESHOLD = 20
private const val BATCH_LIMIT = 50
private val shareCodePattern = Regex("[a-z0-9]{8}")
private val shopSegment = Regex("[a-z0-9]+(?:-[a-z0-9]+)*")

internal data class ShopLink(val path: String, val category: String?, val slug: String?, val campaign: Campaign) {
    val screen: AnalyticsScreen get() = when {
        slug != null -> AnalyticsScreen("/app/product/$slug", "Product", slug, category)
        category != null -> AnalyticsScreen("/app/shop/$category", categoryLabel(category), category = category)
        else -> AnalyticsScreen("/app/shop", "Shop")
    }

    companion object {
        fun from(uri: Uri): ShopLink? {
            val parts = when {
                uri.scheme == "https" && uri.host == "www.creativedimensionslb.com" ->
                    uri.pathSegments.takeIf { it.firstOrNull() == "shop" }?.drop(1) ?: return null
                uri.scheme == "com.creativedimensionslb.shop" && uri.host == "shop" -> uri.pathSegments
                else -> return null
            }
            if (parts.size > 2 || parts.any { it.length > 120 || !shopSegment.matches(it) }) return null
            return ShopLink((listOf("shop") + parts).joinToString("/", prefix = "/"),
                parts.getOrNull(0), parts.getOrNull(1), Campaign.from(uri))
        }
    }
}

internal data class Campaign(
    val utmSource: String? = null,
    val utmMedium: String? = null,
    val utmCampaign: String? = null,
    val shareCode: String? = null,
) {
    val attributed: Boolean get() = utmSource != null || utmMedium != null || utmCampaign != null || shareCode != null

    fun addTo(json: JSONObject) {
        val tag = utmSource?.lowercase(Locale.ROOT)
        val ai = when (tag) {
            "openai", "chatgpt", "chatgpt.com" -> "chatgpt"
            "perplexity", "claude", "gemini", "copilot", "other_ai" -> tag
            else -> null
        }
        val source = when {
            shareCode != null -> "shared_link"
            ai != null || tag == "ai" || utmMedium.equals("ai", ignoreCase = true) -> "ai"
            tag in listOf("instagram", "whatsapp", "facebook", "tiktok", "google", "bing", "email") -> tag
            tag in listOf(null, "direct", "(direct)", "google-play") && utmMedium in listOf(null, "organic", "(none)", "direct") -> "direct"
            utmMedium.equals("email", ignoreCase = true) -> "email"
            else -> "other"
        }
        val medium = when (source) {
            "shared_link" -> "share"
            "direct" -> "direct"
            else -> utmMedium ?: when (source) {
                "ai" -> "ai"
                "instagram", "whatsapp", "facebook", "tiktok" -> "social"
                "google", "bing" -> "search"
                "email" -> "email"
                else -> null
            }
        }
        json.put("source", source).put("medium", medium).put("ai_source", ai.takeIf { source == "ai" })
            .put("utm_source", utmSource).put("utm_medium", utmMedium).put("utm_campaign", utmCampaign)
            .put("share_code", shareCode)
    }

    companion object {
        fun restore(json: JSONObject) = Campaign(
            json.optString("utm_source").takeIf(String::isNotBlank),
            json.optString("utm_medium").takeIf(String::isNotBlank),
            json.optString("utm_campaign").takeIf(String::isNotBlank),
            json.optString("share_code").takeIf(shareCodePattern::matches),
        )

        fun from(uri: Uri): Campaign {
            fun tag(name: String) = uri.getQueryParameter(name)?.trim()?.take(100)
                ?.takeIf { it.isNotEmpty() && '@' !in it && it.none(Char::isISOControl) }
            return Campaign(tag("utm_source"), tag("utm_medium"), tag("utm_campaign"),
                tag("s")?.takeIf(shareCodePattern::matches))
        }
    }
}

internal data class AnalyticsScreen(
    val path: String,
    val title: String,
    val productSlug: String? = null,
    val category: String? = null,
    val product: Product? = null,
    val key: String = path,
)

internal object Analytics {
    private val worker = Dispatchers.IO.limitedParallelism(1)
    private val scope = CoroutineScope(SupervisorJob() + worker)
    @Volatile private var context: Context? = null
    private var store: QueueStore? = null

    fun initialize(context: Context) {
        this.context = context.applicationContext
        submit { }
    }

    fun foreground() = submit { open() }
    fun background() = submit { close() }
    fun activity() = submit { touch() }
    fun openLink(link: ShopLink) = submit { linkOpened(link) }
    fun screen(screen: AnalyticsScreen, cart: List<CartLine>?) = submit { show(screen, cart) }

    fun event(
        type: String, vararg props: Pair<String, Any?>,
        path: String? = null, productSlug: String? = null, category: String? = null,
    ) = submit {
        val properties = JSONObject()
        props.forEach { (key, value) -> properties.put(key, if (value is String) value.take(160) else value ?: JSONObject.NULL) }
        track(type, properties, path, productSlug, category)
    }

    fun shareCode(): String = buildString {
        repeat(8) { append("abcdefghijklmnopqrstuvwxyz0123456789"[Random.nextInt(36)]) }
    }

    suspend fun orderHeaders(): Map<String, String> = withContext(worker) {
        runCatching { queue()?.orderHeaders().orEmpty() }.getOrDefault(emptyMap())
    }

    private fun queue(): QueueStore? {
        val app = context ?: return null
        return store ?: QueueStore(app).also { store = it; it.startInstallLookup() }
    }

    private fun submit(action: QueueStore.() -> Unit) {
        scope.launch { runCatching { queue()?.action() } }
    }

    private data class Session(val id: String, val info: JSONObject, val fromLink: Boolean, var announced: Boolean = false)
    private data class QueuedEvent(val session: Session, val at: Long, val json: JSONObject)

    private class QueueStore(private val app: Context) {
        private val prefs = app.getSharedPreferences("cd_analytics", Context.MODE_PRIVATE)
        private val visitor = prefs.getString("visitor", null) ?: UUID.randomUUID().toString()
        private var lastActivity = prefs.getLong("last_activity", 0)
        private var persistedActivity = lastActivity
        private var installSession = prefs.getString("install_session", null)
        private var installChecked = prefs.getBoolean("install_checked", false)
        private var installCampaign = runCatching {
            Campaign.restore(JSONObject(prefs.getString("install_campaign", "{}") ?: "{}"))
        }.getOrDefault(Campaign())
        private var current: Session? = null
        private val events = mutableListOf<QueuedEvent>()
        private var timer: Job? = null
        private var flushing = false
        private var retryAt = 0L
        private var flushAfterLookup = false
        private var visible: AnalyticsScreen? = null
        private var visibleCart: List<CartLine>? = null
        private var screenSince = 0L
        private var productSince: Long? = null

        init {
            restore()
            prune()
            persist()
        }

        fun startInstallLookup() {
            if (installChecked) return
            val result = CompletableDeferred<Campaign?>()
            val lookup = scope.launch(Dispatchers.IO) { result.complete(runCatching { readInstallCampaign(app) }.getOrNull()) }
            scope.launch {
                installCampaign = withTimeoutOrNull(3_000) { result.await() } ?: Campaign()
                lookup.cancel()
                installChecked = true
                val first = current?.takeIf { it.id == installSession }
                    ?: events.firstOrNull { it.session.id == installSession }?.session
                if (first != null && !first.fromLink) installCampaign.addTo(first.info)
                runCatching { persist() }
                if (flushAfterLookup) {
                    flushAfterLookup = false
                    requestFlush()
                }
            }
        }

        fun open() {
            if (timer != null) return
            touch(force = true)
            timer = scope.launch {
                while (true) {
                    delay(FLUSH_INTERVAL)
                    runCatching { requestFlush() }
                }
            }
        }

        fun close() {
            timer?.cancel()
            timer = null
            finishProduct(System.currentTimeMillis(), SystemClock.elapsedRealtime())
            visible = null
            visibleCart = null
            persist()
            requestFlush()
        }

        fun linkOpened(link: ShopLink) {
            val now = System.currentTimeMillis()
            if (expired(now) || link.campaign.attributed) {
                finishProduct(now, SystemClock.elapsedRealtime())
                visible = null
                visibleCart = null
                beginSession(link.campaign, link.campaign.attributed, now)
                current?.info?.put("landing_path", link.screen.path)
            }
            link.campaign.shareCode?.let { enqueue("share_open", JSONObject().put("code", it), link.screen, now) }
            lastActivity = now
            persist()
            if (events.size >= FLUSH_THRESHOLD) requestFlush()
        }

        fun show(screen: AnalyticsScreen, cart: List<CartLine>?) {
            if (timer == null) return
            val now = System.currentTimeMillis()
            val elapsed = SystemClock.elapsedRealtime()
            val previous = visible.takeUnless { expired(now) }
            advance(now)
            val changed = previous?.key != screen.key
            if (changed) {
                finishProduct(now, elapsed)
                enqueue("page_view", JSONObject().put("title", screen.title.take(160))
                    .put("ms_on_previous", if (previous == null) 0L else elapsed - screenSince), screen, now)
                if (cart != null) {
                    enqueue("cart_view", JSONObject().put("items", cart.sumOf { it.quantity })
                        .put("subtotal_usd", cart.sumOf { it.cents * it.quantity } / 100.0), screen, now)
                }
                screenSince = elapsed
            }
            visible = screen
            visibleCart = cart
            if (screen.product != null && productSince == null) {
                val product = screen.product
                productSince = elapsed
                enqueue("product_view", JSONObject().put("slug", product.slug.take(120))
                    .put("name", product.name.take(160)).put("price_usd", product.startingPrice / 100.0), screen, now)
            }
            persist()
            if (events.size >= FLUSH_THRESHOLD) requestFlush()
        }

        fun touch(now: Long = System.currentTimeMillis(), force: Boolean = false) {
            if (timer == null && !force) return
            val newSession = expired(now)
            advance(now)
            if (newSession) visible?.let { screen ->
                visible = null
                show(screen, visibleCart)
            }
            if (newSession || force || now - persistedActivity >= 10_000) persist()
        }

        private fun advance(now: Long) {
            if (expired(now)) {
                finishProduct(now, SystemClock.elapsedRealtime())
                beginSession(Campaign(), false, now)
            }
            lastActivity = now
        }

        fun track(type: String, props: JSONObject, path: String?, productSlug: String?, category: String?) {
            if (type == "search" && timer == null) return
            val now = System.currentTimeMillis()
            advance(now)
            val screen = visible
            val eventScreen = AnalyticsScreen(path ?: screen?.path ?: "/app/home", "",
                productSlug ?: screen?.productSlug?.takeIf { path == null },
                category ?: screen?.category?.takeIf { path == null })
            enqueue(type, props, eventScreen, now)
            persist()
            if (events.size >= FLUSH_THRESHOLD) requestFlush()
        }

        fun orderHeaders(): Map<String, String> {
            touch(force = true)
            val session = current ?: return emptyMap()
            return mapOf("X-CD-Visitor" to visitor, "X-CD-Session" to session.id)
        }

        private fun expired(now: Long) = current == null || now < lastActivity || now - lastActivity >= SESSION_TIMEOUT

        private fun beginSession(campaign: Campaign, fromLink: Boolean, now: Long) {
            val screenSize = app.resources.configuration.screenLayout and Configuration.SCREENLAYOUT_SIZE_MASK
            val tablet = screenSize >= Configuration.SCREENLAYOUT_SIZE_LARGE
            val info = JSONObject().put("platform", "app").put("device", if (tablet) "tablet" else "mobile")
                .put("os", "Android ${Build.VERSION.RELEASE}").put("browser", "app ${BuildConfig.VERSION_NAME}")
            val first = installSession == null && current == null
            val session = Session(UUID.randomUUID().toString(), info, fromLink)
            if (first) installSession = session.id
            (if (first && !fromLink) installCampaign else campaign).addTo(info)
            current = session
            lastActivity = now
        }

        private fun finishProduct(now: Long, elapsed: Long) {
            val started = productSince ?: return
            val screen = visible ?: return
            productSince = null
            enqueue("product_time", JSONObject().put("slug", screen.productSlug)
                .put("seconds", (elapsed - started).coerceAtLeast(0L) / 1000), screen, now)
        }

        private fun enqueue(type: String, props: JSONObject, screen: AnalyticsScreen, now: Long) {
            val session = current ?: return
            if (!session.info.has("landing_path")) session.info.put("landing_path", screen.path.take(200))
            val event = JSONObject().put("type", type).put("at", Instant.ofEpochMilli(now).toString())
                .put("path", screen.path.take(200)).put("product_slug", screen.productSlug?.take(120))
                .put("category", screen.category?.take(120)).put("props", props)
            events.add(QueuedEvent(session, now, event))
            prune()
        }

        private fun prune(): Boolean {
            val before = events.size
            val cutoff = System.currentTimeMillis() - EVENT_TTL
            events.removeAll { it.at < cutoff }
            if (events.size > QUEUE_LIMIT) events.subList(0, events.size - QUEUE_LIMIT).clear()
            return events.size != before
        }

        private fun requestFlush() {
            if (prune()) persist()
            if (!installChecked) {
                flushAfterLookup = true
                return
            }
            if (flushing || events.isEmpty() || SystemClock.elapsedRealtime() < retryAt) return
            flushing = true
            scope.launch {
                try {
                    while (events.isNotEmpty()) {
                        prune()
                        val session = events.firstOrNull()?.session ?: break
                        val batch = events.filter { it.session.id == session.id }.take(BATCH_LIMIT)
                        val payload = JSONObject().put("vid", visitor).put("sid", session.id).put("platform", "app")
                            .put("events", JSONArray(batch.map { it.json }))
                        if (!session.announced) payload.put("session", session.info)
                        val status = withContext(Dispatchers.IO) { post(payload.toString()) }
                        // A batch the server rejects outright (bad data, too large) would never succeed, so drop it.
                        val rejected = status == 400 || status == 413
                        if (status != 204 && !rejected) {
                            retryAt = SystemClock.elapsedRealtime() + FLUSH_INTERVAL
                            break
                        }
                        session.announced = true
                        events.removeAll(batch.toSet())
                        persist()
                    }
                } catch (_: Exception) {
                    retryAt = SystemClock.elapsedRealtime() + FLUSH_INTERVAL
                } finally {
                    flushing = false
                }
            }
        }

        private fun restore() = runCatching {
            val saved = JSONObject(prefs.getString("session_state", "{}") ?: "{}")
            val sessions = mutableMapOf<String, Session>()
            val rows = saved.optJSONArray("sessions") ?: JSONArray()
            for (i in 0 until rows.length()) {
                val row = rows.getJSONObject(i)
                val id = row.getString("id")
                sessions[id] = Session(id, row.getJSONObject("info"), row.optBoolean("from_link"), row.getBoolean("announced"))
            }
            current = sessions[saved.optString("current")]
            val queued = saved.optJSONArray("events") ?: JSONArray()
            for (i in 0 until queued.length()) {
                val row = queued.getJSONObject(i)
                val session = sessions[row.getString("sid")] ?: continue
                events.add(QueuedEvent(session, row.getLong("at"), row.getJSONObject("event")))
            }
        }

        private fun persist() {
            val sessions = (events.map { it.session } + listOfNotNull(current)).distinctBy { it.id }
            val saved = JSONObject().put("current", current?.id)
                .put("sessions", JSONArray(sessions.map {
                    JSONObject().put("id", it.id).put("info", it.info).put("from_link", it.fromLink).put("announced", it.announced)
                })).put("events", JSONArray(events.map {
                    JSONObject().put("sid", it.session.id).put("at", it.at).put("event", it.json)
                }))
            prefs.edit().putString("visitor", visitor).putString("session_state", saved.toString())
                .putLong("last_activity", lastActivity).putString("install_session", installSession)
                .putString("install_campaign", JSONObject().also(installCampaign::addTo).toString())
                .putBoolean("install_checked", installChecked).commit()
            persistedActivity = lastActivity
        }
    }
}

private suspend fun readInstallCampaign(context: Context): Campaign? {
    val client = InstallReferrerClient.newBuilder(context).build()
    val setup = CompletableDeferred<Boolean>()
    try {
        client.startConnection(object : InstallReferrerStateListener {
            override fun onInstallReferrerSetupFinished(responseCode: Int) {
                setup.complete(responseCode == InstallReferrerClient.InstallReferrerResponse.OK)
            }

            override fun onInstallReferrerServiceDisconnected() {
                setup.complete(false)
            }
        })
        if (!setup.await()) return null
        val raw = client.installReferrer.installReferrer
        return Campaign.from(Uri.parse("https://referrer.invalid/?$raw"))
    } finally {
        runCatching { client.endConnection() }
    }
}

private fun post(payload: String): Int {
    val connection = URL("$SHOP_ORIGIN/api/a").openConnection() as HttpsURLConnection
    return try {
        connection.requestMethod = "POST"
        connection.instanceFollowRedirects = false
        connection.connectTimeout = 5_000
        connection.readTimeout = 5_000
        connection.doOutput = true
        connection.setRequestProperty("Content-Type", "application/json")
        val body = payload.toByteArray(Charsets.UTF_8)
        connection.setFixedLengthStreamingMode(body.size)
        connection.outputStream.use { it.write(body) }
        connection.responseCode
    } finally {
        connection.disconnect()
    }
}
