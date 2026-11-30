"use client";

import { useState } from "react";
import Link from "next/link";
import { authFetch, useSupabaseAuth } from "@/app/lib/supabase/auth-client";

type State = "idle" | "confirm" | "busy" | "done";

export default function DeleteAccountPanel() {
  const { user, isLoaded, signOut } = useSupabaseAuth();
  const [state, setState] = useState<State>("idle");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");

  const box = "mt-2 rounded-2xl border border-[#332e2e] bg-[#191718] p-5";
  const danger =
    "inline-flex min-h-11 items-center justify-center rounded-xl bg-[#dc2626] px-5 text-sm font-semibold text-white transition hover:bg-[#b91c1c] disabled:opacity-50";
  const quiet =
    "inline-flex min-h-11 items-center justify-center rounded-xl border border-[#433734] px-5 text-sm font-medium text-[#f0ded6] transition hover:bg-white/5";

  if (state === "done") {
    return (
      <div className={box} role="status">
        <p className="font-semibold text-[#fff4ec]">Your account has been deleted.</p>
        <p className="mt-1">Thanks for shopping with Creative Dimensions.</p>
        <Link href="/" className={`${quiet} mt-4`}>Back to the shop</Link>
      </div>
    );
  }

  if (!isLoaded) return <div className={box}><p>Checking your sign-in…</p></div>;

  if (!user) {
    return (
      <div className={box}>
        <p>You&apos;re not signed in.</p>
        <Link href="/sign-in" className={`${quiet} mt-4`}>Sign in to delete your account</Link>
      </div>
    );
  }

  async function remove() {
    setState("busy");
    setError("");
    try {
      const res = await authFetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof body.error === "string" ? body.error : "Something went wrong. Please try again.");
      await signOut().catch(() => {});
      setState("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      setState("confirm");
    }
  }

  return (
    <div className={box}>
      <p>Signed in as <strong className="font-semibold text-[#fff4ec] break-all">{user.email}</strong></p>
      {state === "idle" ? (
        <button type="button" className={`${danger} mt-4`} onClick={() => setState("confirm")}>Delete my account</button>
      ) : (
        <div className="mt-4">
          <label htmlFor="confirm-delete" className="block text-sm">Type <strong className="text-[#fff4ec]">DELETE</strong> to confirm</label>
          <input
            id="confirm-delete"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            className="mt-2 w-full max-w-xs rounded-xl border border-[#433734] bg-[#100f10] px-3 py-2.5 text-[#fcf4ef] outline-none focus:border-[#ff8b64]"
          />
          {error && <p role="alert" className="mt-3 text-sm text-[#fca5a5]">{error}</p>}
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className={danger} disabled={typed.trim() !== "DELETE" || state === "busy"} onClick={() => void remove()}>
              {state === "busy" ? "Deleting…" : "Permanently delete"}
            </button>
            <button type="button" className={quiet} disabled={state === "busy"} onClick={() => { setState("idle"); setTyped(""); setError(""); }}>
              Keep my account
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
