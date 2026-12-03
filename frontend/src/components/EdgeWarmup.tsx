"use client";

import { useEffect } from "react";

const WARMUP_STALE_MS = 4 * 60 * 1000;
let lastWarmupAt = 0;

/**
 * Triggers a lightweight HEAD /api/v1/health ping if the last warmup was more than 4 minutes ago.
 * Safe to call on textarea focus so Render wakes up before the user clicks Explain.
 */
export function triggerWarmupIfStale(): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  if (now - lastWarmupAt < WARMUP_STALE_MS) return;
  lastWarmupAt = now;

  try {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "";
    fetch(`${apiBase}/api/v1/health`, {
      method: "HEAD",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
    }).catch(() => {
      // Silent swallow — non-critical edge pre-warm
    });
  } catch {
    // Safe fallback
  }
}

/**
 * EdgeWarmup
 *
 * Pre-warms the backend API edge instance upon initial client mount using
 * a zero-overhead HTTP HEAD request to /api/v1/health.
 */
export function EdgeWarmup() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const schedule =
      window.requestIdleCallback ||
      ((cb: () => void) => setTimeout(cb, 300));

    schedule(() => {
      triggerWarmupIfStale();
    });
  }, []);

  return null;
}
