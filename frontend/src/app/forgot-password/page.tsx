"use client";

import Link from "next/link";
import { useState } from "react";
import { Loader2, ArrowLeft, ArrowRight, Mail } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { BrandMark } from "@/components/BrandMark";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/signin`,
      });
      if (error) {
        setError(error.message);
      } else {
        setSent(true);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#18181B] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27] rounded-lg"
          >
            <BrandMark className="h-7 w-7" />
            <span className="font-serif text-xl font-medium tracking-tight text-[#18181B]">
              Anuvaad
            </span>
          </Link>
        </div>

        <div className="rounded-3xl border border-[#E6E1D8] bg-white p-7 shadow-sm sm:p-9">
          {sent ? (
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#2E6F5E]/10 text-[#2E6F5E]">
                <Mail className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-serif text-2xl text-[#18181B]">
                Check your email
              </h1>
              <p className="mt-2 text-sm text-[#52525B] leading-relaxed">
                We sent a password reset link to{" "}
                <strong className="font-semibold text-[#18181B]">{email}</strong>.
                Click the link in the email to reset your password.
              </p>
              <Link
                href="/signin"
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-full border border-[#E6E1D8] bg-[#FAF8F4] px-5 py-3 text-sm font-semibold text-[#18181B] transition-colors hover:bg-[#F3EFE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Sign In
              </Link>
            </div>
          ) : (
            <>
              <div className="text-center">
                <h1 className="font-serif text-3xl text-[#18181B]">
                  Reset your password
                </h1>
                <p className="mt-2 text-sm text-[#52525B]">
                  Enter the email address associated with your account and
                  we&apos;ll send you a reset link.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mt-5 rounded-xl border border-[#B44B27]/30 bg-[#B44B27]/8 px-4 py-3 text-xs font-medium text-[#B44B27]"
                >
                  {error}
                </div>
              )}

              <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
                <div>
                  <label
                    htmlFor="forgot-email"
                    className="block text-xs font-semibold text-[#18181B]"
                  >
                    Email
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#E6E1D8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#B44B27] focus:bg-white focus:outline-none"
                    required
                    autoFocus
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#B44B27] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#9A3D1E] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27]"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Sending link...
                    </>
                  ) : (
                    <>
                      Send Reset Link
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>

              <p className="mt-6 text-center text-xs text-[#52525B]">
                Remember your password?{" "}
                <Link
                  href="/signin"
                  className="font-semibold text-[#B44B27] hover:underline"
                >
                  Sign In
                </Link>
              </p>
            </>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-[#52525B]">
          By continuing, you agree to our{" "}
          <Link href="/terms" className="underline hover:text-[#18181B]">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline hover:text-[#18181B]">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
