"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2, ArrowRight, CheckCircle2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { useAuth } from "@/lib/auth-context";

function getSafeRedirectUrl(target: string | null): string {
  if (!target) return "/dashboard/translate";
  const trimmed = target.trim();
  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/\\") &&
    !trimmed.includes("://") &&
    !/[\r\n\t]/.test(trimmed)
  ) {
    return trimmed;
  }
  return "/dashboard/translate";
}

export default function SignUpPage() {
  const { signUpWithEmail, signInWithGoogle } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [redirectTo, setRedirectTo] = useState("/dashboard/translate");

  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get("redirectTo");
    setRedirectTo(getSafeRedirectUrl(raw));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const { error: err } = await signUpWithEmail(email, password);
    setLoading(false);
    if (err) {
      setError(err);
      return;
    }

    const { supabase } = await import("@/lib/supabase");
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session) {
      window.location.assign(getSafeRedirectUrl(redirectTo));
    } else {
      setSuccess(true);
    }
  }

  async function handleGoogle() {
    setError("");
    const { error: err } = await signInWithGoogle(redirectTo);
    if (err) setError(err);
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        {success ? (
          <div className="w-full max-w-md rounded-3xl border border-[#E6E1D8] bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#2E6F5E]/12 text-[#2E6F5E]">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-serif text-3xl text-[#18181B]">
              Check your inbox
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
              We sent a confirmation link to{" "}
              <span className="font-semibold text-[#18181B]">{email}</span>. Click it to finish setting up your account.
            </p>
            <Link
              href="/signin"
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#B44B27] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3D1E]"
            >
              Back to Sign in
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="w-full max-w-md rounded-3xl border border-[#E6E1D8] bg-white p-7 shadow-sm sm:p-9">
            <div className="text-center">
              <h1 className="font-serif text-3xl text-[#18181B]">
                Create a free account
              </h1>
              <p className="mt-2 text-sm text-[#4B5563]">
                Save your plain-English explanations and reopen them anytime.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-[#C25934]/30 bg-[#C25934]/8 px-4 py-3 text-xs font-medium text-[#C25934]"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogle}
              className="mt-6 flex w-full items-center justify-center gap-3 rounded-full border border-[#E6E1D8] bg-[#FAF8F4] px-5 py-3 text-sm font-semibold text-[#18181B] transition-colors hover:bg-[#F3EFE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C25934]"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Continue with Google
            </button>

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#E6E1D8]" />
              <span className="text-xs font-medium text-[#4B5563]">or with email</span>
              <div className="h-px flex-1 bg-[#E6E1D8]" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="signup-email" className="block text-xs font-semibold text-[#18181B]">
                  Email
                </label>
                <input
                  id="signup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-xl border border-[#E6E1D8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#C25934] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="signup-password" className="block text-xs font-semibold text-[#18181B]">
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="signup-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl border border-[#E6E1D8] bg-[#FAF8F4] px-3.5 py-2.5 pr-10 text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#C25934] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4B5563] hover:text-[#18181B]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#B44B27] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#9A3D1E] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27]"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Creating account...
                  </>
                ) : (
                  <>
                    Create account
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-[#4B5563]">
              Already have an account?{" "}
              <Link href="/signin" className="font-semibold text-[#C25934] hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
