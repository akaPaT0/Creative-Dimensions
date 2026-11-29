package com.creativedimensionslb.shop

import android.content.Context
import android.content.res.AssetManager
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil3.ImageLoader
import coil3.SingletonImageLoader
import coil3.compose.AsyncImage
import coil3.disk.DiskCache
import coil3.disk.directory
import coil3.memory.MemoryCache
import coil3.request.CachePolicy
import coil3.request.ImageRequest
import coil3.request.crossfade
import org.json.JSONObject

/**
 * Maps catalog photos to the same resized WebP copies the website serves from its CDN
 * (`/catalog-variants/<hash>.webp`). Photos download once and stay in the disk cache.
 */
internal class CatalogPhotos(assets: AssetManager) {
    private val variants = runCatching {
        JSONObject(assets.open("static-image-variants.json").bufferedReader().use { it.readText() })
    }.getOrDefault(JSONObject())

    fun url(original: String?, width: Int): String? {
        if (original == null) return null
        val key = catalogAssetKey(original) ?: return original
        val sizes = variants.optJSONObject(key) ?: return original
        val pick = listOf(160, 400, 800, 1600).firstOrNull { it >= width && sizes.optString(it.toString()).isNotBlank() }
            ?: return original
        return "$SHOP_ORIGIN/catalog-variants/${sizes.getString(pick.toString())}"
    }

    /** Warms the disk cache with every card photo, so tiles are ready before they scroll into view. */
    fun prefetch(context: Context, products: List<Product>) {
        val loader = SingletonImageLoader.get(context)
        products.mapNotNull { url(it.photos.firstOrNull(), 400) }.distinct().forEach {
            loader.enqueue(ImageRequest.Builder(context).data(it).memoryCachePolicy(CachePolicy.DISABLED).build())
        }
    }

    companion object {
        fun install() {
            SingletonImageLoader.setSafe { ctx ->
                ImageLoader.Builder(ctx)
                    .memoryCache { MemoryCache.Builder().maxSizePercent(ctx, 0.25).build() }
                    .diskCache {
                        DiskCache.Builder().directory(ctx.cacheDir.resolve("photos"))
                            .maxSizeBytes(250L * 1024 * 1024).build()
                    }
                    .crossfade(220)
                    .build()
            }
        }
    }
}

internal val LocalCatalogPhotos = staticCompositionLocalOf<CatalogPhotos?> { null }

/** The website's `animate-pulse` placeholder block (`bg-white/[0.07]`). */
@Composable
internal fun Bone(modifier: Modifier, radius: Dp = 12.dp) {
    val pulse by rememberInfiniteTransition(label = "pulse").animateFloat(
        1f, .5f, infiniteRepeatable(tween(1000, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "alpha",
    )
    Box(modifier.graphicsLayer { alpha = pulse }.clip(RoundedCornerShape(radius)).background(CD.w(.07f)))
}

/** A catalog photo with a pulsing placeholder until it arrives. */
@Composable
internal fun Photo(
    original: String?,
    description: String?,
    modifier: Modifier,
    width: Int = 400,
    scale: ContentScale = ContentScale.Crop,
) {
    val photos = LocalCatalogPhotos.current
    val context = LocalContext.current
    val url = remember(original, width, photos) { photos?.url(original, width) ?: original }
    var loaded by remember(url) { mutableStateOf(false) }
    Box(modifier) {
        if (!loaded) Bone(Modifier.matchParentSize(), 0.dp)
        if (url != null) {
            val request = remember(url) { ImageRequest.Builder(context).data(url).build() }
            AsyncImage(request, description, Modifier.matchParentSize(), contentScale = scale,
                onSuccess = { loaded = true })
        }
    }
}
