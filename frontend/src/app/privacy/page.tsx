import Link from "next/link";
import type { Metadata } from "next";
import { BrandMark } from "@/components/BrandMark";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Anuvaad handles your data, what we collect, and your rights.",
};

export default function PrivacyPage() {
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
          Privacy Policy
        </h1>
        <p className="mt-2 text-sm text-[#4B5563]">Last updated: December 2026</p>

        <div className="mt-12 space-y-10 text-sm leading-relaxed text-[#4B5563]">
          <section>
            <h2 className="mb-3 font-serif text-xl font-normal text-[#18181B]">
              1. What We Collect
            </h2>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong className="text-[#18181B]">Account information:</strong>{" "}
                Email address and authentication provider (Google, GitHub, or
                email/password) when you choose to sign in.
              </li>
              <li>
                <strong className="text-[#18181B]">Usage data:</strong> Request
                counts and timestamps used only for fair-use rate limiting.
              </li>
              <li>
                <strong className="text-[#18181B]">Payment data:</strong>{" "}
                Anuvaad is completely free to use. We do not collect any
                billing, credit card, or payment information.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="mb-3 font-serif text-xl font-normal text-[#18181B]">
              2. Code Processing &amp; Third-Party AI Terms
            </h2>
            <p>
              Explanation requests send the code or plain-English prompt you
              submit to Anuvaad&apos;s API and to the third-party AI provider
              selected for that request. Anuvaad itself never trains on your
              code, and our primary provider (Groq) defaults to no routine prompt
              retention. However, free-tier fallback providers (including Google
              Gemini free tier, NVIDIA NIM, and OpenRouter free routes) are
              governed by each provider&apos;s own terms and may log or use
              inputs to improve their services.
            </p>
            <p className="mt-3 font-medium text-[#18181B]">
              Do not submit passwords, API keys, proprietary source code, or
              personal secrets.
            </p>
            <p className="mt-3">
              When you are signed out, Anuvaad does not store your runs in an
              account. When you are signed in, your explanations are encrypted
              and saved to your personal History so you can revisit them later,
              and you can delete individual items or clear your saved history
              anytime. A translation is visible to others only if you explicitly
              create a share link.
            </p>
          </section>

          <section>
            <h2 className="mb-3 font-serif text-xl font-normal text-[#18181B]">
              3. Third-Party Services
            </h2>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong className="text-[#18181B]">Supabase:</strong>{" "}
                Authentication and saved history database hosting.
              </li>
              <li>
                <strong className="text-[#18181B]">AI providers:</strong> Cloud
                AI providers (Groq, Google Gemini, NVIDIA NIM, and OpenRouter)
                process code or prompts to generate explanations.
              </li>
              <li>
                <strong className="text-[#18181B]">Hosting:</strong> Frontend
                delivery on Vercel and API hosting on Render.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="mb-3 font-serif text-xl font-normal text-[#18181B]">
              4. Cookies and Local Storage
            </h2>
            <p>
              We use browser storage strictly for authentication sessions and
              your Studio preferences. We do not run invasive ad trackers or
              third-party behavioral analytics.
            </p>
          </section>

          <section>
            <h2 className="mb-3 font-serif text-xl font-normal text-[#18181B]">
              5. Your Rights
            </h2>
            <p>
              You can delete saved explanations from the{" "}
              <Link
                href="/dashboard/history"
                className="font-medium text-[#C25934] hover:underline"
              >
                Saved
              </Link>{" "}
              page at any time. For data access, export, or account deletion
              requests, contact us through the project&apos;s GitHub repository.
            </p>
          </section>

          <section>
            <h2 className="mb-3 font-serif text-xl font-normal text-[#18181B]">
              6. Contact
            </h2>
            <p>
              For privacy questions, open an issue on{" "}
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
