package com.creativedimensionslb.shop

import android.content.Context
import android.util.Base64
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import java.security.MessageDigest
import java.security.SecureRandom

/** The shop's Google OAuth (web) client, the same one the website and Supabase use. */
private const val GOOGLE_WEB_CLIENT_ID = "55559163941-8p14g74frm4fuccc0vfjens4illpu6ig.apps.googleusercontent.com"

internal sealed interface GooglePick {
    data class Picked(val idToken: String, val rawNonce: String) : GooglePick
    /** The customer closed the sheet. */
    data object Cancelled : GooglePick
    /** No Google account on the phone, or the picker isn't available: use the browser flow instead. */
    data object Unavailable : GooglePick
}

/** Shows the phone's Google accounts in Android's own sign-in sheet. Needs an activity context. */
internal suspend fun pickGoogleAccount(activity: Context): GooglePick {
    val raw = Base64.encodeToString(ByteArray(32).also { SecureRandom().nextBytes(it) },
        Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    val hashed = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray()).joinToString("") { "%02x".format(it) }
    val option = GetGoogleIdOption.Builder()
        .setServerClientId(GOOGLE_WEB_CLIENT_ID)
        .setFilterByAuthorizedAccounts(false)
        .setAutoSelectEnabled(false)
        .setNonce(hashed)
        .build()
    return try {
        val result = CredentialManager.create(activity).getCredential(activity, GetCredentialRequest.Builder().addCredentialOption(option).build())
        val credential = result.credential
        if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            GooglePick.Picked(GoogleIdTokenCredential.createFrom(credential.data).idToken, raw)
        } else GooglePick.Unavailable
    } catch (e: GetCredentialCancellationException) {
        GooglePick.Cancelled
    } catch (e: NoCredentialException) {
        GooglePick.Unavailable
    } catch (e: GetCredentialException) {
        GooglePick.Unavailable
    } catch (e: RuntimeException) {
        GooglePick.Unavailable
    }
}
