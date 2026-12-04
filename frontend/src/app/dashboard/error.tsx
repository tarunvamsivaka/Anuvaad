"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw, ArrowLeft } from "lucide-react";
import { useEffect } from "react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard error:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF8F4] px-4 py-12 text-[#18181B]">
      <div className="w-full max-w-md rounded-3xl border border-[#E6E1D8] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#B44B27]/20 bg-[#B44B27]/8 text-[#B44B27]">
          <AlertTriangle className="h-7 w-7" aria-hidden="true" />
        </div>
        <h2 className="mt-5 font-serif text-2xl text-[#18181B]">
          Something went wrong
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
          An unexpected error occurred in the Studio. This has been logged and
          we&apos;re looking into it.
        </p>
        {error.message && (
          <p className="mt-4 rounded-xl border border-[#E6E1D8] bg-[#FAF8F4] px-3.5 py-2.5 font-mono text-xs text-[#52525B] break-all">
            {error.message}
          </p>
        )}
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#B44B27] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3D1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Try Again
          </button>
          <Link
            href="/"
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-[#E6E1D8] bg-[#FAF8F4] px-6 py-2.5 text-sm font-semibold text-[#18181B] transition-colors hover:bg-[#F3EFE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back home
          </Link>
        </div>
      </div>
    </div>
  );
}
