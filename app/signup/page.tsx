"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import BrandMark from "@/components/BrandMark";
import SocialAuth from "@/components/SocialAuth";
import { createClient } from "@/lib/supabase/client";
import { sanitizeNext, postAuthDestination } from "@/lib/next-param";
import { queueRegistrationConversion } from "@/lib/ad-conversions";

// Cookie name for persisting referral code across email-confirmation flow.
// Read on the server in /api/auth/sync-user as a fallback when the body
// doesn't contain a referralCode (e.g. user is logging in after confirming email).
const REFERRAL_COOKIE = "ref_code";

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  );
}

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const referralCode = searchParams.get("ref")?.trim() || null;
  const next = sanitizeNext(searchParams.get("next"));

  // Persist the referral code in a cookie so it survives the email-confirmation
  // flow (signup → email link → login). The cookie is read by /api/auth/sync-user
  // on subsequent calls and cleared once the user is attributed.
  useEffect(() => {
    if (referralCode) {
      // 30 days, lax (works on third-party redirect from email link)
      document.cookie = `${REFERRAL_COOKIE}=${encodeURIComponent(referralCode)}; max-age=2592000; path=/; SameSite=Lax`;
    }
  }, [referralCode]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    // Pre-check the email against our DB so the user gets a clear error if
    // they already have an account. Without this, Supabase (with email
    // confirmation on) silently sends a magic link to the existing address
    // and the form shows "Check your email" — confusing for returning users.
    try {
      const res = await fetch("/api/auth/check-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        const { exists } = (await res.json()) as { exists: boolean };
        if (exists) {
          setError("An account with this email already exists. Try logging in instead.");
          setLoading(false);
          return;
        }
      }
      // On rate-limit or network error, fall through to Supabase signup —
      // it will still enforce uniqueness, the message just won't be as clear.
    } catch {
      // Network failure — proceed to Supabase signup as a fallback.
    }

    const supabase = createClient();
    // When email confirmation is on, the confirmation link must carry `next`
    // so the destination survives the email round-trip (/auth/callback reads
    // it → /auth/finish → postAuthDestination). Without this, the checkout /
    // deep-link intent that sent the user to signup is lost after they confirm.
    const emailRedirectTo = `${window.location.origin}/auth/callback${
      next ? `?next=${encodeURIComponent(next)}` : ""
    }`;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name }, emailRedirectTo },
    });

    if (error) {
      setError(error.message);
      setLoading(false);
    } else if (data.session) {
      // Email confirmation disabled — user is logged in immediately. Fresh
      // signups are new registrations, so route through /welcome onboarding
      // (carrying next as the post-onboarding destination).
      const res = await fetch("/api/auth/sync-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(referralCode ? { referralCode } : {}),
      });
      const { isNewRegistration = true } = await res.json().catch(() => ({}));
      if (isNewRegistration) queueRegistrationConversion();
      router.push(postAuthDestination(isNewRegistration, next));
      router.refresh();
    } else {
      // Email confirmation required
      setSuccess(true);
    }
  }

  if (success) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-brand-50 to-white dark:from-gray-950 dark:to-gray-900 flex flex-col items-center justify-center px-5 sm:px-8 text-center">
        <div className="w-full max-w-sm sm:max-w-md lg:max-w-lg bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800 p-8 lg:p-12">
          <div className="text-5xl lg:text-6xl mb-5">📬</div>
          <h2 className="text-xl lg:text-2xl font-bold text-gray-900 dark:text-gray-100">Check your email</h2>
          <p className="mt-3 text-base text-gray-500 dark:text-gray-400 leading-relaxed">
            We sent a confirmation link to <strong>{email}</strong>. Click it to activate your account.
          </p>
          <Link
            href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}
            className="mt-6 inline-block text-base text-brand-600 dark:text-brand-400 font-medium hover:underline"
          >
            Back to login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-brand-50 to-white dark:from-gray-950 dark:to-gray-900 flex flex-col items-center justify-center px-5 sm:px-8 py-12">
      <Link href="/" className="flex items-center gap-2 font-bold text-xl lg:text-2xl text-brand-700 dark:text-brand-400 mb-10">
        <BrandMark className="h-12 w-auto lg:h-14" />
        ATAR Hero
      </Link>

      <div className="w-full max-w-sm sm:max-w-md lg:max-w-lg bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800 p-8 lg:p-12">
        <h1 className="text-2xl lg:text-3xl font-bold text-gray-900 dark:text-gray-100 mb-1">Create your account</h1>
        <p className="text-base text-gray-500 dark:text-gray-400 mb-8">Free — no credit card needed</p>

        {referralCode && (
          <div className="mb-5 rounded-xl bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-400">
            Referred by <strong>{referralCode}</strong> — you&apos;ll get <strong>50% off your first month</strong> when you subscribe!
          </div>
        )}

        {error && (
          <div className="mb-5 rounded-xl bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 px-4 py-3 text-base text-red-700 dark:text-red-400">
            {error}
          </div>
        )}

        <SocialAuth next={next ?? "/dashboard"} />
        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-gray-200 dark:bg-gray-700" />
          <span className="text-xs text-gray-400 dark:text-gray-500">or sign up with email</span>
          <div className="h-px flex-1 bg-gray-200 dark:bg-gray-700" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Name */}
          <div>
            <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-1.5">Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-4 py-3 lg:py-3.5 text-base text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition"
              placeholder="Your name"
            />
          </div>

          {/* Email */}
          <div>
            <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-1.5">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-4 py-3 lg:py-3.5 text-base text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition"
              placeholder="you@example.com"
            />
          </div>

          {/* Password */}
          <div>
            <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-1.5">Password</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-gray-200 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 px-4 py-3 lg:py-3.5 pr-12 text-base focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition"
                placeholder="At least 8 characters"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition"
              >
                {showPassword
                  ? <EyeOff className="h-5 w-5" />
                  : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div>
            <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-1.5">Confirm password</label>
            <div className="relative">
              <input
                type={showConfirm ? "text" : "password"}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={`w-full rounded-xl border px-4 py-3 lg:py-3.5 pr-12 text-base focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition ${
                  confirmPassword && confirmPassword !== password
                    ? "border-red-300 bg-red-50 dark:border-red-700 dark:bg-red-950"
                    : "border-gray-200 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
                }`}
                placeholder="Re-enter your password"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition"
              >
                {showConfirm
                  ? <EyeOff className="h-5 w-5" />
                  : <Eye className="h-5 w-5" />}
              </button>
            </div>
            {confirmPassword && confirmPassword !== password && (
              <p className="mt-1.5 text-xs lg:text-sm text-red-600 dark:text-red-400">Passwords do not match</p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-brand-600 py-3 lg:py-3.5 text-base font-semibold text-white hover:bg-brand-700 transition-colors disabled:opacity-60 mt-2"
          >
            {loading ? "Creating account…" : "Create account"}
          </button>
        </form>

        {/* /terms says creating an account means agreeing to it — say so here. */}
        <p className="mt-4 text-center text-sm text-gray-500 dark:text-gray-400">
          By creating an account you agree to our{" "}
          <Link href="/terms" className="underline hover:text-brand-600 dark:hover:text-brand-400">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline hover:text-brand-600 dark:hover:text-brand-400">
            Privacy Policy
          </Link>
          .
        </p>

        <p className="mt-6 text-center text-base text-gray-500 dark:text-gray-400">
          Already have an account?{" "}
          <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="text-brand-600 dark:text-brand-400 font-medium hover:underline">
            Log in
          </Link>
        </p>
        <p className="mt-2 text-center text-sm text-gray-400 dark:text-gray-500">
          Teaching or tutoring VCE maths?{" "}
          <Link href="/teachers" className="text-brand-600 dark:text-brand-400 hover:underline">
            Get a free teacher account
          </Link>
        </p>
      </div>
    </div>
  );
}
