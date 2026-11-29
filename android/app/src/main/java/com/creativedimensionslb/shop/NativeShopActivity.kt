package com.creativedimensionslb.shop

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

class NativeShopActivity : ComponentActivity() {
    private var shortcut by mutableStateOf<String?>(null)
    private var shortcutEvent by mutableIntStateOf(0)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (savedInstanceState == null) handleShortcut(intent)
        val shop = ShopData(applicationContext)
        setContent { CreativeShop(shop, shortcut, shortcutEvent) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleShortcut(intent)
    }

    private fun handleShortcut(intent: Intent) {
        shortcut = when (intent.action) {
            "com.creativedimensionslb.shop.OPEN_CART" -> "Cart"
            "com.creativedimensionslb.shop.OPEN_SHOP" -> "Shop"
            else -> null
        }
        if (shortcut != null) shortcutEvent++
    }
}
