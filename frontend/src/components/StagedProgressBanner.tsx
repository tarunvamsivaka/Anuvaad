"use client";

import { useEffect, useState } from "react";

export const EXPLAIN_STAGES = [
  "Reading your code...",
  "Breaking it into simple steps...",
  "Polishing the plain English...",
] as const;

export const SYNC_STAGES = [
  "Reading your English edits...",
  "Rewriting the code carefully...",
  "Double-checking the syntax...",
] as const;

interface StagedProgressBannerProps {
  mode: "explain" | "sync";
  active: boolean;
}

export function StagedProgressBanner({ mode, active }: StagedProgressBannerProps) {
  const stages = mode === "explain" ? EXPLAIN_STAGES : SYNC_STAGES;
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!active) {
      setIndex(0);
      return;
    }
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % stages.length);
    }, 2500);
    return () => clearInterval(timer);
  }, [active, stages.length]);

  if (!active) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-3 flex items-center gap-2.5 rounded-xl border border-[#E6E1D8] bg-[#FAF8F4] px-3.5 py-2 text-xs font-medium text-[#4B5563]"
    >
      <span
        className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#2D4BFF]"
        aria-hidden="true"
      />
      <span>{stages[index]}</span>
    </div>
  );
}
