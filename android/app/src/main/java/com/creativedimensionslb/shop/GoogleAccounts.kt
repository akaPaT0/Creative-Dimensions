package com.creativedimensionslb.shop

import android.content.Context
import android.util.Base64
import android.util.Log
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialOption
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import java.security.MessageDigest
import java.security.SecureRandom

/** The shop's Google OAuth (web) client, the same one the website and Supabase use. */
private const val GOOGLE_WEB_CLIENT_ID = "55559163941-8p14g74frm4fuccc0vfjens4illpu6ig.apps.googleusercontent.com"

/** Why the last Google account prompt didn't show. Shown under the version on beta builds, to diagnose phones. */
internal var lastGoogleIssue by mutableStateOf<String?>(null)

internal sealed interface GooglePick {
    data class Picked(val idToken: String, val rawNonce: String) : GooglePick
    /** The customer closed the sheet. */
    data object Cancelled : GooglePick
    /** No Google account on the phone, or the picker isn't available: use the browser flow instead. */
    data object Unavailable : GooglePick
}

private sealed interface Attempt {
    data class Done(val pick: GooglePick) : Attempt
    data class NoAccount(val why: String) : Attempt
}

/**
 * Signs in with a Google account from the phone. The automatic prompt tries, in order:
 * the account last used here (one tap, or straight in), every Google account on the phone,
 * and never opens Google's full screen by itself. A tap on Sign in or the Google button opens the full chooser.
 */
internal suspend fun pickGoogleAccount(activity: Context, explicit: Boolean = false): GooglePick {
    val raw = Base64.encodeToString(ByteArray(32).also { SecureRandom().nextBytes(it) },
        Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    val hashed = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray()).joinToString("") { "%02x".format(it) }
    fun idOption(lastUsedOnly: Boolean) = GetGoogleIdOption.Builder()
        .setServerClientId(GOOGLE_WEB_CLIENT_ID)
        .setFilterByAuthorizedAccounts(lastUsedOnly)
        .setAutoSelectEnabled(false)
        .setNonce(hashed)
        .build()
    val full = GetSignInWithGoogleOption.Builder(GOOGLE_WEB_CLIENT_ID).setNonce(hashed).build()
    val steps: List<CredentialOption> = if (explicit) listOf(full) else listOf(idOption(true), idOption(false))
    val reasons = mutableListOf<String>()
    for (option in steps) {
        when (val attempt = attempt(activity, option, raw)) {
            is Attempt.Done -> return attempt.pick
            is Attempt.NoAccount -> reasons += attempt.why
        }
    }
    lastGoogleIssue = reasons.joinToString(" → ")
    return GooglePick.Unavailable
}

private suspend fun attempt(activity: Context, option: CredentialOption, raw: String): Attempt = try {
    val credential = CredentialManager.create(activity)
        .getCredential(activity, GetCredentialRequest.Builder().addCredentialOption(option).build()).credential
    if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
        lastGoogleIssue = null
        Attempt.Done(GooglePick.Picked(GoogleIdTokenCredential.createFrom(credential.data).idToken, raw))
    } else Attempt.NoAccount("unexpected ${credential.type}")
} catch (e: GetCredentialCancellationException) {
    lastGoogleIssue = "closed"
    Attempt.Done(GooglePick.Cancelled)
} catch (e: NoCredentialException) {
    Log.w("CDGoogle", "No Google account offered: ${e.errorMessage}")
    Attempt.NoAccount("none")
} catch (e: GetCredentialException) {
    Log.w("CDGoogle", "Google picker failed: ${e.type} ${e.errorMessage}")
    Attempt.NoAccount("${e.type.substringAfterLast('.')}: ${e.errorMessage}")
} catch (e: RuntimeException) {
    Log.w("CDGoogle", "Google picker crashed", e)
    Attempt.NoAccount("crash: ${e.javaClass.simpleName}")
}

/** After signing out: stop Google from signing this phone straight back in on the next prompt. */
internal suspend fun forgetGoogleAutoSignIn(context: Context) {
    runCatching { CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest()) }
}
