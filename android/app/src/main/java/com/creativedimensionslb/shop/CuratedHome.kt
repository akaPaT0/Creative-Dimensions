package com.creativedimensionslb.shop

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.Instant

private data class CollectionCard(val category: String, val title: String, val description: String, val cover: String)
private val collections = listOf(
    CollectionCard("keychains", "Keychains", "Cars, cute & custom rings", "bmw-m4-f82-gront-keychain"),
    CollectionCard("accessories", "Accessories", "Lighter cases & pocket gear", "dragon-themed-bic-lighter-covers"),
    CollectionCard("desk-add-ons", "Desk Add-Ons", "Stands, holders & setups", "desk-note-holder"),
    CollectionCard("fanboys", "Fanboys", "Figurines & fandom prints", "full-scale-retractable-katana"),
    CollectionCard("new-arrivals", "New Arrivals", "Fresh drops across every category", ""),
    CollectionCard("tools", "Tools", "Coming soon", ""),
)

private data class SeasonalDrop(
    val category: String, val label: String, val eyebrow: String, val blurb: String,
    val picks: List<String>, val accent: Color, val background: Color, val endsAt: Instant? = null,
)

// Mirrors the currently active configuration in app/lib/home-event.ts.
private val seasons = listOf(
    SeasonalDrop("christmas", "Christmas", "The Christmas collection is here",
        "Reindeer, gnomes, ornaments and gifts with your names on them, designed and printed in-house in Lebanon.",
        listOf("knit-style-christmas-reindeer", "christmas-tree-advent-calendar", "santa-bowl",
            "red-hat-christmas-gnome", "nutcracker-decoration"), Color(0xFFB8DEC2), Color(0xFF16281E)),
    SeasonalDrop("halloween", "Berbara", "The Berbara drop is live",
        "Candy bowls, skulls and coffin lanterns for Saint Barbara night, designed and printed in-house in Lebanon.",
        listOf("screaming-ghost-candy-bowl", "halloween-coffin-lantern", "pumpkin-candy-bowl",
            "ghost-candy-bowl", "stitched-skull-candy-bowl"), Color(0xFFFFA271), Color(0xFF352016),
        Instant.parse("2026-12-04T22:00:00Z")),
)

@Composable
internal fun CuratedHome(products: List<Product>, offline: Boolean, modifier: Modifier,
    onBrowse: (String) -> Unit, onProduct: (Product) -> Unit, onQuote: () -> Unit, onRefresh: () -> Unit) {
    val featured = products.filter { it.featured }.take(10)
    val live = seasons.filter { drop -> (drop.endsAt == null || Instant.now() < drop.endsAt) &&
        products.any { it.category == drop.category } }
    val context = LocalContext.current
    var externalError by remember { mutableStateOf(false) }
    LazyColumn(modifier, contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 15.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(24.dp)) {
        if (offline) item { OfflineNotice(onRefresh) }
        item {
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp))
                    .background(Brush.verticalGradient(listOf(Color(0xFF271A16), Canvas))).padding(14.dp),
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text("Custom 3D Prints", color = Ink, fontSize = 33.sp, lineHeight = 37.sp,
                    fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center)
                Text("Made Different", color = Clay, fontSize = 33.sp, lineHeight = 37.sp,
                    fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center)
                Text("Custom parts, prototypes, props and business pieces, designed and printed in-house in Lebanon. Send us your idea or file and we’ll quote it.",
                    color = Muted, textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyMedium)
                Row(Modifier.padding(top = 5.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Button(onClick = onQuote, modifier = Modifier.weight(1f), shape = Tile) { Text("Get a Quote") }
                    OutlinedButton(onClick = { onBrowse("") }, modifier = Modifier.weight(1f), shape = Tile) { Text("Browse Shop") }
                }
                Text("Send a file, photo or sketch · Pick your colours\nDelivery across Lebanon",
                    color = Muted, textAlign = TextAlign.Center, style = MaterialTheme.typography.labelMedium)
            }
        }
        if (live.isNotEmpty()) item { SeasonalShowcase(live, products, onBrowse, onProduct) }
        else {
            val hero = listOf("full-scale-retractable-katana", "minecraft-armor-stand", "qr-payment-stand")
                .mapNotNull { slug -> products.firstOrNull { it.slug == slug } }
            if (hero.isNotEmpty()) item { HomeProducts(hero, onProduct) }
        }
        if (featured.isNotEmpty()) item {
            HomeSectionTitle("Featured", "Our most-loved prints right now", "See all") { onBrowse("") }
            HomeProducts(featured, onProduct)
        }
        item {
            HomeSectionTitle("Explore Collections", "3D prints organized by category", "View all") { onBrowse("") }
            LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                items(collections, key = { it.category }) { collection ->
                    val cover = products.firstOrNull { it.category == collection.category && it.slug == collection.cover }
                        ?: products.firstOrNull { it.category == collection.category || (collection.category == "new-arrivals" && it.isNew) }
                    val tile = @Composable {
                        Column(Modifier.width(148.dp).padding(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            if (cover != null) ProductImage(cover.photos.firstOrNull(), null,
                                Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(12.dp)))
                            else Box(Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(12.dp)).background(Tint),
                                contentAlignment = Alignment.Center) { Text("Tools", color = Muted) }
                            Text(collection.title, fontWeight = FontWeight.SemiBold)
                            Text(collection.description, color = Muted, style = MaterialTheme.typography.labelMedium, minLines = 2)
                        }
                    }
                    if (collection.category == "tools") Surface(color = Paper, shape = Tile, content = tile)
                    else Surface(onClick = { onBrowse(collection.category) }, color = Paper, shape = Tile, content = tile)
                }
            }
        }
        item {
            Surface(color = Paper, shape = Tile) {
                Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SectionTitle("Got something in mind?")
                    Text("Send us a photo, sketch or idea. We’ll show you a preview and a price before we print.", color = Muted)
                    Button(onClick = onQuote, shape = Tile) { Text("Request Custom") }
                }
            }
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                SocialCard("@creativedimensions.lb", "New prints and work in progress", "Follow") {
                    externalError = !openLink(context, Uri.parse("https://instagram.com/creativedimensions.lb"))
                }
                SocialCard("+961 70 304 007", "Questions? Message us on WhatsApp", "Chat") {
                    externalError = !openLink(context, Uri.parse("https://wa.me/96170304007"))
                }
                if (externalError) Text("Couldn’t open the link.", color = MaterialTheme.colorScheme.error)
            }
        }
    }
}

@Composable
private fun SeasonalShowcase(live: List<SeasonalDrop>, products: List<Product>,
    onBrowse: (String) -> Unit, onProduct: (Product) -> Unit) {
    var choice by rememberSaveable { mutableStateOf("") }
    val drop = live.firstOrNull { it.category == choice } ?: live.first()
    val matching = products.filter { it.category == drop.category }
    val picks = (drop.picks.mapNotNull { slug -> matching.firstOrNull { it.slug == slug } } + matching)
        .distinctBy { it.id }.take(5)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (live.size > 1) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
            live.forEach { season ->
                FilterChip(drop.category == season.category, { choice = season.category }, label = { Text(season.label) },
                    modifier = Modifier.padding(horizontal = 4.dp))
            }
        }
        Surface(shape = RoundedCornerShape(24.dp), color = drop.background) {
            Column(Modifier.fillMaxWidth().padding(14.dp), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(drop.eyebrow, color = drop.accent, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                Text(drop.label, fontSize = 37.sp, fontWeight = FontWeight.ExtraBold, color = Ink, lineHeight = 42.sp)
                key(drop.category) { HomeProducts(picks, onProduct) }
                Text(drop.blurb, color = Muted, textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyMedium)
                Button(onClick = { onBrowse(drop.category) }, shape = Tile,
                    colors = ButtonDefaults.buttonColors(containerColor = drop.accent, contentColor = Canvas)) {
                    Text("Shop ${drop.label}")
                }
            }
        }
    }
}

@Composable
private fun HomeProducts(products: List<Product>, onProduct: (Product) -> Unit) {
    LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        items(products, key = { it.id }) { ProductCard(it, Modifier.width(160.dp), onProduct) }
    }
}

@Composable
private fun HomeSectionTitle(title: String, subtitle: String, action: String, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(bottom = 9.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            SectionTitle(title)
            Text(subtitle, color = Muted, style = MaterialTheme.typography.bodySmall)
        }
        TextButton(onClick = onClick) { Text(action) }
    }
}

@Composable
private fun SocialCard(name: String, description: String, button: String, onClick: () -> Unit) {
    Surface(onClick = onClick, shape = Tile, color = Paper) {
        Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(name, fontWeight = FontWeight.SemiBold)
                Text(description, color = Muted, style = MaterialTheme.typography.bodySmall)
            }
            Text(button, color = Clay)
        }
    }
}

internal fun openLink(context: Context, uri: Uri): Boolean = try {
    context.startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE))
    true
} catch (_: ActivityNotFoundException) {
    false
}
