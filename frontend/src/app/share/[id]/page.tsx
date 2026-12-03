/**
 * frontend/src/app/share/[id]/page.tsx
 *
 * Server-rendered Open Graph + initial data loader for shared explanations.
 */
import type { Metadata } from "next";
import SharedTranslationClient, { type SharedItem } from "./ShareClient";

// INTENTIONAL EXCEPTION: Next.js proxy rewrites do not apply to server-side fetch().
const API_URL = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function fetchSharedItem(id: string): Promise<SharedItem | null> {
  try {
    const res = await fetch(`${API_URL}/api/v1/share/${encodeURIComponent(id)}`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    return (await res.json()) as SharedItem;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const item = await fetchSharedItem(id);

  if (!item) {
    return {
      title: "Shared Translation",
      description: "View a code translation shared with Anuvaad AI.",
    };
  }

  const src = item.source_language ?? "Code";
  const tgt = item.target_language ?? "English";
  return {
    title: `${src} → ${tgt}`,
    description: `A ${src} to ${tgt} code translation shared with Anuvaad AI.`,
    openGraph: {
      title: `Code Translation: ${src} → ${tgt}`,
      description: `A ${src} to ${tgt} code translation shared with Anuvaad AI.`,
      url: `${process.env.NEXT_PUBLIC_FRONTEND_URL ?? "https://getanuvaad.vercel.app"}/share/${encodeURIComponent(id)}`,
      siteName: "Anuvaad",
      type: "article",
    },
    twitter: {
      card: "summary",
      title: `Code Translation: ${src} → ${tgt}`,
      description: `A ${src} to ${tgt} code translation shared with Anuvaad AI.`,
    },
  };
}

export default async function SharedTranslationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const initialItem = await fetchSharedItem(id);
  return <SharedTranslationClient id={id} initialItem={initialItem} />;
}
