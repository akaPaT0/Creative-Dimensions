package com.creativedimensionslb.shop

import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.google.android.play.core.appupdate.AppUpdateInfo
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.UpdateAvailability

/** True when Play has a newer version: the app shows an "Update available" banner. */
internal var updateOffered by mutableStateOf(false)

private const val CHECK_EVERY_MS = 30 * 60_000L

/**
 * Google Play in-app updates. Checked every time the app is opened or returned to (at most every 30 minutes).
 * Play's own update screen opens when allowed; otherwise, or if it's closed, the app shows its own banner.
 * Works only for installs from Google Play (not the beta APKs).
 */
internal class AppUpdates(private val activity: ComponentActivity) {
    private val manager = AppUpdateManagerFactory.create(activity)
    private var lastCheck = 0L
    private val launcher: ActivityResultLauncher<IntentSenderRequest> =
        activity.registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { result ->
            if (result.resultCode != android.app.Activity.RESULT_OK) updateOffered = true
        }

    /** Call from onResume: finishes an update already started, and checks for a new one. */
    fun onResume() {
        manager.appUpdateInfo.addOnSuccessListener { info ->
            when (info.updateAvailability()) {
                UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS -> start(info)
                UpdateAvailability.UPDATE_AVAILABLE -> {
                    updateOffered = true
                    val now = System.currentTimeMillis()
                    if (now - lastCheck > CHECK_EVERY_MS) { lastCheck = now; start(info) }
                }
                else -> updateOffered = false
            }
        }.addOnFailureListener { Log.i("CDUpdate", "Update check unavailable: ${it.message}") }
    }

    private fun start(info: AppUpdateInfo) {
        val type = when {
            info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE) -> AppUpdateType.IMMEDIATE
            info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE) -> AppUpdateType.FLEXIBLE
            else -> return
        }
        runCatching { manager.startUpdateFlowForResult(info, launcher, AppUpdateOptions.newBuilder(type).build()) }
            .onFailure { Log.w("CDUpdate", "Couldn't start the update flow", it) }
    }

    /** The banner's Update button: Play's update screen, or the Play Store page as a fallback. */
    fun openUpdate() {
        manager.appUpdateInfo.addOnSuccessListener { info ->
            if (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
                info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) start(info) else openStore()
        }.addOnFailureListener { openStore() }
    }

    private fun openStore() {
        val id = activity.packageName
        runCatching { activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$id"))) }
            .onFailure { activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$id"))) }
    }
}
