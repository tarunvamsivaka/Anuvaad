"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Code2, Sparkles } from "lucide-react";
import { Navbar } from "@/components/Navbar";

export interface SharedBlock {
  id?: string;
  code_snippet?: string;
  english_translation?: string;
}

export interface SharedItem {
  id: string;
  mode?: string;
  source_language?: string;
  target_language?: string;
  input_preview?: string;
  result_blocks?: SharedBlock[] | unknown;
  blocks?: SharedBlock[] | unknown;
  model_used?: string;
  created_at?: string;
}

function normalizeSharedBlocks(item: SharedItem): SharedBlock[] {
  if (Array.isArray(item.result_blocks)) return item.result_blocks as SharedBlock[];
  if (Array.isArray(item.blocks)) return item.blocks as SharedBlock[];
  return [];
}

export default function SharedTranslationClient({
  id,
  initialItem = null,
}: {
  id: string;
  initialItem?: SharedItem | null;
}) {
  const [item, setItem] = useState<SharedItem | null>(initialItem);
  const [loading, setLoading] = useState(!initialItem);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialItem || !id) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    async function fetchShared() {
      try {
        const res = await fetch(`/api/v1/share/${encodeURIComponent(id)}`);
        if (!res.ok) throw new Error("Item not found or is not public");
        const data = (await res.json()) as SharedItem;
        if (!cancelled) setItem(data);
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load shared item");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchShared();
    return () => {
      cancelled = true;
    };
  }, [id, initialItem]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#C25934]" />
        </div>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <div className="flex flex-1 items-center justify-center px-4 text-center">
          <div>
            <h1 className="font-serif text-3xl text-[#18181B]">Explanation not found</h1>
            <p className="mt-2 text-sm text-[#4B5563]">
              {error || "This shared explanation may have been removed or made private."}
            </p>
            <Link
              href="/dashboard/translate"
              className="mt-5 inline-block rounded-full bg-[#B44B27] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#9A3D1E]"
            >
              Open Studio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const normalizedBlocks = normalizeSharedBlocks(item);
  const codeText =
    normalizedBlocks.map((b) => b?.code_snippet || "").filter(Boolean).join("\n") ||
    item.input_preview ||
    "";
  const englishText =
    normalizedBlocks.map((b) => b?.english_translation || "").filter(Boolean).join("\n\n") || "";

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="rounded-full border border-[#E6E1D8] bg-white px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[#C25934]">
              {item.source_language || "code"}
            </span>
            <h1 className="mt-2 font-serif text-3xl text-[#18181B]">Shared Explanation</h1>
          </div>
          <Link
            href="/dashboard/translate"
            className="rounded-full bg-[#18181B] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#B44B27]"
          >
            Try in Studio
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 rounded-3xl border border-[#E6E1D8] bg-white p-5 shadow-sm lg:grid-cols-2">
          <div className="rounded-2xl border border-[#E6E1D8] bg-[#FAF8F4] p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#18181B]">
              <Code2 className="h-4 w-4 text-[#C25934]" aria-hidden="true" />
              Code
            </div>
            <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap rounded-xl border border-[#E6E1D8] bg-white p-4 font-mono text-[13px] leading-relaxed text-[#18181B]">
              {codeText}
            </pre>
          </div>

          <div className="rounded-2xl border border-[#E6E1D8] bg-[#FAF8F4] p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#18181B]">
              <Sparkles className="h-4 w-4 text-[#2E6F5E]" aria-hidden="true" />
              Plain English
            </div>
            <div className="max-h-[480px] overflow-auto whitespace-pre-wrap rounded-xl border border-[#E6E1D8] bg-white p-4 text-sm leading-relaxed text-[#18181B]">
              {englishText}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
