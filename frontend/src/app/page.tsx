"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Copy, Check, ArrowRight, ArrowLeft, Sparkles, Loader2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { NoticeCard } from "@/components/NoticeCard";
import { LanguageSelectPill } from "@/components/LanguageSelectPill";
import { StagedProgressBanner } from "@/components/StagedProgressBanner";
import { triggerWarmupIfStale } from "@/components/EdgeWarmup";
import {
  WavyUnderline,
  HeroLearnerDoodle,
  HeroCodeStoryDoodle,
  DirectionalArrowDoodle,
  FlowingCurvedPath,
  WithoutAnuvaadDoodle,
  WithAnuvaadDoodle,
  StepClipboardDoodle,
  StepStorybookDoodle,
  StepMagicPencilDoodle,
} from "@/components/EditorialDoodles";
import { useAuth } from "@/lib/auth-context";
import { formatStudyNotesMarkdown } from "@/lib/explain-languages";
import { useTranslationWorkbench } from "@/hooks/useTranslationWorkbench";

interface PresetItem {
  id: string;
  label: string;
  language: string;
  code: string;
  simpleEnglish: string;
  studentEnglish: string;
  magicEdits: { label: string; updatedEnglish: string }[];
}

const PRESETS: PresetItem[] = [
  {
    id: "game-score",
    label: "Game Score (Python)",
    language: "python",
    code: `score = 0
coins = 3

for coin in range(coins):
    score = score + 10

if score >= 30:
    print("Level up! You won!")`,
    simpleEnglish: `What this does:
This counts up a player's points when they collect coins and celebrates if they win.

Step by step:
1. Start the player's score at 0 and set the number of coins to 3.
2. For each of the 3 coins, add 10 points to the score.
3. If the score reaches 30 or more, show "Level up! You won!" on the screen.`,
    studentEnglish: `Overview:
Calculates a player's total score from collected coins and checks the win condition.

Step-by-step logic:
1. Initialize \`score\` to 0 and \`coins\` to 3.
2. Loop 3 times (once per coin), adding 10 to \`score\` on each pass.
3. Check if \`score\` is 30 or greater; if true, print the victory message.`,
    magicEdits: [
      {
        label: "Give 25 points per coin",
        updatedEnglish: `What this does:
This counts up a player's points when they collect coins and celebrates if they win.

Step by step:
1. Start the player's score at 0 and set the number of coins to 3.
2. For each of the 3 coins, add 25 points to the score.
3. If the score reaches 50 or more, show "Super winner!" on the screen.`,
      },
      {
        label: "Collect 5 coins instead of 3",
        updatedEnglish: `What this does:
This counts up a player's points when they collect 5 coins and celebrates if they win.

Step by step:
1. Start the player's score at 0 and set the number of coins to 5.
2. For each of the 5 coins, add 10 points to the score.
3. If the score reaches 50 or more, show "Level up! You won!" on the screen.`,
      },
    ],
  },
  {
    id: "birthday-days",
    label: "Birthday Days (JS)",
    language: "javascript",
    code: `function birthdayMessage(name, daysLeft) {
  if (daysLeft === 0) {
    return "Happy Birthday, " + name + "!";
  }
  return name + ", only " + daysLeft + " days to go!";
}`,
    simpleEnglish: `What this does:
This creates a friendly birthday countdown message for someone using their name and how many days are left.

Step by step:
1. Take a person's name and the number of days left until their birthday.
2. If there are 0 days left, say "Happy Birthday!" with their name.
3. Otherwise, tell them how many days are left to go.`,
    studentEnglish: `Overview:
A function that returns either a birthday greeting or a countdown message based on \`daysLeft\`.

Step-by-step logic:
1. Define \`birthdayMessage(name, daysLeft)\`.
2. Check if \`daysLeft\` strictly equals 0; if so, return "Happy Birthday, " followed by \`name\`.
3. Otherwise, return a string showing \`name\` and the remaining \`daysLeft\`.`,
    magicEdits: [
      {
        label: "Add a cake emoji & special 1-day message",
        updatedEnglish: `What this does:
This creates a friendly birthday countdown message with a special message when there is just 1 day left.

Step by step:
1. Take a person's name and the number of days left until their birthday.
2. If there are 0 days left, say "Happy Birthday, " with their name and a party message.
3. If there is 1 day left, say "Tomorrow is your big day, " with their name.
4. Otherwise, tell them how many days are left to go.`,
      },
    ],
  },
  {
    id: "password-check",
    label: "Password Check (Python)",
    language: "python",
    code: `def check_password(password):
    if len(password) < 8:
        return "Too short! Use at least 8 letters."
    return "Nice! That password is strong enough."`,
    simpleEnglish: `What this does:
This checks if a secret password is long enough to be safe.

Step by step:
1. Look at the password someone typed in.
2. Count how many letters or characters it has. If it has fewer than 8, ask them to make it longer.
3. If it has 8 or more, tell them their password is strong enough.`,
    studentEnglish: `Overview:
Validates that a password string meets a minimum length of 8 characters.

Step-by-step logic:
1. Define \`check_password(password)\`.
2. Measure \`len(password)\`; if it is less than 8, return a warning asking for at least 8 characters.
3. Otherwise, return a confirmation message.`,
    magicEdits: [
      {
        label: "Require 12 characters + a number",
        updatedEnglish: `What this does:
This checks if a secret password is at least 12 characters long and includes a number.

Step by step:
1. Look at the password someone typed in.
2. If it has fewer than 12 characters, tell them to use at least 12 characters.
3. If it does not have any number in it, ask them to add a number.
4. Otherwise, tell them their password is super strong.`,
      },
    ],
  },
  {
    id: "java-cashier",
    label: "Cashier (Java)",
    language: "java",
    code: `import java.util.*;
class Cashier {
    public static int countQuarters(int cents) {
        return cents / 25;
    }
}`,
    simpleEnglish: `What this does:
Calculates how many 25-cent quarters fit into a given number of cents.

Step by step:
1. Import Java's utility tools.
2. Create a Cashier helper with a countQuarters method.
3. Divide cents by 25 and return the whole number of quarters.`,
    studentEnglish: `Overview:
Defines a Cashier class with a static integer division method countQuarters(cents).

Step-by-step logic:
1. Import java.util.* package utilities.
2. Declare class Cashier and static method countQuarters(int cents).
3. Return cents / 25 using integer division.`,
    magicEdits: [
      {
        label: "Count dimes (10 cents)",
        updatedEnglish: `What this does:
Calculates how many 10-cent dimes fit into a given number of cents.

Step by step:
1. Import Java's utility tools.
2. Create a Cashier helper with a countDimes method.
3. Divide cents by 10 and return the whole number of dimes.`,
      },
    ],
  },
  {
    id: "c-max",
    label: "Find Max (C)",
    language: "c",
    code: `#include <stdio.h>
int findMax(int arr[], int n) {
    int max = arr[0];
    for (int i = 1; i < n; i++) {
        if (arr[i] > max) max = arr[i];
    }
    return max;
}`,
    simpleEnglish: `What this does:
Finds the biggest number inside a list of numbers.

Step by step:
1. Start by assuming the first number is the biggest.
2. Check each remaining number one by one; if it is larger, remember it instead.
3. Return the biggest number found.`,
    studentEnglish: `Overview:
Scans an integer array of length n and returns its maximum value.

Step-by-step logic:
1. Initialize max = arr[0].
2. Iterate i from 1 to n - 1; update max whenever arr[i] > max.
3. Return max.`,
    magicEdits: [
      {
        label: "Find minimum instead",
        updatedEnglish: `What this does:
Finds the smallest number inside a list of numbers.

Step by step:
1. Start by assuming the first number is the smallest.
2. Check each remaining number one by one; if it is smaller, remember it instead.
3. Return the smallest number found.`,
      },
    ],
  },
  {
    id: "sql-top-customers",
    label: "Top Spenders (SQL)",
    language: "sql",
    code: `SELECT c.name, SUM(o.total) AS spent
FROM customers c
JOIN orders o ON o.customer_id = c.id
GROUP BY c.name
ORDER BY spent DESC;`,
    simpleEnglish: `What this does:
Lists every customer and how much money they spent in total, from highest to lowest.

Step by step:
1. Match each customer with their orders.
2. Group the rows by customer name and add up their order totals.
3. Sort the list from highest spender to lowest.`,
    studentEnglish: `Overview:
Aggregates total order spend per customer using an INNER JOIN and GROUP BY.

Step-by-step logic:
1. Join customers c with orders o on customer_id.
2. Group by c.name and compute SUM(o.total) AS spent.
3. Order descending by spent.`,
    magicEdits: [
      {
        label: "Only top 5 customers",
        updatedEnglish: `What this does:
Lists only the top 5 customers who spent the most money in total.

Step by step:
1. Match each customer with their orders.
2. Group by customer name, sum their order totals, sort highest first, and keep only the top 5.`,
      },
    ],
  },
];

export default function HomePage() {
  const { user, session } = useAuth();
  const [activePresetId, setActivePresetId] = useState<string>(PRESETS[0].id);

  const {
    code,
    setCode,
    english,
    setEnglish,
    language: languageOverride,
    detectedLanguage,
    effectiveLanguage,
    tone,
    setTone,
    loadingExplain: isExplaining,
    loadingSync: isSyncing,
    errorNotice: notice,
    setErrorNotice: setNotice,
    flashCode,
    setFlashCode,
    flashEnglish,
    setFlashEnglish,
    copiedPane,
    handleCodeChange,
    handleLanguageChange: setLanguageOverride,
    handleExplain,
    handleSync,
    handleCopy,
  } = useTranslationWorkbench({
    initialCode: PRESETS[0].code,
    initialEnglish: PRESETS[0].simpleEnglish,
    accessToken: session?.access_token,
    isAuthenticated: Boolean(user),
    onExplainSuccess: () => {
      if (session?.access_token) {
        toast.success("Explained and saved to your history!");
      }
    },
    onSyncSuccess: () => {
      toast.success(session?.access_token ? "Code updated & saved!" : "Code updated!");
    },
  });

  const activePreset = PRESETS.find((p) => p.id === activePresetId) || PRESETS[0];

  function handleSelectPreset(preset: PresetItem) {
    setActivePresetId(preset.id);
    setLanguageOverride("auto");
    setCode(preset.code);
    setEnglish(tone === "simple" ? preset.simpleEnglish : preset.studentEnglish);
    setFlashCode(true);
    setFlashEnglish(true);
  }

  function handleToneChange(nextTone: "simple" | "student") {
    setTone(nextTone);
    const matchingPreset = PRESETS.find((p) => p.code.trim() === code.trim());
    if (matchingPreset) {
      setEnglish(nextTone === "simple" ? matchingPreset.simpleEnglish : matchingPreset.studentEnglish);
      setFlashEnglish(true);
    }
  }

  async function handleUpdateCode(overrideEnglish?: string) {
    await handleSync({
      overrideEnglish,
      emptyMessage: "Write what you want the code to do in plain English first.",
    });
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      <main className="flex-1">
        {/* ── 1. HERO SECTION ── */}
        <section className="mx-auto max-w-6xl px-4 pt-10 pb-8 sm:px-6 sm:pt-14">
          <div className="flex items-center justify-center gap-6 lg:gap-10">
            <HeroLearnerDoodle />

            <div className="max-w-2xl text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E6E1D8] bg-white px-3.5 py-1.5 text-xs font-medium text-[#4B5563] shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-[#22C55E]" aria-hidden="true" />
                Free to use · Friendly for kids, students &amp; beginners
              </div>

              <h1 className="mt-5 font-serif text-4xl leading-[1.08] tracking-tight text-[#18181B] sm:text-6xl">
                Understand any code.{" "}
                <span className="relative inline-block italic text-[#C25934]">
                  Rewrite it
                  <WavyUnderline />
                </span>{" "}
                in plain English.
              </h1>

              <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-[#4B5563] sm:text-lg">
                Paste code from ChatGPT, Gemini, Claude, or homework. Read what it does like a story, edit the English, and watch the code update itself.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <a
                  href="#playground"
                  className="inline-flex items-center gap-2 rounded-full bg-[#B44B27] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#9A3D1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27] focus-visible:ring-offset-2"
                >
                  Try it right below
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <Link
                  href="/dashboard/translate"
                  className="inline-flex items-center gap-2 rounded-full border border-[#E6E1D8] bg-white px-6 py-3 text-sm font-semibold text-[#18181B] transition-colors hover:bg-[#F3EFE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C25934] focus-visible:ring-offset-2"
                >
                  {user ? "Open full Studio" : "Sign in for full Studio"}
                </Link>
              </div>

              <DirectionalArrowDoodle />
            </div>

            <HeroCodeStoryDoodle />
          </div>
        </section>

        {/* ── 2. LIVE INTERACTIVE TWO-WAY PLAYGROUND ── */}
        <section id="playground" className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <div className="rounded-3xl border border-[#E6E1D8] bg-white p-4 shadow-sm sm:p-6">
            {/* Top Bar: Presets + Tone Toggle */}
            <div className="flex flex-col gap-3 border-b border-[#E6E1D8] pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium uppercase tracking-wider text-[#4B5563] mr-1">
                  Try an example:
                </span>
                {PRESETS.map((preset) => {
                  const active = preset.id === activePresetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C25934] ${
                        active
                          ? "bg-[#18181B] text-white"
                          : "border border-[#E6E1D8] bg-[#FAF8F4] text-[#4B5563] hover:bg-[#F3EFE7] hover:text-[#18181B]"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* 2-Option Tone Toggle */}
              <div
                role="group"
                aria-label="Explanation tone"
                className="inline-flex self-start rounded-full border border-[#E6E1D8] bg-[#F3EFE7] p-1"
              >
                <button
                  type="button"
                  onClick={() => handleToneChange("simple")}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    tone === "simple"
                      ? "bg-white text-[#18181B] shadow-2xs"
                      : "text-[#4B5563] hover:text-[#18181B]"
                  }`}
                >
                  Simple (Age 10+)
                </button>
                <button
                  type="button"
                  onClick={() => handleToneChange("student")}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    tone === "student"
                      ? "bg-white text-[#18181B] shadow-2xs"
                      : "text-[#4B5563] hover:text-[#18181B]"
                  }`}
                >
                  Student
                </button>
              </div>
            </div>

            {/* Inline Editorial Notice Card */}
            {notice && (
              <div className="mt-4">
                <NoticeCard
                  message={notice.message}
                  onRetry={() => (notice.action === "explain" ? handleExplain() : handleUpdateCode())}
                  onDismiss={() => setNotice(null)}
                />
              </div>
            )}

            {/* Two-Pane Editor */}
            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Left Pane: Code */}
              <div
                className={`flex flex-col rounded-2xl border border-[#E6E1D8] bg-[#FAF8F4]/70 p-4 ${
                  flashCode ? "flash-update" : ""
                }`}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#18181B]">Code</span>
                    <LanguageSelectPill
                      value={languageOverride}
                      detectedLanguage={detectedLanguage}
                      onChange={setLanguageOverride}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy("code", code)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E1D8] bg-white px-2.5 py-1 text-xs font-medium text-[#4B5563] hover:text-[#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C25934]"
                  >
                    {copiedPane === "code" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#2E6F5E]" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy code
                      </>
                    )}
                  </button>
                </div>

                <StagedProgressBanner mode="sync" active={isSyncing} />

                <textarea
                  aria-label="Code editor"
                  value={code}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  onFocus={triggerWarmupIfStale}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      if (!isExplaining) handleExplain();
                    }
                  }}
                  spellCheck={false}
                  rows={10}
                  placeholder="Paste any code here..."
                  className="w-full flex-1 resize-y rounded-xl border border-[#E6E1D8] bg-white p-3.5 font-mono text-[13px] leading-relaxed text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#C25934] focus:outline-none"
                />

                <div className="mt-3 flex flex-col items-end gap-1.5">
                  <div className="flex items-center gap-2.5">
                    <span className="hidden sm:inline text-xs text-[#6B7280]">Ctrl+↵</span>
                    <button
                      type="button"
                      onClick={handleExplain}
                      disabled={isExplaining}
                      className="inline-flex items-center gap-2 rounded-full bg-[#B44B27] px-5 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#9A3D1E] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27]"
                    >
                      {isExplaining ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          Explaining...
                        </>
                      ) : (
                        <>
                          Explain in English
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-right text-[11px] text-[#52525B]">
                    {user
                      ? "Processed by third-party cloud AI providers and encrypted in your Saved history. Don't paste passwords, API keys, or secrets · "
                      : "Processed by third-party cloud AI providers without account storage. Don't paste passwords, API keys, or secrets · "}
                    <Link href="/privacy" className="underline hover:text-[#18181B]">
                      Privacy Policy
                    </Link>
                  </p>
                </div>
              </div>

              {/* Right Pane: Plain English — Editable */}
              <div
                className={`flex flex-col rounded-2xl border border-[#E6E1D8] bg-[#FAF8F4]/70 p-4 ${
                  flashEnglish ? "flash-update" : ""
                }`}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#18181B]">
                      Plain English
                    </span>
                    <span className="rounded-full bg-[#2E6F5E]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#2E6F5E]">
                      Editable
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!english) return;
                        const md = formatStudyNotesMarkdown({
                          language: effectiveLanguage,
                          code,
                          plainEnglish: english,
                        });
                        await navigator.clipboard.writeText(md);
                        toast.success("Study notes copied as Markdown!");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E1D8] bg-white px-2.5 py-1 text-xs font-medium text-[#4B5563] hover:text-[#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C25934]"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy Markdown
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy("english", english)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E1D8] bg-white px-2.5 py-1 text-xs font-medium text-[#4B5563] hover:text-[#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C25934]"
                    >
                      {copiedPane === "english" ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#2E6F5E]" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy English
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <StagedProgressBanner mode="explain" active={isExplaining} />

                <textarea
                  aria-label="Plain English editor"
                  value={english}
                  onChange={(e) => setEnglish(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      if (!isSyncing) handleUpdateCode();
                    }
                  }}
                  rows={10}
                  placeholder="Read the plain-English explanation here, or edit any rule and click Update Code..."
                  className="w-full flex-1 resize-y rounded-xl border border-[#E6E1D8] bg-white p-3.5 text-sm leading-relaxed text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#2E6F5E] focus:outline-none"
                />

                {/* Quick magic edits chips */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4B5563]">
                      <Sparkles className="h-3 w-3 text-[#C25934]" aria-hidden="true" />
                      Quick magic edits:
                    </span>
                    {activePreset.magicEdits.map((edit) => (
                      <button
                        key={edit.label}
                        type="button"
                        disabled={isSyncing}
                        onClick={() => handleUpdateCode(edit.updatedEnglish)}
                        className="rounded-full border border-[#E6E1D8] bg-white px-2.5 py-1 text-[11px] font-medium text-[#18181B] transition-colors hover:border-[#2E6F5E] hover:bg-[#F3EFE7] disabled:opacity-60"
                      >
                        {edit.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleUpdateCode()}
                    disabled={isSyncing}
                    className="inline-flex items-center gap-2 rounded-full bg-[#2E6F5E] px-5 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#235749] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E6F5E]"
                  >
                    {isSyncing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Updating...
                      </>
                    ) : (
                      <>
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        Update Code
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Calm "Works with code from" strip */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 border-t border-[#E6E1D8] pt-4 text-xs text-[#4B5563]">
              <span className="font-medium">Works with code from:</span>
              {["ChatGPT", "Gemini", "Claude", "School Homework", "Python, JS & HTML"].map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-[#E6E1D8] bg-[#FAF8F4] px-3 py-1 font-medium text-[#18181B]"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* ── 3. FLOWING CURVED PATH ── */}
        <FlowingCurvedPath />

        {/* ── 4. BEFORE VS. WITH ANUVAAD DOODLE COMPARISON ── */}
        <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-[#E6E1D8] bg-[#F3EFE7]/75 p-6">
              <div className="flex items-center gap-4">
                <WithoutAnuvaadDoodle />
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#C25934]">
                    Without Anuvaad
                  </span>
                  <h2 className="font-serif text-2xl text-[#18181B]">
                    Staring at mystery code
                  </h2>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">
                You ask an AI for a script or get homework code, and it looks like a wall of brackets and strange words. Changing one small rule feels scary because one typo breaks everything.
              </p>
            </div>

            <div className="rounded-3xl border border-[#E6E1D8] bg-white p-6 shadow-2xs">
              <div className="flex items-center gap-4">
                <WithAnuvaadDoodle />
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#2E6F5E]">
                    With Anuvaad
                  </span>
                  <h2 className="font-serif text-2xl text-[#18181B]">
                    Reading &amp; editing like a book
                  </h2>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">
                Every step is written in friendly everyday English. Want to change a score, a message, or a rule? Just rewrite the English sentence and click Update Code.
              </p>
            </div>
          </div>
        </section>

        {/* ── 5. HOW IT WORKS (3 ANIMATED DOODLE STEPS) ── */}
        <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
          <h2 className="text-center font-serif text-3xl text-[#18181B] sm:text-4xl">
            How it works in 3 gentle steps
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                num: "01",
                title: "Paste any code",
                desc: "Drop in Python, JavaScript, or HTML from ChatGPT, classwork, or anywhere else.",
                doodle: <StepClipboardDoodle />,
              },
              {
                num: "02",
                title: "Read it in plain English",
                desc: "See what the program does and each step in calm, zero-jargon sentences.",
                doodle: <StepStorybookDoodle />,
              },
              {
                num: "03",
                title: "Edit English, update code",
                desc: "Change any sentence in the right box and click Update Code to rewrite the code.",
                doodle: <StepMagicPencilDoodle />,
              },
            ].map((step) => (
              <div
                key={step.num}
                className="rounded-3xl border border-[#E6E1D8] bg-white p-6 flex flex-col items-start"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-[#C25934]">
                    {step.num}
                  </span>
                  {step.doodle}
                </div>
                <h3 className="mt-4 font-serif text-2xl text-[#18181B]">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* ── 6. WHO IT IS FOR (3 CALM CARDS) ── */}
        <section className="mx-auto max-w-5xl px-4 pt-6 pb-16 sm:px-6">
          <h2 className="text-center font-serif text-3xl text-[#18181B] sm:text-4xl">
            Made for curious minds
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                title: "Curious kids (8–12)",
                desc: "Understand Scratch-to-Python transitions, mini-games, and fun scripts without getting lost in syntax.",
                accent: "border-t-4 border-t-[#C25934]",
              },
              {
                title: "Students",
                desc: "Switch to Student tone to see step-by-step logic clearly for school assignments and exam prep.",
                accent: "border-t-4 border-t-[#2E6F5E]",
              },
              {
                title: "Non-coders & builders",
                desc: "Actually understand what AI-generated code is doing before you run it, and tweak it in plain English.",
                accent: "border-t-4 border-t-[#C25934]",
              },
            ].map((card) => (
              <div
                key={card.title}
                className={`rounded-2xl border border-[#E6E1D8] bg-white p-6 ${card.accent}`}
              >
                <h3 className="font-serif text-2xl text-[#18181B]">{card.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                  {card.desc}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E6E1D8] bg-[#FAF8F4] py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-[#4B5563] sm:flex-row sm:px-6">
          <span>Anuvaad · Plain-English code translator</span>
          <div className="flex items-center gap-4">
            <Link href="/dashboard/translate" className="hover:text-[#18181B]">
              Studio
            </Link>
            <Link href="/dashboard/history" className="hover:text-[#18181B]">
              Saved
            </Link>
            <Link href="/privacy" className="hover:text-[#18181B]">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-[#18181B]">
              Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
