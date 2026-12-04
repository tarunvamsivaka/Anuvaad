"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Copy,
  Check,
  ArrowRight,
  ArrowLeft,
  FilePlus2,
  Loader2,
  CheckCircle2,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { NoticeCard } from "@/components/NoticeCard";
import { LanguageSelectPill } from "@/components/LanguageSelectPill";
import { StagedProgressBanner } from "@/components/StagedProgressBanner";
import { triggerWarmupIfStale } from "@/components/EdgeWarmup";
import {
  detectCodeLanguage,
  explainCodeToEnglish,
  syncEnglishToCode,
  type TranslateBlock,
} from "@/lib/translate-api";

export default function StudioPage() {
  const { user, session } = useAuth();
  const [tone, setTone] = useState<"simple" | "student">("simple");
  const [languageOverride, setLanguageOverride] = useState<string>("auto");
  const [englishView, setEnglishView] = useState<"edit" | "steps">("edit");
  const [code, setCode] = useState<string>(
    `# Paste any code here to read it in plain English!\nname = "Maya"\nprint("Hello, " + name + "!")`
  );
  const [english, setEnglish] = useState<string>("");
  const [blocks, setBlocks] = useState<TranslateBlock[]>([]);
  const [activeStepId, setActiveStepId] = useState<string | null>(null);
  const [exampleTrace, setExampleTrace] = useState<string | null>(null);
  const [isExampleLoading, setIsExampleLoading] = useState(false);
  const [isExplaining, setIsExplaining] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [flashCode, setFlashCode] = useState(false);
  const [flashEnglish, setFlashEnglish] = useState(false);
  const [copiedPane, setCopiedPane] = useState<"code" | "english" | null>(null);
  const [previousCode, setPreviousCode] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved">("idle");
  const [notice, setNotice] = useState<{
    message: string;
    action: "explain" | "sync" | "example";
  } | null>(null);

  const detectedLanguage = detectCodeLanguage(code);
  const effectiveLanguage = languageOverride === "auto" ? detectedLanguage : languageOverride;

  // Load saved item from History ("Open in Studio") or URL query params
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem("anuvaad_studio_load");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (typeof parsed.code === "string") setCode(parsed.code);
        if (typeof parsed.english === "string") setEnglish(parsed.english);
        if (typeof parsed.language === "string" && parsed.language) {
          setLanguageOverride(parsed.language);
        }
        sessionStorage.removeItem("anuvaad_studio_load");
        return;
      }
    } catch {
      // Ignore storage errors
    }

    const params = new URLSearchParams(window.location.search);
    const qCode = params.get("code");
    if (qCode) setCode(qCode);
  }, []);

  useEffect(() => {
    if (!flashCode) return;
    const t = setTimeout(() => setFlashCode(false), 950);
    return () => clearTimeout(t);
  }, [flashCode]);

  useEffect(() => {
    if (!flashEnglish) return;
    const t = setTimeout(() => setFlashEnglish(false), 950);
    return () => clearTimeout(t);
  }, [flashEnglish]);

  function handleNewBlank() {
    setCode("");
    setPreviousCode(null);
    setEnglish("");
    setBlocks([]);
    setActiveStepId(null);
    setExampleTrace(null);
    setLanguageOverride("auto");
    setEnglishView("edit");
    setSaveStatus("idle");
    setNotice(null);
  }

  async function handleExplain() {
    if (!code.trim()) {
      setNotice({ message: "Paste some code first so I can explain it.", action: "explain" });
      return;
    }
    setNotice(null);
    setIsExplaining(true);
    try {
      const res = await explainCodeToEnglish({
        rawCode: code,
        language: effectiveLanguage,
        tone,
        accessToken: session?.access_token,
      });
      setEnglish(res.plain_english);
      setBlocks(Array.isArray(res.blocks) ? res.blocks : []);
      setActiveStepId(res.blocks?.[0]?.id ?? null);
      setFlashEnglish(true);
      if (user && session?.access_token) {
        if (res.history_queued !== false) {
          setSaveStatus("saved");
          toast.success("Explained — saving to Saved");
        } else {
          setSaveStatus("idle");
          toast.success("Explained (history saving is off)");
        }
      } else {
        toast.success("Explained!");
      }
    } catch (err) {
      setNotice({
        message: err instanceof Error ? err.message : "Could not explain this code right now.",
        action: "explain",
      });
    } finally {
      setIsExplaining(false);
    }
  }

  async function handleUpdateCode() {
    if (!english.trim()) {
      setNotice({ message: "Write or edit the plain English first.", action: "sync" });
      return;
    }
    setNotice(null);
    setIsSyncing(true);
    try {
      const res = await syncEnglishToCode({
        originalCode: code || "# empty",
        updatedEnglish: english,
        language: effectiveLanguage,
        tone,
        accessToken: session?.access_token,
      });
      setPreviousCode(code);
      setCode(res.updated_code);
      if (Array.isArray(res.blocks) && res.blocks.length > 0) {
        setBlocks(res.blocks);
      }
      setFlashCode(true);
      if (user && session?.access_token) {
        setSaveStatus("saved");
        toast.success("Code updated and auto-saved to Saved!");
      } else {
        toast.success("Code updated!");
      }
    } catch (err) {
      setNotice({
        message: err instanceof Error ? err.message : "Could not update the code right now.",
        action: "sync",
      });
    } finally {
      setIsSyncing(false);
    }
  }

  async function handleTryExample() {
    if (!code.trim()) {
      setNotice({ message: "Paste some code first so I can run an example trace.", action: "example" });
      return;
    }
    setNotice(null);
    setIsExampleLoading(true);
    try {
      const res = await explainCodeToEnglish({
        rawCode: code,
        language: effectiveLanguage,
        tone: "example",
        accessToken: session?.access_token,
      });
      setExampleTrace(res.plain_english);
    } catch (err) {
      setNotice({
        message: err instanceof Error ? err.message : "Could not create an example walkthrough right now.",
        action: "example",
      });
    } finally {
      setIsExampleLoading(false);
    }
  }

  async function handleCopy(which: "code" | "english", value: string) {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopiedPane(which);
    setTimeout(() => setCopiedPane(null), 1600);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Clean Studio Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <h1 className="font-serif text-3xl text-[#18181B]">Studio</h1>
          <button
            type="button"
            onClick={handleNewBlank}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D8] bg-white px-3.5 py-1.5 text-xs font-medium text-[#18181B] transition-colors hover:bg-[#F3EFE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C25934]"
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            New blank
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#2E6F5E]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {saveStatus === "saved" ? "Auto-saved to Saved" : "Auto-save on"}
            </span>
          )}

          {/* Tone Toggle */}
          <div
            role="group"
            aria-label="Explanation tone"
            className="inline-flex rounded-full border border-[#E6E1D8] bg-[#F3EFE7] p-1"
          >
            <button
              type="button"
              onClick={() => setTone("simple")}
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
              onClick={() => setTone("student")}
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
      </div>

      {/* Spacious Two-Pane Card */}
      <div className="mt-5 rounded-3xl border border-[#E6E1D8] bg-white p-4 shadow-sm sm:p-6">
        {notice && (
          <div className="mb-4">
            <NoticeCard
              message={notice.message}
              onRetry={() => {
                if (notice.action === "explain") return handleExplain();
                if (notice.action === "sync") return handleUpdateCode();
                return handleTryExample();
              }}
              onDismiss={() => setNotice(null)}
            />
          </div>
        )}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Left: Your Code */}
          <div
            className={`flex flex-col rounded-2xl border border-[#E6E1D8] bg-[#FAF8F4]/70 p-4 ${
              flashCode ? "flash-update" : ""
            }`}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#18181B]">Your Code</span>
                <LanguageSelectPill
                  value={languageOverride}
                  detectedLanguage={detectedLanguage}
                  onChange={setLanguageOverride}
                />
              </div>
              <div className="flex items-center gap-2">
                {previousCode !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setCode(previousCode);
                      setPreviousCode(null);
                      toast.success("Restored previous code.");
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E6E1D8] bg-[#F3EFE7] px-2.5 py-1 text-xs font-medium text-[#18181B] hover:bg-white"
                  >
                    <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Undo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy("code", code)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E1D8] bg-white px-2.5 py-1 text-xs font-medium text-[#4B5563] hover:text-[#18181B]"
                >
                  {copiedPane === "code" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#2E6F5E]" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            <StagedProgressBanner mode="sync" active={isSyncing} />

            <textarea
              aria-label="Your Code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onFocus={triggerWarmupIfStale}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  if (!isExplaining) handleExplain();
                }
              }}
              spellCheck={false}
              rows={16}
              placeholder="Paste any code here (Python, JavaScript, HTML, C, C++, or anything else)..."
              className="w-full flex-1 resize-y rounded-xl border border-[#E6E1D8] bg-white p-4 font-mono text-[13px] leading-relaxed text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#C25934] focus:outline-none"
            />

            <div className="mt-4 flex flex-col items-end gap-1.5">
              <button
                type="button"
                onClick={handleExplain}
                disabled={isExplaining}
                className="inline-flex items-center gap-2 rounded-full bg-[#B44B27] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3D1E] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27]"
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
              <p className="text-right text-[11px] text-[#52525B]">
                {user
                  ? "By clicking Explain, your code is processed via cloud AI (never used for training) and encrypted in your Saved history · "
                  : "By clicking Explain, your code is processed via cloud AI without training or account storage · "}
                <Link href="/privacy" className="underline hover:text-[#18181B]">
                  Privacy Policy
                </Link>
              </p>
            </div>
          </div>

          {/* Right: Plain English (Editable / Steps) */}
          <div
            className={`flex flex-col rounded-2xl border border-[#E6E1D8] bg-[#FAF8F4]/70 p-4 ${
              flashEnglish ? "flash-update" : ""
            }`}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#18181B]">
                  Plain English
                </span>
                <div
                  role="group"
                  aria-label="Plain English view mode"
                  className="inline-flex rounded-full border border-[#E6E1D8] bg-white p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setEnglishView("edit")}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      englishView === "edit"
                        ? "bg-[#2E6F5E] text-white"
                        : "text-[#4B5563] hover:text-[#18181B]"
                    }`}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnglishView("steps")}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      englishView === "steps"
                        ? "bg-[#2E6F5E] text-white"
                        : "text-[#4B5563] hover:text-[#18181B]"
                    }`}
                  >
                    Steps
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleCopy("english", english)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E1D8] bg-white px-2.5 py-1 text-xs font-medium text-[#4B5563] hover:text-[#18181B]"
              >
                {copiedPane === "english" ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#2E6F5E]" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>

            <StagedProgressBanner mode="explain" active={isExplaining} />

            {englishView === "edit" ? (
              <textarea
                aria-label="Plain English (Editable)"
                value={english}
                onChange={(e) => setEnglish(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    if (!isSyncing) handleUpdateCode();
                  }
                }}
                rows={16}
                placeholder="Click 'Explain in English' to read your code like a story, or type plain-English instructions here and click 'Update Code'..."
                className="w-full flex-1 resize-y rounded-xl border border-[#E6E1D8] bg-white p-4 text-sm leading-relaxed text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#2E6F5E] focus:outline-none"
              />
            ) : (
              <div
                aria-label="Step-by-step explanation cards"
                className="flex-1 space-y-2.5 overflow-y-auto rounded-xl border border-[#E6E1D8] bg-white p-3.5 max-h-[420px]"
              >
                {blocks.length === 0 ? (
                  <p className="py-12 text-center text-xs text-[#4B5563]">
                    Click <strong>Explain in English</strong> first to see interactive step cards.
                  </p>
                ) : (
                  blocks.map((block, idx) => {
                    const isSelected = activeStepId === block.id;
                    return (
                      <div
                        key={block.id || idx}
                        role="button"
                        tabIndex={0}
                        onClick={() => setActiveStepId(isSelected ? null : block.id)}
                        onMouseEnter={() => setActiveStepId(block.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setActiveStepId(isSelected ? null : block.id);
                          }
                        }}
                        className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                          isSelected
                            ? "border-[#C25934]/40 bg-[#FAF8F4]"
                            : "border-[#E6E1D8] bg-white hover:bg-[#FAF8F4]/60"
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2E6F5E]/12 text-[11px] font-semibold text-[#2E6F5E]">
                            {idx + 1}
                          </span>
                          <p className="text-sm leading-relaxed text-[#18181B]">
                            {block.english_translation}
                          </p>
                        </div>
                        {isSelected && block.code_snippet && (
                          <pre className="mt-2.5 overflow-x-auto rounded-lg border border-[#E6E1D8] bg-white px-3 py-2 font-mono text-xs text-[#18181B]">
                            {block.code_snippet}
                          </pre>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Warm Example Walkthrough Note Box */}
            {exampleTrace && (
              <div className="mt-3 rounded-2xl border border-[#E6E1D8] bg-[#F3EFE7] p-3.5 text-xs leading-relaxed text-[#18181B]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#C25934]">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Example walkthrough
                  </span>
                  <button
                    type="button"
                    onClick={() => setExampleTrace(null)}
                    aria-label="Dismiss example walkthrough"
                    className="rounded-full p-1 text-[#4B5563] hover:bg-white hover:text-[#18181B]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#18181B]">
                  {exampleTrace}
                </p>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleTryExample}
                disabled={isExampleLoading}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D8] bg-white px-4 py-2 text-xs font-semibold text-[#18181B] transition-colors hover:bg-[#F3EFE7] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C25934]"
              >
                {isExampleLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Walking through...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-[#C25934]" aria-hidden="true" />
                    Try an example
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleUpdateCode}
                disabled={isSyncing}
                className="inline-flex items-center gap-2 rounded-full bg-[#2E6F5E] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#235749] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E6F5E]"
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
      </div>
    </div>
  );
}
