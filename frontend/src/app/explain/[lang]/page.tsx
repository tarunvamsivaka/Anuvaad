import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BookOpen } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import {
  EXPLAIN_LANGUAGE_LIST,
  getExplainLanguage,
} from "@/lib/explain-languages";

interface ExplainPageProps {
  params: Promise<{ lang: string }>;
}

export function generateStaticParams() {
  return EXPLAIN_LANGUAGE_LIST.map((item) => ({ lang: item.slug }));
}

export async function generateMetadata({ params }: ExplainPageProps): Promise<Metadata> {
  const { lang } = await params;
  const config = getExplainLanguage(lang);
  if (!config) {
    return { title: "Language Not Found" };
  }
  return {
    title: config.title,
    description: config.metaDescription,
    alternates: {
      canonical: `/explain/${config.slug}`,
    },
    openGraph: {
      title: `${config.title} | Anuvaad`,
      description: config.metaDescription,
      type: "website",
      url: `/explain/${config.slug}`,
    },
  };
}

export default async function ExplainLanguagePage({ params }: ExplainPageProps) {
  const { lang } = await params;
  const config = getExplainLanguage(lang);
  if (!config) {
    notFound();
  }

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: config.faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };

  const otherLanguages = EXPLAIN_LANGUAGE_LIST.filter((item) => item.slug !== config.slug);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] text-[#18181B]">
      <Navbar />

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />

        {/* Hero */}
        <section className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E6E1D8] bg-white px-3.5 py-1.5 text-xs font-medium text-[#4B5563]">
            <BookOpen className="h-3.5 w-3.5 text-[#C25934]" aria-hidden="true" />
            {config.name} Explainer · Free for students &amp; beginners
          </div>

          <h1 className="mt-4 font-serif text-4xl leading-[1.1] tracking-tight text-[#18181B] sm:text-5xl">
            {config.heroHeadline}
          </h1>

          <p className="mt-4 text-base leading-relaxed text-[#4B5563] sm:text-lg">
            {config.heroSubhead}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href={`/dashboard/translate?lang=${config.slug}`}
              className="inline-flex items-center gap-2 rounded-full bg-[#B44B27] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#9A3D1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27] focus-visible:ring-offset-2"
            >
              Open {config.name} in Studio
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/#playground"
              className="inline-flex items-center gap-2 rounded-full border border-[#E6E1D8] bg-white px-5 py-3 text-sm font-semibold text-[#18181B] transition-colors hover:bg-[#F3EFE7]"
            >
              Try live playground
            </Link>
          </div>
        </section>

        {/* Interactive Example Previews */}
        <section className="mt-12 space-y-6">
          <h2 className="font-serif text-2xl text-[#18181B]">
            {config.name} examples in plain English
          </h2>

          <div className="space-y-5">
            {config.examples.map((example) => (
              <article
                key={example.id}
                className="rounded-3xl border border-[#E6E1D8] bg-white p-5 shadow-2xs sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E1D8] pb-3">
                  <h3 className="font-serif text-xl text-[#18181B]">{example.title}</h3>
                  <Link
                    href={`/dashboard/translate?lang=${config.slug}&preset=${example.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#2E6F5E] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#235749]"
                  >
                    Open in Studio
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-2xl border border-[#E6E1D8] bg-[#FAF8F4] p-4">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4B5563]">
                      {config.name} Code
                    </span>
                    <pre className="mt-2 overflow-x-auto font-mono text-xs leading-relaxed text-[#18181B]">
                      <code>{example.code}</code>
                    </pre>
                  </div>

                  <div className="rounded-2xl border border-[#E6E1D8] bg-[#FAF8F4] p-4">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#2E6F5E]">
                      Plain English
                    </span>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#18181B]">
                      {example.plainEnglish}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* FAQs */}
        <section className="mt-14">
          <h2 className="font-serif text-2xl text-[#18181B]">Frequently asked questions</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {config.faqs.map((faq) => (
              <div
                key={faq.question}
                className="rounded-2xl border border-[#E6E1D8] bg-white p-5"
              >
                <h3 className="text-sm font-semibold text-[#18181B]">{faq.question}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Cross-links */}
        <section className="mt-14 border-t border-[#E6E1D8] pt-8">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
            Explore other languages
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {otherLanguages.map((item) => (
              <Link
                key={item.slug}
                href={`/explain/${item.slug}`}
                className="rounded-full border border-[#E6E1D8] bg-white px-4 py-2 text-xs font-medium text-[#18181B] transition-colors hover:bg-[#F3EFE7]"
              >
                {item.name} to Plain English
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
