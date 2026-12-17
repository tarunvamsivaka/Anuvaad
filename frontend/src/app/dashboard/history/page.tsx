"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Search, Share2, Trash2, ArrowUpRight, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { EmptySavedDoodle } from "@/components/EditorialDoodles";
import { NoticeCard } from "@/components/NoticeCard";

interface HistoryBlock {
  id?: string;
  code_snippet?: string;
  english_translation?: string;
}

interface HistoryItem {
  id: string;
  title?: string;
  input_preview?: string;
  source_language?: string;
  created_at?: string;
  blocks?: HistoryBlock[];
}

function formatEnglishFromBlocks(blocks?: HistoryBlock[]): string {
  if (!Array.isArray(blocks) || blocks.length === 0) return "";
  const steps = blocks
    .map((b) => (b?.english_translation || "").trim())
    .filter(Boolean);
  if (steps.length === 0) return "";
  if (steps.length === 1) return steps[0];
  return `What this does:\n${steps[0]}\n\nStep by step:\n${steps
    .map((s, i) => `${i + 1}. ${s}`)
    .join("\n")}`;
}

function formatCodeFromBlocks(blocks?: HistoryBlock[], fallback?: string): string {
  if (!Array.isArray(blocks) || blocks.length === 0) return fallback || "";
  const snippets = blocks.map((b) => b?.code_snippet || "").filter(Boolean);
  return snippets.join("\n") || fallback || "";
}

export default function SavedHistoryPage() {
  const router = useRouter();
  const { user, session, loading: authLoading } = useAuth();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [search, setSearch] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !session?.access_token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    async function loadHistory() {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetch("/api/v1/history?limit=50", {
          headers: {
            Authorization: `Bearer ${session!.access_token}`,
          },
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("Failed to load saved explanations");
        const data = await res.json();
        if (!cancelled) {
          setItems(Array.isArray(data?.items) ? data.items : []);
        }
      } catch (err) {
        if (!cancelled) {
          const isTimeout = err instanceof Error && err.name === "AbortError";
          setLoadError(
            isTimeout
              ? "Loading your saved explanations timed out. Please try again."
              : "Could not load your saved explanations right now."
          );
        }
      } finally {
        clearTimeout(timeoutId);
        if (!cancelled) setLoading(false);
      }
    }

    loadHistory();
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [authLoading, user, session, reloadTick]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const title = (item.title || item.input_preview || "").toLowerCase();
      const lang = (item.source_language || "").toLowerCase();
      const preview = formatEnglishFromBlocks(item.blocks).toLowerCase();
      const code = formatCodeFromBlocks(item.blocks).toLowerCase();
      return title.includes(q) || lang.includes(q) || preview.includes(q) || code.includes(q);
    });
  }, [items, search]);

  function handleOpenInStudio(item: HistoryItem) {
    const codeText = formatCodeFromBlocks(item.blocks, item.input_preview);
    const englishText = formatEnglishFromBlocks(item.blocks);
    try {
      sessionStorage.setItem(
        "anuvaad_studio_load",
        JSON.stringify({
          code: codeText,
          english: englishText,
          language: item.source_language || "python",
        })
      );
    } catch {
      // Ignore storage error
    }
    router.push("/dashboard/translate");
  }

  async function handleShare(id: string) {
    if (!session?.access_token) return;
    setSharingId(id);
    try {
      const res = await fetch(`/api/v1/history/${encodeURIComponent(id)}/share`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ is_public: true }),
      });
      if (!res.ok) throw new Error("Share failed");
    } catch {
      setNotice("Could not create a share link right now.");
      setSharingId(null);
      return;
    }

    const shareUrl = `${window.location.origin}/share/${encodeURIComponent(id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Share link copied!");
    } catch {
      toast.success(`Share enabled: ${shareUrl}`);
    } finally {
      setSharingId(null);
    }
  }

  async function handleDelete(id: string) {
    if (!session?.access_token) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/v1/history/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      if (!res.ok) throw new Error("Delete failed");
      setItems((prev) => prev.filter((item) => item.id !== id));
      toast.success("Removed from Saved");
    } catch {
      setNotice("Could not delete this item.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl text-[#18181B]">Saved Explanations</h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Every explanation and code update you run while signed in is saved here.
          </p>
        </div>

        {user && (
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search saved code..."
              aria-label="Search saved code"
              className="w-full rounded-full border border-[#E6E1D8] bg-white py-2 pl-10 pr-4 text-sm text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#C25934] focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Loading */}
      {(authLoading || loading) && (
        <div className="mt-12 flex items-center justify-center gap-2 text-sm text-[#4B5563]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading your saved explanations...
        </div>
      )}

      {/* Signed-out state */}
      {!authLoading && !loading && !user && (
        <div className="mt-10 rounded-3xl border border-[#E6E1D8] bg-white p-10 text-center">
          <div className="flex justify-center">
            <EmptySavedDoodle />
          </div>
          <h2 className="mt-4 font-serif text-2xl text-[#18181B]">
            Sign in to save your explanations
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#4B5563]">
            Your explanations are saved automatically whenever you are signed in, so you can reopen and edit them anytime.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Link
              href="/signin?redirectTo=/dashboard/history"
              className="rounded-full bg-[#B44B27] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3D1E]"
            >
              Sign in
            </Link>
            <Link
              href="/dashboard/translate"
              className="rounded-full border border-[#E6E1D8] bg-[#FAF8F4] px-6 py-2.5 text-sm font-semibold text-[#18181B] transition-colors hover:bg-[#F3EFE7]"
            >
              Open Studio
            </Link>
          </div>
        </div>
      )}

      {/* Inline error notice */}
      {!authLoading && !loading && loadError && (
        <div className="mt-6">
          <NoticeCard
            message={loadError}
            onRetry={() => setReloadTick((t) => t + 1)}
            onDismiss={() => setLoadError(null)}
          />
        </div>
      )}

      {!authLoading && !loading && notice && (
        <div className="mt-6">
          <NoticeCard
            message={notice}
            onDismiss={() => setNotice(null)}
          />
        </div>
      )}

      {/* Empty state */}
      {!authLoading && !loading && !loadError && user && filteredItems.length === 0 && (
        <div className="mt-10 rounded-3xl border border-[#E6E1D8] bg-white p-10 text-center">
          <div className="flex justify-center">
            <EmptySavedDoodle />
          </div>
          <h2 className="mt-4 font-serif text-2xl text-[#18181B]">
            {search ? "No matching explanations" : "Nothing saved yet"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#4B5563]">
            {search
              ? "Try a different keyword or clear your search."
              : "Head over to Studio, paste a piece of code, and click Explain in English. It will appear right here."}
          </p>
          <div className="mt-6">
            <Link
              href="/dashboard/translate"
              className="inline-flex items-center gap-2 rounded-full bg-[#B44B27] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3D1E]"
            >
              Open Studio
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      {/* Vertical List */}
      {!authLoading && !loading && user && filteredItems.length > 0 && (
        <div className="mt-6 space-y-3">
          {filteredItems.map((item) => {
            const firstCodeLine =
              formatCodeFromBlocks(item.blocks, item.input_preview)
                .split("\n")
                .find((line) => line.trim().length > 0) ||
              item.title ||
              "Saved snippet";
            const previewText =
              item.blocks
                ?.map((b) => b.english_translation)
                .filter(Boolean)
                .join(" ") || "Plain-English explanation saved.";
            const formattedDate = item.created_at
              ? new Date(item.created_at).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
              : "";

            return (
              <article
                key={item.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E6E1D8] bg-white p-5 transition-colors hover:border-[#D7D0C3] sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[#E6E1D8] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#C25934]">
                      {item.source_language || "code"}
                    </span>
                    {formattedDate && (
                      <span className="text-xs text-[#4B5563]">{formattedDate}</span>
                    )}
                  </div>
                  <h2 className="mt-2 truncate font-mono text-sm font-medium text-[#18181B]">
                    {firstCodeLine}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-sm text-[#4B5563]">
                    {previewText}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenInStudio(item)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#B44B27]"
                  >
                    Open in Studio
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Share saved explanation"
                    disabled={sharingId === item.id}
                    onClick={() => handleShare(item.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D8] bg-white px-3 py-2 text-xs font-medium text-[#18181B] transition-colors hover:bg-[#F3EFE7] disabled:opacity-50"
                  >
                    {sharingId === item.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Share
                  </button>
                  <button
                    type="button"
                    aria-label="Delete saved explanation"
                    disabled={deletingId === item.id}
                    onClick={() => handleDelete(item.id)}
                    className="inline-flex items-center justify-center rounded-full border border-[#E6E1D8] bg-white p-2 text-[#4B5563] transition-colors hover:border-[#C25934] hover:text-[#C25934] disabled:opacity-50"
                  >
                    {deletingId === item.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
