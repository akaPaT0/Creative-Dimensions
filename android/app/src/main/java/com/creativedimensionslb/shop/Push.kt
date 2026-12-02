package com.creativedimensionslb.shop

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import androidx.core.app.NotificationManagerCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.concurrent.TimeUnit

internal const val ORDER_CHANNEL = "orders"
internal const val ACCOUNT_CHANNEL = "account"
internal const val PROMO_CHANNEL = "promos"

internal object Push {
    private fun prefs(context: Context) = context.getSharedPreferences("shop_push", Context.MODE_PRIVATE)

    fun configured(context: Context) = listOf(R.string.firebase_project_id, R.string.firebase_app_id,
        R.string.firebase_api_key, R.string.firebase_sender_id).all { context.getString(it).isNotBlank() }

    @Synchronized
    fun initialize(context: Context): Boolean {
        if (!configured(context)) return false
        return runCatching {
            if (FirebaseApp.getApps(context).none { it.name == FirebaseApp.DEFAULT_APP_NAME }) {
                val options = FirebaseOptions.Builder()
                    .setProjectId(context.getString(R.string.firebase_project_id).trim())
                    .setApplicationId(context.getString(R.string.firebase_app_id).trim())
                    .setApiKey(context.getString(R.string.firebase_api_key).trim())
                    .setGcmSenderId(context.getString(R.string.firebase_sender_id).trim())
                    .build()
                FirebaseApp.initializeApp(context.applicationContext, options)
            }
            val manager = context.getSystemService(NotificationManager::class.java)
            manager.createNotificationChannels(listOf(
                NotificationChannel(ORDER_CHANNEL, "Order updates", NotificationManager.IMPORTANCE_HIGH),
                NotificationChannel(ACCOUNT_CHANNEL, "Account activity", NotificationManager.IMPORTANCE_DEFAULT),
                NotificationChannel(PROMO_CHANNEL, "Promos & sales", NotificationManager.IMPORTANCE_DEFAULT),
            ))
        }.isSuccess
    }

    fun allowed(context: Context) = NotificationManagerCompat.from(context).areNotificationsEnabled()

    fun ordersEnabled(context: Context): Boolean = allowed(context) &&
        context.getSystemService(NotificationManager::class.java)
            .getNotificationChannel(ORDER_CHANNEL)?.let { it.importance != NotificationManager.IMPORTANCE_NONE } == true

    fun promos(context: Context) = prefs(context).getBoolean("promos", true)

    fun setPromos(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean("promos", enabled).apply()
        sync(context, patchPromos = true)
    }

    fun newToken(context: Context, token: String) {
        saveToken(context, token)
        if (allowed(context)) sync(context)
    }

    private fun saveToken(context: Context, token: String) =
        prefs(context).edit().putString("token", token).apply()

    fun sync(context: Context, patchPromos: Boolean = false, unlink: Boolean = false) {
        if (!configured(context) || !allowed(context) && cachedToken(context) == null) return
        runCatching {
            val request = OneTimeWorkRequestBuilder<PushDeviceWorker>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setInputData(workDataOf("patch_promos" to patchPromos, "unlink" to unlink))
                .build()
            // Resolve the current account at execution and serialize writes to the device record.
            WorkManager.getInstance(context).enqueueUniqueWork("cd-push-device", ExistingWorkPolicy.APPEND_OR_REPLACE, request)
        }
    }

    fun signedOut(context: Context) {
        runCatching {
            val manager = context.getSystemService(NotificationManager::class.java)
            manager.activeNotifications.filter { it.notification.channelId == ORDER_CHANNEL || it.notification.channelId == ACCOUNT_CHANNEL }
                .forEach { manager.cancel(it.tag, it.id) }
        }
        sync(context, unlink = true)
    }

    private fun cachedToken(context: Context) = prefs(context).getString("token", null)

    suspend fun syncDevice(context: Context, patchPromos: Boolean, unlink: Boolean) = withContext(Dispatchers.IO) {
        if (!initialize(context)) return@withContext
        val account = ShopAccount.current(context)
        val cached = cachedToken(context)
        val enabled = allowed(context)
        // A cached token can still be unlinked after Android permission has been revoked.
        if (!enabled && !patchPromos && !unlink && account.session != null) return@withContext
        val token = (if (enabled) runCatching {
            Tasks.await(FirebaseMessaging.getInstance().token, 8, TimeUnit.SECONDS)
        }.getOrNull() else null) ?: cached ?: return@withContext
        saveToken(context, token)

        val userId = if (unlink) null else account.session?.userId
        val body = JSONObject().put("token", token).put("promos", promos(context))
        if (!patchPromos || cached != token) {
            val registration = JSONObject(body.toString()).put("platform", "android").put("app_version", BuildConfig.VERSION_NAME)
            account.notificationRequest(userId, "POST", "/devices", registration)
        }
        if (patchPromos) {
            account.notificationRequest(userId, "PATCH", "/devices", body)
        }
        Unit
    }
}

internal class PushDeviceWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        Push.syncDevice(applicationContext, inputData.getBoolean("patch_promos", false), inputData.getBoolean("unlink", false))
        return Result.success()
    }
}
