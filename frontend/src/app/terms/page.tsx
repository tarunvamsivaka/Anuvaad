import Link from "next/link";
import type { Metadata } from "next";
import { BrandMark } from "@/components/BrandMark";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Terms of Service — Anuvaad",
  description: "Usage rules and policies for using Anuvaad.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#18181B]">
      <header className="border-b border-[#E6E1D8] bg-[#FAF8F4]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <BrandMark size={30} />
            <span className="font-serif text-[20px] font-normal tracking-tight text-[#18181B]">
              Anuvaad
            </span>
          </Link>
          <Link
            href="/dashboard/translate"
            className="text-sm font-medium text-[#4B5563] hover:text-[#18181B] transition-colors"
          >
            Open Studio
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="font-serif text-4xl font-normal tracking-tight text-[#18181B]">
          Terms of Service
        </h1>
        <p className="mt-2 text-sm text-[#4B5563]">Last updated: December 2026</p>

        <div className="mt-12 space-y-10 text-sm leading-relaxed text-[#4B5563]">
          <section>
            <h2 className="mb-3 font-serif text-xl font-normal text-[#18181B]">
              1. Service Description
            </h2>
            <p>
              Anuvaad is a free, bidirectional learning studio for understanding
              and editing code. We provide two core modes:{" "}
              <strong className="text-[#18181B]">Code → Plain English</strong>{" "}
              and{" "}
              <strong className="text-[#18181B]">Plain English → Code</strong>,
              powered by cloud AI providers (Groq, Google Gemini, NVIDIA NIM,
              and OpenRouter).
            </p>
          </section>

          <section>
            <h2 className="mb-3 font-serif text-xl font-normal text-[#18181B]">
              2. Free Access & Fair Use
            </h2>
            <div className="rounded-xl border border-[#E6E1D8] bg-[#F3EFE7] p-4 text-sm text-[#18181B]">
              Anuvaad is free for students, kids, and learners. No subscriptions,
              credit cards, or paid plans are required. Light anti-abuse rate
              limits apply to keep the service fast and reliable for everyone.
            </div>
          </section>

          <section>
            <h2 className="mb-3 font-serif text-xl font-normal text-[#18181B]">
              3. Acceptable Use
            </h2>
            <p>You agree not to:</p>
            <ul className="mt-2 list-disc space-y-2 pl-5">
              <li>
                Use the service to process malicious code or generate harmful
                content.
              </li>
              <li>Circumvent fair-use rate limits or abuse the API.</li>
              <li>
                Attempt to disrupt or reverse engineer the backend
                infrastructure.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="mb-3 font-serif text-xl font-normal text-[#18181B]">
              4. Intellectual Property
            </h2>
            <p>
              <strong className="text-[#18181B]">Your code remains yours.</strong>{" "}
              We claim no ownership over input or output. Explanations and
              generated code are provided as-is. Anuvaad is open source under
              the MIT License.
            </p>
          </section>

          <section>
            <h2 className="mb-3 font-serif text-xl font-normal text-[#18181B]">
              5. Limitation of Liability
            </h2>
            <p>
              Anuvaad is provided &quot;as is&quot; without warranties. We are
              not responsible for inaccurate explanations, data loss, or service
              interruptions. AI-generated code should always be reviewed before
              use in production.
            </p>
          </section>

          <section>
            <h2 className="mb-3 font-serif text-xl font-normal text-[#18181B]">
              6. Changes & Contact
            </h2>
            <p>
              We may update these terms as Anuvaad evolves. Continued use after
              changes constitutes acceptance. Questions can be raised on{" "}
              <a
                href="https://github.com/tarunvamsivaka/Anuvaad"
                className="font-medium text-[#C25934] hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub
              </a>
              .
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
