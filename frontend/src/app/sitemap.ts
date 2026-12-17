import { MetadataRoute } from "next";
import { EXPLAIN_LANGUAGE_LIST } from "@/lib/explain-languages";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_FRONTEND_URL || "https://getanuvaad.vercel.app";
  const now = new Date();

  const languageRoutes: MetadataRoute.Sitemap = EXPLAIN_LANGUAGE_LIST.map((lang) => ({
    url: `${baseUrl}/explain/${lang.slug}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.9,
  }));

  return [
    {
      url: `${baseUrl}/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    ...languageRoutes,
    {
      url: `${baseUrl}/privacy`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.4,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.4,
    },
  ];
}
