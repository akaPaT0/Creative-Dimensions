package com.creativedimensionslb.shop

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

class NativeShopActivity : ComponentActivity() {
    private var shortcut by mutableStateOf<String?>(null)
    private var shortcutEvent by mutableIntStateOf(0)
    private var authReturn by mutableStateOf<android.net.Uri?>(null)
    private var authEvent by mutableIntStateOf(0)
    private lateinit var updates: AppUpdates

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        updates = AppUpdates(this)
        if (savedInstanceState == null) updates.check()
        val dark = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
        enableEdgeToEdge(statusBarStyle = dark, navigationBarStyle = dark)
        if (savedInstanceState == null) { handleShortcut(intent); handleAuthReturn(intent) }
        val shop = ShopData(applicationContext)
        CatalogPhotos.install()
        val photos = CatalogPhotos(assets)
        setContent { CreativeShop(shop, photos, shortcut, shortcutEvent, authReturn, authEvent) }
    }

    override fun onResume() {
        super.onResume()
        updates.resume()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleShortcut(intent)
        handleAuthReturn(intent)
    }

    private fun handleAuthReturn(intent: Intent) {
        val data = intent.data ?: return
        if (intent.action == Intent.ACTION_VIEW && data.toString().startsWith(GOOGLE_RETURN)) { authReturn = data; authEvent++ }
    }

    private fun handleShortcut(intent: Intent) {
        shortcut = when (intent.action) {
            "com.creativedimensionslb.shop.OPEN_CART" -> "Cart"
            "com.creativedimensionslb.shop.OPEN_SHOP" -> "Shop"
            "com.creativedimensionslb.shop.OPEN_QUOTE" -> "Quote"
            else -> null
        }
        if (shortcut != null) shortcutEvent++
    }
}
