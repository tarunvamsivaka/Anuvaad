"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Copy,
  Check,
  ArrowRight,
  ArrowLeft,
  FilePlus2,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { NoticeCard } from "@/components/NoticeCard";
import {
  detectCodeLanguage,
  explainCodeToEnglish,
  syncEnglishToCode,
  type ToneMode,
} from "@/lib/translate-api";

export default function StudioPage() {
  const { user, session } = useAuth();
  const [tone, setTone] = useState<ToneMode>("simple");
  const [code, setCode] = useState<string>(
    `# Paste any code here to read it in plain English!\nname = "Maya"\nprint("Hello, " + name + "!")`
  );
  const [english, setEnglish] = useState<string>("");
  const [isExplaining, setIsExplaining] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [flashCode, setFlashCode] = useState(false);
  const [flashEnglish, setFlashEnglish] = useState(false);
  const [copiedPane, setCopiedPane] = useState<"code" | "english" | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved">("idle");
  const [notice, setNotice] = useState<{ message: string; action: "explain" | "sync" } | null>(null);

  const detectedLanguage = detectCodeLanguage(code);

  // Load saved item from History ("Open in Studio") or URL query params
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem("anuvaad_studio_load");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (typeof parsed.code === "string") setCode(parsed.code);
        if (typeof parsed.english === "string") setEnglish(parsed.english);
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
    setEnglish("");
    setSaveStatus("idle");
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
        language: detectedLanguage,
        tone,
        accessToken: session?.access_token,
      });
      setEnglish(res.plain_english);
      setFlashEnglish(true);
      if (user && session?.access_token) {
        setSaveStatus("saved");
        toast.success("Explained and auto-saved to Saved!");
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
        language: detectedLanguage,
        tone,
        accessToken: session?.access_token,
      });
      setCode(res.updated_code);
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
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D8] bg-white px-3.5 py-1.5 text-xs font-medium text-[#18181B] transition-colors hover:bg-[#F3EFE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D4BFF]"
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            New blank
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Quiet Auto-saved status */}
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
              onRetry={() => (notice.action === "explain" ? handleExplain() : handleUpdateCode())}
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
                <span className="rounded-full border border-[#E6E1D8] bg-white px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-[#4B5563]">
                  {detectedLanguage}
                </span>
              </div>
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

            <textarea
              aria-label="Your Code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              rows={16}
              placeholder="Paste any code here (Python, JavaScript, HTML, or anything else)..."
              className="w-full flex-1 resize-y rounded-xl border border-[#E6E1D8] bg-white p-4 font-mono text-[13px] leading-relaxed text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#2D4BFF] focus:outline-none"
            />

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={handleExplain}
                disabled={isExplaining}
                className="inline-flex items-center gap-2 rounded-full bg-[#2D4BFF] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E36B8] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D4BFF]"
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
          </div>

          {/* Right: Plain English (Editable) */}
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

            <textarea
              aria-label="Plain English (Editable)"
              value={english}
              onChange={(e) => setEnglish(e.target.value)}
              rows={16}
              placeholder="Click 'Explain in English' to read your code like a story, or type plain-English instructions here and click 'Update Code'..."
              className="w-full flex-1 resize-y rounded-xl border border-[#E6E1D8] bg-white p-4 text-sm leading-relaxed text-[#18181B] placeholder:text-[#9CA3AF] focus:border-[#2E6F5E] focus:outline-none"
            />

            <div className="mt-4 flex justify-end">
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
