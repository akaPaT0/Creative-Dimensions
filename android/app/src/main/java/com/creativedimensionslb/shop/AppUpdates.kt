package com.creativedimensionslb.shop

import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import com.google.android.play.core.appupdate.AppUpdateInfo
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.UpdateAvailability

/**
 * Google Play in-app updates: when a newer version is on Play, Play's own update screen opens inside the app
 * and installs it. Works only for installs from Google Play (not the beta APKs).
 */
internal class AppUpdates(private val activity: ComponentActivity) {
    private val manager = AppUpdateManagerFactory.create(activity)
    private val launcher: ActivityResultLauncher<IntentSenderRequest> =
        activity.registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { result ->
            if (result.resultCode != android.app.Activity.RESULT_OK) Log.i("CDUpdate", "Update not taken: ${result.resultCode}")
        }

    /** On app open: offer the update if Play has one. */
    fun check() {
        manager.appUpdateInfo.addOnSuccessListener { info ->
            if (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE) start(info)
        }.addOnFailureListener { Log.i("CDUpdate", "Update check unavailable: ${it.message}") }
    }

    /** On return to the app: finish an update that was already started. */
    fun resume() {
        manager.appUpdateInfo.addOnSuccessListener { info ->
            if (info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) start(info)
        }
    }

    private fun start(info: AppUpdateInfo) {
        // Prefer Play's full-screen "update now" flow; fall back to the background download if Play doesn't allow it.
        val type = when {
            info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE) -> AppUpdateType.IMMEDIATE
            info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE) -> AppUpdateType.FLEXIBLE
            else -> return
        }
        runCatching { manager.startUpdateFlowForResult(info, launcher, AppUpdateOptions.newBuilder(type).build()) }
            .onFailure { Log.w("CDUpdate", "Couldn't start the update flow", it) }
    }
}
