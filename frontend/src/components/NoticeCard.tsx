"use client";

import { RotateCcw, X } from "lucide-react";

interface NoticeCardProps {
  message: string;
  onRetry?: () => void;
  onDismiss: () => void;
}

export function NoticeCard({ message, onRetry, onDismiss }: NoticeCardProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col gap-3 rounded-2xl border border-[#E6E1D8] bg-[#F3EFE7] px-4 py-3.5 text-sm text-[#18181B] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <span
          className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#C25934]"
          aria-hidden="true"
        />
        <div>
          <p className="font-medium text-[#18181B]">
            Hold on — something tripped us up
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-[#4B5563]">
            {message}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C25934]/40 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#C25934] transition-colors hover:bg-[#FAF8F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C25934]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#E6E1D8] bg-white text-[#4B5563] transition-colors hover:text-[#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C25934]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
