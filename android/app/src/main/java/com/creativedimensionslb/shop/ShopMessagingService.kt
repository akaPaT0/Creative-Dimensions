package com.creativedimensionslb.shop

import android.app.PendingIntent
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import java.net.URL
import javax.net.ssl.HttpsURLConnection

internal const val OPEN_CD_NOTIFICATION = "OPEN_CD_NOTIFICATION"

internal data class NotificationTarget(val id: String, val kind: String, val url: String?) {
    val channel: String get() = when (kind) {
        "order" -> ORDER_CHANNEL
        "promo", "event" -> PROMO_CHANNEL
        else -> ACCOUNT_CHANNEL
    }

    companion object {
        fun fromIntent(intent: Intent): NotificationTarget? {
            if (intent.action != OPEN_CD_NOTIFICATION) return null
            return runCatching {
                fromPayload(intent.getStringExtra("id"), intent.getStringExtra("kind"), intent.getStringExtra("url"))
            }.getOrNull()
        }

        fun fromPayload(id: String?, kind: String?, url: String?): NotificationTarget? {
            if (kind !in setOf("order", "back_in_stock", "price_drop", "review_reply", "promo", "event")) return null
            return NotificationTarget(id.orEmpty().take(128), kind.orEmpty(), url?.take(2_048))
        }
    }
}

class ShopMessagingService : FirebaseMessagingService() {
    companion object {
        private val received = MutableStateFlow(0)
        internal val revision = received.asStateFlow()
    }

    override fun onNewToken(token: String) {
        if (Push.configured(this)) Push.newToken(this, token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        if (!Push.initialize(this)) return
        val data = message.data
        val target = NotificationTarget.fromPayload(data["id"], data["kind"], data["url"]) ?: return
        received.update { it + 1 }
        if (!Push.allowed(this) || target.channel == PROMO_CHANNEL && !Push.promos(this)) return
        if (target.channel != PROMO_CHANNEL && ShopAccount.current(this).session == null) return

        val payload = message.notification
        val title = payload?.title ?: data["title"] ?: return
        val body = payload?.body ?: data["body"].orEmpty()
        val tag = data["tag"] ?: payload?.tag ?: target.id.ifBlank { message.messageId ?: title }
        // The tag is part of the PendingIntent identity, including when an order update replaces a previous one.
        val intent = Intent(this, NativeShopActivity::class.java).setAction(OPEN_CD_NOTIFICATION)
            .setData(Uri.Builder().scheme("cd-notification").authority("open").appendPath(tag).build())
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)
            .putExtra("id", target.id).putExtra("kind", target.kind).putExtra("url", target.url)
        val pending = PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val builder = NotificationCompat.Builder(this, target.channel)
            .setSmallIcon(R.drawable.ic_stat_shop)
            .setContentTitle(title)
            .setContentText(body)
            .setContentIntent(pending)
            .setAutoCancel(true)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        val notify = NotificationManagerCompat.from(this)
        notificationImage(payload?.imageUrl?.toString() ?: data["image"])?.let {
            builder.setStyle(NotificationCompat.BigPictureStyle().bigPicture(it).setSummaryText(body))
        }
        runCatching { notify.notify(tag, 0, builder.build()) }
    }
}

private fun notificationImage(source: String?): Bitmap? = runCatching {
    val url = URL(source ?: return null)
    if (url.protocol != "https") return null
    val connection = (url.openConnection() as HttpsURLConnection).apply {
        connectTimeout = 1_500
        readTimeout = 1_500
        instanceFollowRedirects = false
    }
    try {
        val start = SystemClock.elapsedRealtime()
        if (connection.responseCode != 200) return null
        val limit = 1024 * 1024
        val bytes = connection.inputStream.use { input ->
            val output = java.io.ByteArrayOutputStream()
            val buffer = ByteArray(8192)
            while (true) {
                if (SystemClock.elapsedRealtime() - start > 3_000) return null
                val count = input.read(buffer)
                if (count < 0) break
                if (output.size() + count > limit) return null
                output.write(buffer, 0, count)
            }
            output.toByteArray()
        }
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
        options.inJustDecodeBounds = false
        options.inSampleSize = 1
        while (maxOf(options.outWidth, options.outHeight) / options.inSampleSize > 1_024) options.inSampleSize *= 2
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    } finally {
        connection.disconnect()
    }
}.getOrNull()
