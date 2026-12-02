"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { finishGoogleSignIn } from "@/app/lib/supabase/google-sign-in";
import { flush, track } from "@/app/lib/analytics/track";

export default function GoogleSignInCallback() {
  const started = useRef(false);
  const [failedReturnPath, setFailedReturnPath] = useState<string | null>(null);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    void finishGoogleSignIn().then(({ ok, returnPath }) => {
      if (ok) {
        track("sign_in", { method: "google" });
        flush(true);
        window.location.replace(new URL(returnPath, window.location.origin));
      }
      else setFailedReturnPath(returnPath);
    });
  }, []);

  return (
    <main className="grid min-h-dvh place-items-center bg-[#0D0D0D] px-4 text-white">
      <div className="w-full max-w-md rounded-2xl border border-white/10 p-6 text-center">
        <h1 className="text-2xl font-semibold">Google sign-in</h1>
        {failedReturnPath === null ? (
          <p role="status" className="mt-3 text-white/70">Finishing sign-in…</p>
        ) : (
          <>
            <p role="status" className="mt-3 text-white/70">
              Google sign-in ended before you were signed in. Try again or use your email.
            </p>
            <Link href="/sign-in" className="mt-5 inline-flex rounded-xl bg-[#FF8B64] px-5 py-3 font-medium text-black">
              Back to sign in
            </Link>
            <Link
              href={failedReturnPath === "/user" ? "/" : failedReturnPath}
              className="mt-4 block text-sm text-white/70 hover:text-white"
            >
              Continue shopping
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
