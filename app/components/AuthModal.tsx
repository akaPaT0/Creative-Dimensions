"use client";

import { FormEvent, useCallback, useState } from "react";
import Image from "next/image";
import { X } from "lucide-react";
import Turnstile from "@/app/components/Turnstile";
import { useSupabaseAuth } from "@/app/lib/supabase/auth-client";
import { startGoogleSignIn } from "@/app/lib/supabase/google-sign-in";
import { track } from "@/app/lib/analytics/track";

type Props = {
  open: boolean;
  mode?: "sign-in" | "sign-up";
  onClose: () => void;
};

// The shop's password policy (Supabase), shown while creating an account.
const PASSWORD_RULES: Array<[string, (password: string) => boolean]> = [
  ["At least 8 characters", (p) => p.length >= 8],
  ["A lowercase letter", (p) => /[a-z]/.test(p)],
  ["A capital letter", (p) => /[A-Z]/.test(p)],
  ["A number", (p) => /[0-9]/.test(p)],
];

function friendlyAuthError(raw: string, signingUp: boolean) {
  const text = raw.toLowerCase();
  if (raw === "user_already_exists" || text.includes("already registered"))
    return "You already have an account with this email. Sign in instead.";
  if (text.includes("invalid login credentials"))
    return "Wrong email or password. New here? Create an account. If you joined with Google, use Sign in with Google.";
  if (text.includes("email not confirmed")) return "Confirm your email first: open the link we sent you.";
  if (text.includes("password should") || text.includes("weak"))
    return "Use at least 8 characters with a capital letter, a lowercase letter and a number.";
  if (text.includes("rate limit") || text.includes("too many")) return "Too many attempts. Wait a few minutes and try again.";
  return signingUp ? "Couldn\u2019t create the account. Please try again." : "Couldn\u2019t sign in. Please try again.";
}

export default function AuthModal({ open, mode = "sign-in", onClose }: Props) {
  const { signIn, signUp } = useSupabaseAuth();
  const [authMode, setAuthMode] = useState<NonNullable<Props["mode"]> | "forgot-password">(mode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [message, setMessage] = useState("");

  const [turnstileToken, setTurnstileToken] = useState("");
  const [challengeAttempt, setChallengeAttempt] = useState(0);
  const clearTurnstileToken = useCallback(() => setTurnstileToken(""), []);
  const needsBotCheck = process.env.NODE_ENV === "production" || Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

  if (!open) return null;

  async function signInWithGoogle() {
    setMessage("");
    setGoogleLoading(true);
    try {
      await startGoogleSignIn();
    } catch {
      setMessage("Could not open Google sign-in. Please try again.");
    } finally {
      setGoogleLoading(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (loading || googleLoading) return;
    setLoading(true);
    setMessage("");

    if (authMode === "forgot-password") {
      try {
        const response = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), turnstileToken }),
        });
        const body = await response.json();
        setMessage(response.ok ? body.message : body.error);
      } catch {
        setMessage("Could not request a password reset. Please try again.");
      } finally {
        setLoading(false);
        clearTurnstileToken();
        setChallengeAttempt((attempt) => attempt + 1);
      }
      return;
    }

    if (authMode === "sign-up" && !PASSWORD_RULES.every(([, ok]) => ok(password))) {
      setLoading(false);
      setMessage("Your password needs everything in the list below it.");
      return;
    }

    const result =
      authMode === "sign-up"
        ? await signUp(email.trim(), password)
        : await signIn(email.trim(), password);

    setLoading(false);
    if (result.error) {
      setMessage(friendlyAuthError(result.error, authMode === "sign-up"));
      return;
    }

    if (authMode === "sign-up") {
      track("sign_up", { method: "email" }, { now: true });
      setMessage("Check your email for a confirmation link. It can take a minute and may land in Spam.");
      return;
    }

    track("sign_in", { method: "email" }, { now: true });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center px-4">
      <button
        type="button"
        aria-label="Close sign in"
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      />

      <form
        onSubmit={submit}
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#0D0D0D]/95 p-5 text-white shadow-[0_24px_80px_rgba(0,0,0,0.55)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold">
              {authMode === "forgot-password" ? "Reset password" : authMode === "sign-up" ? "Create account" : "Sign in"}
            </h2>
            <p className="mt-1 text-sm text-white/60">
              {authMode === "forgot-password" ? "Enter your email to get a reset link." : "Use your Creative Dimensions account."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/80 hover:bg-white/10"
          >
            <X size={16} />
          </button>
        </div>

        {authMode !== "forgot-password" && (
          <>
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                disabled={loading || googleLoading}
                aria-busy={googleLoading}
                onClick={signInWithGoogle}
                className="rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF8B64] enabled:hover:brightness-90 disabled:opacity-60"
              >
                <Image
                  src="/sign-in-with-google.png"
                  alt="Sign in with Google"
                  width={180}
                  height={40}
                  unoptimized
                />
              </button>
            </div>
            <div className="mt-4 flex items-center gap-3 text-sm text-white/60">
              <span className="h-px flex-1 bg-white/15" />
              <span>or use email</span>
              <span className="h-px flex-1 bg-white/15" />
            </div>
          </>
        )}

        <div className="mt-5 grid gap-3">
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Email"
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-white outline-none placeholder:text-white/35"
          />
          {authMode !== "forgot-password" && <input
            type="password"
            required
            minLength={authMode === "sign-up" ? 8 : 1}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={authMode === "sign-up" ? "Create a password" : "Password"}
            autoComplete={authMode === "sign-up" ? "new-password" : "current-password"}
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-white outline-none placeholder:text-white/35"
          />}
          {authMode === "sign-up" && (
            <ul className="grid gap-1.5 text-sm" aria-label="Password requirements">
              {PASSWORD_RULES.map(([label, ok]) => {
                const met = ok(password);
                return (
                  <li key={label} className={`flex items-center gap-2 ${met ? "text-white/85" : "text-white/50"}`}>
                    <span aria-hidden="true" className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                      met ? "bg-emerald-500 text-white" : "bg-white/10"}`}>{met ? "\u2713" : ""}</span>
                    {label}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {authMode === "sign-in" && (
          <button type="button" className="mt-3 text-sm text-[#FF8B64] hover:underline" onClick={() => {
            setMessage("");
            clearTurnstileToken();
            setAuthMode("forgot-password");
          }}>
            Forgot password?
          </button>
        )}

        {authMode === "forgot-password" && needsBotCheck && (
          <Turnstile key={challengeAttempt} onVerify={setTurnstileToken} onExpire={clearTurnstileToken} />
        )}

        {message && <p role="status" className="mt-3 text-sm text-white/70">{message}</p>}

        <button
          type="submit"
          disabled={loading || googleLoading || (authMode === "forgot-password" && needsBotCheck && !turnstileToken)}
          className="mt-5 w-full rounded-xl bg-[#FF8B64] px-4 py-3 font-medium text-black transition hover:opacity-90 disabled:opacity-60"
        >
          {loading ? "Working..." : authMode === "forgot-password" ? "Send reset link" : authMode === "sign-up" ? "Create account" : "Sign in"}
        </button>

        <button
          type="button"
          onClick={() => {
            setMessage("");
            clearTurnstileToken();
            setAuthMode(authMode === "sign-in" ? "sign-up" : "sign-in");
          }}
          className="mt-3 w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-white/80 transition hover:bg-white/10"
        >
          {authMode === "forgot-password" ? "Back to sign in" : authMode === "sign-up"
            ? "Already have an account? Sign in"
            : "Need an account? Create one"}
        </button>
      </form>
    </div>
  );
}
