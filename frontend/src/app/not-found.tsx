import Link from "next/link";
import { Metadata } from "next";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

export const metadata: Metadata = {
  title: "404 — Page Not Found | Anuvaad",
  description: "This page got lost in translation.",
};

const CODE_SNIPPETS = [
  {
    lang: "TypeScript",
    badge: "text-[#B44B27] bg-[#B44B27]/8 border-[#B44B27]/20",
    code: `function findPage(path: string): Page {\n  throw new NotFoundError(\`'\${path}' doesn't exist\`);\n}`,
  },
  {
    lang: "Python",
    badge: "text-[#2E6F5E] bg-[#2E6F5E]/8 border-[#2E6F5E]/20",
    code: `def find_page(path: str) -> Page:\n    raise PageNotFoundError(f"'{path}' vanished")  # 404`,
  },
  {
    lang: "Go",
    badge: "text-[#18181B] bg-[#F3EFE7] border-[#E6E1D8]",
    code: `func FindPage(path string) (*Page, error) {\n    return nil, fmt.Errorf("%q: not found", path)\n}`,
  },
];

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#18181B] flex flex-col items-center justify-center px-4 py-16">
      <div className="w-full max-w-2xl">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 mb-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27] rounded-lg"
        >
          <BrandMark className="h-7 w-7" />
          <span className="font-serif text-xl font-medium tracking-tight text-[#18181B]">
            Anuvaad
          </span>
        </Link>

        <div className="rounded-3xl border border-[#E6E1D8] bg-white p-7 shadow-sm sm:p-10">
          <div className="font-mono text-xs uppercase tracking-widest text-[#52525B]">
            404 · Page not found
          </div>

          <h1 className="mt-3 font-serif text-3xl sm:text-4xl tracking-tight text-[#18181B]">
            This page got lost{" "}
            <span className="italic text-[#B44B27]">in translation.</span>
          </h1>

          <p className="mt-3 text-sm sm:text-base text-[#52525B] leading-relaxed">
            The route you requested doesn&apos;t exist, or it moved when we
            streamlined the Anuvaad Studio. Your code translations are ready
            one click away.
          </p>

          <div className="mt-7 space-y-3">
            {CODE_SNIPPETS.map((s) => (
              <div
                key={s.lang}
                className="rounded-2xl border border-[#E6E1D8] bg-[#FAF8F4] p-4"
              >
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider ${s.badge}`}
                >
                  {s.lang}
                </span>
                <pre className="mt-2.5 font-mono text-xs leading-relaxed text-[#18181B] whitespace-pre overflow-x-auto">
                  {s.code}
                </pre>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link
              href="/dashboard/translate"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B44B27] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#9A3D1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27] focus-visible:ring-offset-2"
            >
              Open Studio
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-[#E6E1D8] bg-[#FAF8F4] px-6 py-3 text-sm font-semibold text-[#18181B] transition-colors hover:bg-[#F3EFE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27] focus-visible:ring-offset-2"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
