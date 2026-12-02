package com.creativedimensionslb.shop

import android.content.Context
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.net.URL
import java.text.NumberFormat
import java.util.Locale
import javax.net.ssl.HttpsURLConnection
import kotlin.math.roundToLong

internal const val SHOP_ORIGIN = "https://www.creativedimensionslb.com"
private const val IMAGE_HOST = "ypevaawhxhupjxjgkwdp.supabase.co"
private const val IMAGE_PREFIX = "/storage/v1/object/public/product_images/"
private const val MAX_CATALOG_BYTES = 2_000_000
private const val MAX_CART_LINES = 40
internal const val MAX_QUANTITY = 100

internal data class Choice(val label: String, val cents: Long)
internal data class ColourOption(val label: String, val hex: String, val secondHex: String, val photos: List<String>)
internal data class Personalization(val label: String, val example: String, val maxLength: Int, val required: Boolean)

internal data class Product(
    val id: String,
    val slug: String,
    val name: String,
    val category: String,
    val subCategory: String,
    val description: String,
    val cents: Long,
    val photos: List<String>,
    val colours: List<ColourOption>,
    val options: List<Choice>,
    val personalization: Personalization?,
    val featured: Boolean,
    val isNew: Boolean,
) {
    val startingPrice: Long get() = options.minOfOrNull { it.cents } ?: cents
}

internal data class CartLine(
    val productId: String,
    val name: String,
    val photo: String?,
    val colour: String,
    val option: String,
    val personalization: String,
    val cents: Long,
    val quantity: Int,
    val slug: String? = null,
) {
    fun sameSelection(other: CartLine) =
        productId == other.productId && colour == other.colour &&
            option == other.option && personalization == other.personalization
}

internal class ShopData(context: Context) {
    private val catalogCache = context.cacheDir.resolve("public-catalog.json")
    private val cart = context.getSharedPreferences("shop_cart", Context.MODE_PRIVATE)

    suspend fun cachedProducts(): List<Product> = withContext(Dispatchers.IO) {
        runCatching { parseCatalog(catalogCache.readText()) }.getOrDefault(emptyList())
    }

    suspend fun fetchProducts(): List<Product> = withContext(Dispatchers.IO) {
        val connection = URL("$SHOP_ORIGIN/api/products").openConnection() as HttpsURLConnection
        try {
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 8_000
            connection.readTimeout = 10_000
            connection.setRequestProperty("Accept", "application/json")
            if (connection.responseCode != 200) throw IOException("Catalog unavailable")
            val bytes = connection.inputStream.use { it.readBounded() }
            val payload = bytes.toString(Charsets.UTF_8)
            val products = parseCatalog(payload)
            runCatching { catalogCache.writeText(payload) }
            products
        } finally {
            connection.disconnect()
        }
    }

    fun cartLines(): List<CartLine> = runCatching {
        JSONArray(cart.getString("lines", "[]")).objects().mapNotNull { row ->
            val quantity = row.optInt("quantity")
            val cents = row.optLong("cents", -1)
            if (quantity !in 1..MAX_QUANTITY || cents !in 0..100_000_000) return@mapNotNull null
            CartLine(
                productId = row.getString("product"),
                name = row.getString("name"),
                photo = imageUrl(row.optString("photo")),
                colour = row.optString("colour"),
                option = row.optString("option"),
                personalization = row.optString("personalization"),
                cents = cents,
                quantity = quantity,
                slug = row.optString("slug").takeIf { it.isNotBlank() && it != "null" },
            )
        }.take(MAX_CART_LINES)
    }.getOrDefault(emptyList())

    fun likes(): Set<String> = cart.getStringSet("likes", emptySet()).orEmpty().toSet()

    fun saveLikes(ids: Set<String>) {
        cart.edit().putStringSet("likes", ids.take(500).toSet()).apply()
    }

    fun saveCart(lines: List<CartLine>) {
        val json = JSONArray()
        lines.forEach { line ->
            json.put(JSONObject().put("product", line.productId).put("name", line.name)
                .put("photo", line.photo).put("colour", line.colour).put("option", line.option)
                .put("personalization", line.personalization).put("cents", line.cents)
                .put("quantity", line.quantity).put("slug", line.slug))
        }
        cart.edit().putString("lines", json.toString()).apply()
    }
}

internal fun addCartLine(lines: List<CartLine>, selection: CartLine): List<CartLine>? {
    val index = lines.indexOfFirst { it.sameSelection(selection) }
    if (index == -1) return if (lines.size < MAX_CART_LINES) lines + selection else null
    val quantity = lines[index].quantity + selection.quantity
    if (quantity > MAX_QUANTITY) return null
    return lines.toMutableList().apply { set(index, selection.copy(quantity = quantity)) }
}

private fun parseCatalog(payload: String): List<Product> {
    val root = JSONObject(payload)
    if (!root.optBoolean("ok")) throw JSONException("Catalog unavailable")
    return root.getJSONArray("products").objects().mapNotNull { row ->
        val id = row.optString("id").trim()
        val name = row.optString("name").trim()
        val category = row.optString("category").trim()
        val price = row.money("priceUSD") ?: return@mapNotNull null
        if (id.isEmpty() || name.isEmpty() || category.isEmpty()) return@mapNotNull null
        val photos = (row.optJSONArray("images")?.let { images ->
            (0 until images.length()).mapNotNull { imageUrl(images.optString(it)) }
        }.orEmpty() + listOfNotNull(imageUrl(row.optString("image")))).distinct()
        val colours = row.optJSONArray("variants").objects().mapNotNull { variant ->
            val label = variant.optString("label").trim()
            if (label.isEmpty()) return@mapNotNull null
            ColourOption(label, variant.optString("hex"), variant.optString("hex2"),
                listOfNotNull(imageUrl(variant.optString("image"))))
        }.groupBy { it.label.lowercase(Locale.ROOT) }.values.map { entries ->
            entries.first().copy(photos = entries.flatMap { it.photos }.distinct())
        }
        val options = row.optJSONArray("priceOptions").objects().mapNotNull { option ->
            val label = option.optString("label").trim()
            val cents = option.money("priceUSD")
            if (label.isEmpty() || cents == null) null else Choice(label, cents)
        }
        val personalization = row.optJSONObject("personalization")?.let {
            Personalization(
                it.optString("label").ifBlank { "Name" }, it.optString("placeholder"),
                it.optInt("maxLength", 60).coerceIn(1, 60), it.optBoolean("required"),
            )
        }
        Product(id, row.optString("slug"), name, category, row.optString("subCategory"), row.optString("description"),
            price, photos, colours, options, personalization, row.optBoolean("featured"), row.optBoolean("isNew"))
    }.distinctBy { it.id }
}

private fun JSONArray?.objects(): List<JSONObject> =
    if (this == null) emptyList() else (0 until length()).mapNotNull(::optJSONObject)

private fun JSONObject.money(key: String): Long? =
    optDouble(key).takeIf { it.isFinite() && it in 0.0..1_000_000.0 }?.times(100)?.roundToLong()

private fun imageUrl(value: String): String? {
    if (value.startsWith("/") && !value.startsWith("//") && '\\' !in value) return SHOP_ORIGIN + value
    val url = runCatching { URL(value) }.getOrNull() ?: return null
    if (url.protocol != "https" || url.userInfo != null || (url.port != -1 && url.port != 443)) return null
    return when {
        url.host.equals("www.creativedimensionslb.com", ignoreCase = true) -> url.toExternalForm()
        url.host == IMAGE_HOST && url.path.startsWith(IMAGE_PREFIX) -> url.toExternalForm()
        else -> null
    }
}

internal fun catalogAssetKey(url: String): String? {
    val uri = Uri.parse(url)
    val path = uri.path ?: return null
    val version = uri.getQueryParameter("v")?.takeIf { it.matches(Regex("[0-9]{1,16}")) }
    return when {
        uri.host == "www.creativedimensionslb.com" -> "site$path"
        uri.host == IMAGE_HOST && path.startsWith(IMAGE_PREFIX) ->
            path.removePrefix(IMAGE_PREFIX) + (version?.let { "@$it" }.orEmpty())
        else -> null
    }
}

private fun java.io.InputStream.readBounded(): ByteArray {
    val output = java.io.ByteArrayOutputStream()
    val buffer = ByteArray(8192)
    while (true) {
        val count = read(buffer)
        if (count < 0) return output.toByteArray()
        if (output.size() + count > MAX_CATALOG_BYTES) throw IOException("Catalog response too large")
        output.write(buffer, 0, count)
    }
}

internal fun usd(cents: Long): String = NumberFormat.getCurrencyInstance(Locale.US).format(cents / 100.0)

internal fun collectionName(value: String): String = when (value) {
    "desk-add-ons" -> "Desk Add-Ons"
    "figurines-collectibles" -> "Figurines & Collectibles"
    "fanboys" -> "Fanboys & Gaming"
    "home-living" -> "Home & Living"
    "halloween" -> "Halloween"
    else -> value.split('-', '_').joinToString(" ") { it.replaceFirstChar(Char::uppercase) }
}
