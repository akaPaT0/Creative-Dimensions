"use client";

import { createClient } from "@supabase/supabase-js";
import { syncTokenCookie } from "./auth-client";
import { supabase } from "./clients";
import { GOOGLE_CALLBACK_PATH, googleReturnPath } from "./google-navigation";

const storageKey = "cd-google-oauth";
const returnKey = `${storageKey}-return`;

// The verifier belongs to the tab that opened Google. The regular shop client
// continues to own the persistent customer session.
let googleAuth: ReturnType<typeof createGoogleAuth>;

function createGoogleAuth() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        flowType: "pkce",
        // Use the same temporary storage for the verifier on both pages.
        storage: window.sessionStorage,
        storageKey,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }
  ).auth;
}

export async function startGoogleSignIn() {
  // Web Crypto is needed for the SHA-256 PKCE challenge.
  if (!window.crypto?.subtle) throw new Error("Google sign-in needs a secure connection.");

  const { origin, pathname, search } = window.location;
  sessionStorage.setItem(returnKey, googleReturnPath(pathname + search));

  try {
    googleAuth ??= createGoogleAuth();
    const { data, error } = await googleAuth.signInWithOAuth({
      provider: "custom:creative-dimensions-google",
      options: {
        redirectTo: new URL(GOOGLE_CALLBACK_PATH, origin).href,
        queryParams: { prompt: "select_account" },
        skipBrowserRedirect: true,
      },
    });
    if (error || !data.url) throw new Error("Could not open Google sign-in.");
    window.location.assign(data.url);
  } catch (error) {
    sessionStorage.removeItem(returnKey);
    throw error;
  }
}

export async function finishGoogleSignIn() {
  const url = new URL(window.location.href);
  const code = url.searchParams.get("code");
  const providerError = url.searchParams.has("error") || url.hash.length > 0;
  // Clear the single-use code and provider error details before any network calls.
  window.history.replaceState(window.history.state, "", GOOGLE_CALLBACK_PATH);

  let returnPath = "/";
  try {
    const pendingReturn = sessionStorage.getItem(returnKey);
    returnPath = googleReturnPath(pendingReturn);
    sessionStorage.removeItem(returnKey);
    if (!pendingReturn || !code || providerError) return { ok: false, returnPath };

    googleAuth ??= createGoogleAuth();
    const exchange = await googleAuth.exchangeCodeForSession(code);
    if (exchange.error || !exchange.data.session) return { ok: false, returnPath };

    const { access_token, refresh_token } = exchange.data.session;
    const { data, error } = await supabase.auth.setSession({ access_token, refresh_token });
    if (error || !data.session) return { ok: false, returnPath };
    syncTokenCookie(data.session);
    return { ok: true, returnPath };
  } catch {
    return { ok: false, returnPath };
  } finally {
    try {
      sessionStorage.removeItem(storageKey);
      sessionStorage.removeItem(`${storageKey}-code-verifier`);
    } catch {
      // Storage can be unavailable in restrictive browser modes.
    }
  }
}
