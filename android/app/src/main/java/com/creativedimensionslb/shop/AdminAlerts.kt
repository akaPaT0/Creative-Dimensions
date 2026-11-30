package com.creativedimensionslb.shop

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

private const val WORK = "cd-admin-alerts"
private const val CHANNEL = "shop_activity"

/** Background checks for the shop owner: a phone notification for each new order or review. */
internal object AdminAlerts {
    fun schedule(context: Context) {
        val request = PeriodicWorkRequestBuilder<AdminAlertsWorker>(15, TimeUnit.MINUTES)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, request)
    }

    fun cancel(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork(WORK)
        context.getSharedPreferences("admin_alerts", Context.MODE_PRIVATE).edit().clear().apply()
    }
}

internal class AdminAlertsWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val account = ShopAccount(applicationContext)
        if (account.session == null) {
            AdminAlerts.cancel(applicationContext)
            return Result.success()
        }
        when (account.isAdmin()) {
            false -> { AdminAlerts.cancel(applicationContext); return Result.success() }
            null -> return Result.retry()
            true -> Unit
        }
        val feed = runCatching { account.adminFeed() }.getOrElse { return Result.retry() }
        val prefs = applicationContext.getSharedPreferences("admin_alerts", Context.MODE_PRIVATE)
        val events = mutableListOf<AdminEvent>()
        for ((key, list) in listOf("orders" to feed.orders, "reviews" to feed.reviews)) {
            val newest = list.maxOfOrNull { it.createdAt } ?: continue
            val since = prefs.getString(key, null)
            // First run: remember where we are without announcing the backlog.
            if (since != null) events += list.filter { it.createdAt > since }.sortedBy { it.createdAt }.takeLast(5)
            if (since == null || newest > since) prefs.edit().putString(key, newest).apply()
        }
        events.forEach { notify(it) }
        return Result.success()
    }

    private fun notify(event: AdminEvent) {
        val context = applicationContext
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val manager = context.getSystemService(NotificationManager::class.java)
        if (manager.getNotificationChannel(CHANNEL) == null) {
            manager.createNotificationChannel(NotificationChannel(CHANNEL, "Orders and reviews", NotificationManager.IMPORTANCE_HIGH)
                .apply { description = "New shop orders and reviews (owner only)" })
        }
        val open = PendingIntent.getActivity(context, 0,
            Intent(context, NativeShopActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val notification = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_shop)
            .setContentTitle(event.title)
            .setContentText(event.text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(event.text))
            .setContentIntent(open)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()
        runCatching { NotificationManagerCompat.from(context).notify(event.id.hashCode(), notification) }
    }
}
