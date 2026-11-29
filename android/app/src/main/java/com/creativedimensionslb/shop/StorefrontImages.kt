package com.creativedimensionslb.shop

import android.content.res.AssetManager
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import org.json.JSONObject

internal class CatalogPhotos(assets: AssetManager) {
    private val variants = JSONObject(
        assets.open("static-image-variants.json").bufferedReader().use { it.readText() }
    )

    fun bundled(original: String?, width: Int): String? {
        val key = original?.let(::catalogAssetKey) ?: return null
        val file = variants.optJSONObject(key)?.optString(width.toString())?.takeIf { it.isNotBlank() } ?: return null
        return "file:///android_asset/catalog-variants/$file"
    }
}

internal val LocalCatalogPhotos = staticCompositionLocalOf<CatalogPhotos?> { null }

@Composable
internal fun ProductImage(
    url: String?,
    description: String?,
    modifier: Modifier,
    scale: ContentScale = ContentScale.Crop,
    large: Boolean = false,
    retryVisible: Boolean = false,
) {
    val photos = LocalCatalogPhotos.current
    val bundled = remember(url, large, photos) { photos?.bundled(url, if (large) 800 else 400) }
    val context = LocalContext.current
    var attempt by remember(url, bundled) { mutableIntStateOf(0) }
    var failed by remember(url, bundled, attempt) { mutableStateOf(url == null) }
    var loading by remember(url, bundled, attempt) { mutableStateOf(url != null) }
    val source = if (attempt == 0) bundled ?: url else url
    Box(modifier.background(MaterialTheme.colorScheme.surfaceVariant), contentAlignment = Alignment.Center) {
        if (source != null) key(source, attempt) {
            val request = remember(context, source) { ImageRequest.Builder(context).data(source).build() }
            AsyncImage(request, description, Modifier.matchParentSize(), contentScale = scale,
                onLoading = { loading = true },
                onSuccess = { loading = false; failed = false },
                onError = {
                    if (attempt == 0 && bundled != null && url != null) attempt++
                    else { loading = false; failed = true }
                })
        }
        if (loading) Placeholder(Modifier.matchParentSize()
            .semantics { contentDescription = "Loading photo" }, radius = 0)
        if (failed) {
            if (retryVisible && url != null) {
                Button(onClick = { attempt++ }) { Text("Retry photo") }
            } else {
                Text("Photo unavailable", Modifier.padding(4.dp), style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
internal fun Placeholder(modifier: Modifier, radius: Int = 8) {
    Box(modifier.clip(RoundedCornerShape(radius.dp)).background(MaterialTheme.colorScheme.surfaceVariant))
}

@Composable
internal fun StorefrontLoading(screen: String, modifier: Modifier) {
    Column(modifier.padding(18.dp).semantics { contentDescription = "Loading $screen" },
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        when (screen) {
            "product" -> {
                Placeholder(Modifier.fillMaxWidth().aspectRatio(1f), 18)
                Placeholder(Modifier.width(120.dp).height(14.dp))
                Placeholder(Modifier.fillMaxWidth(.8f).height(30.dp))
                Placeholder(Modifier.fillMaxWidth().height(14.dp))
                Placeholder(Modifier.fillMaxWidth().height(48.dp), 16)
            }
            "Shop" -> {
                Placeholder(Modifier.width(105.dp).height(28.dp))
                Placeholder(Modifier.fillMaxWidth().height(53.dp), 16)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    repeat(3) { Placeholder(Modifier.weight(1f).height(30.dp), 20) }
                }
                repeat(2) {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        repeat(2) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                                Placeholder(Modifier.fillMaxWidth().aspectRatio(1f), 16)
                                Placeholder(Modifier.fillMaxWidth(.8f).height(15.dp))
                                Placeholder(Modifier.width(47.dp).height(13.dp))
                            }
                        }
                    }
                }
            }
            else -> {
                Placeholder(Modifier.fillMaxWidth(.75f).align(Alignment.CenterHorizontally).height(65.dp))
                Placeholder(Modifier.fillMaxWidth(.88f).align(Alignment.CenterHorizontally).height(40.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    repeat(2) { Placeholder(Modifier.weight(1f).height(46.dp), 16) }
                }
                Placeholder(Modifier.fillMaxWidth().height(280.dp), 20)
                Placeholder(Modifier.width(100.dp).height(26.dp))
            }
        }
    }
}
