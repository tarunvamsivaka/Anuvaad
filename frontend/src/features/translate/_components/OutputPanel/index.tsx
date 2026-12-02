import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Check, Copy, Download, Sparkles, ArrowLeftRight, Loader2, Diff, Code2, FileCode, Clock, Zap, FileOutput, Share2, Link, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { MonacoSkeleton } from "@/components/ui/monaco-skeleton";
import { languages } from "../../_constants/languages";
import { BlockCard } from "../BlockCard";
import { motion, AnimatePresence } from "framer-motion";
import { useShallow } from "zustand/react/shallow";
import { useTranslationStore } from "../../_store/useTranslationStore";
import { track } from "@/lib/analytics";

const MonacoEditor = dynamic(() => import("@monaco-editor/react").then((mod) => mod.Editor), {
  ssr: false,
  loading: () => <MonacoSkeleton lines={14} />,
});

const DiffEditor = dynamic(() => import("@monaco-editor/react").then((mod) => mod.DiffEditor), {
  ssr: false,
  loading: () => <MonacoSkeleton lines={14} />,
});

interface OutputPanelProps {
  mode: string;
  viewType: "editor" | "blocks" | "diff";
  setViewType: (type: "editor" | "blocks" | "diff") => void;
  handleCopyMarkdown: () => void;
  handleCopyCode?: () => void;
  handleExportCode?: () => void;
  copied: boolean;
  handleDownloadJson: () => void;
  hasEdits: boolean;
  isSyncing: boolean;
  handleSyncEnglishToCode: () => void;
  onRetry: () => void;
  sessionId: string;
  accessToken: string | null;
  canShare: boolean;
  workspaceId?: string;
  sourceLanguage: string;
  targetLanguage: string;
  isDark: boolean;
  monacoOptions: Record<string, unknown>;
  elapsedTime?: number;
  tokenCount?: number;
  throughput?: string;
}

export function OutputPanel({
  mode,
  viewType,
  setViewType,
  handleCopyMarkdown,
  handleCopyCode,
  handleExportCode,
  copied,
  handleDownloadJson,
  hasEdits,
  isSyncing,
  handleSyncEnglishToCode,
  onRetry,
  sessionId,
  accessToken,
  canShare,
  workspaceId,
  sourceLanguage,
  targetLanguage,
  isDark,
  monacoOptions,
  elapsedTime = 0,
  tokenCount = 0,
  throughput = "0.0",
}: OutputPanelProps) {
  const {
    input,
    setInput,
    streamText,
    isStreaming,
    outputBlocks,
    originalBlocks,
    rawError,
    modelUsed,
    setOutputBlocks,
    diffOriginalCode,
    setDiffOriginalCode,
  } = useTranslationStore(
    useShallow((state) => ({
      input: state.input,
      setInput: state.setInput,
      streamText: state.streamText,
      isStreaming: state.isStreaming,
      outputBlocks: state.outputBlocks,
      originalBlocks: state.originalBlocks,
      rawError: state.rawError,
      modelUsed: state.modelUsed,
      setOutputBlocks: state.setOutputBlocks,
      diffOriginalCode: state.diffOriginalCode,
      setDiffOriginalCode: state.setDiffOriginalCode,
    }))
  );
  const [feedbackRating, setFeedbackRating] = useState<"useful" | "incorrect" | "unsupported" | null>(null);

  const fullCodeText = useMemo(() => {
    return outputBlocks
      ? outputBlocks.map((b) => b.code_snippet).filter(Boolean).join("\n\n")
      : "";
  }, [outputBlocks]);

  const fullEnglishText = useMemo(() => {
    return outputBlocks
      ? outputBlocks.map((b) => b.english_translation).join("\n\n")
      : "";
  }, [outputBlocks]);

  const monacoLang = languages.find((l) => l.value === targetLanguage)?.monacoId || targetLanguage;
  const editorLanguage = mode === "code-to-english" ? "markdown" : monacoLang;
  const editorValue = mode === "code-to-english" ? (fullEnglishText || fullCodeText) : (fullCodeText || fullEnglishText);

  useEffect(() => {
    setFeedbackRating(null);
  }, [outputBlocks]);

  const submitFeedback = (rating: "useful" | "incorrect" | "unsupported") => {
    setFeedbackRating(rating);
    track("translation_feedback", {
      rating,
      mode,
      source_language: sourceLanguage,
      target_language: targetLanguage,
      model_used: modelUsed || "unknown",
    });
  };

  const handleEditBlock = useCallback(
    (index: number, newEnglish: string) => {
      setOutputBlocks((prev) => {
        if (!prev) return prev;
        const updated = [...prev];
        updated[index] = { ...updated[index], english_translation: newEnglish };
        return updated;
      });
    },
    [setOutputBlocks]
  );

  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [shareState, setShareState] = useState<"idle" | "sharing" | "shared">("idle");
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareExpiryDays, setShareExpiryDays] = useState<"1" | "7" | "30" | "never">("7");

  const handleShare = useCallback(() => {
    if (!outputBlocks?.length) return;
    if (!accessToken) {
      toast.error("Sign in and save this run to create a share link.");
      return;
    }
    if (!canShare) {
      toast.error("Turn on saved history for this run before sharing it.");
      return;
    }
    setShareUrl(null);
    setShareState("idle");
    setShareDialogOpen(true);
  }, [accessToken, canShare, outputBlocks]);

  const makeSharePublic = useCallback(async () => {
    if (!accessToken || !sessionId) return;
    setShareState("sharing");
    try {
      const historyUrl = new URL("/api/history", window.location.origin);
      historyUrl.searchParams.set("limit", "20");
      if (workspaceId) historyUrl.searchParams.set("workspace_id", workspaceId);
      const historyResponse = await fetch(`${historyUrl.pathname}${historyUrl.search}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!historyResponse.ok) throw new Error("History lookup failed");
      const historyData = await historyResponse.json();
      const item = historyData.items?.find((entry: { session_id?: string; id?: string }) => entry.session_id === sessionId && entry.id);
      if (!item?.id) throw new Error("Saved run not found");

      const shareResponse = await fetch(`/api/history/${encodeURIComponent(item.id)}/share`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          is_public: true,
          expires_in_days: shareExpiryDays === "never" ? null : Number(shareExpiryDays),
        }),
      });
      if (!shareResponse.ok) throw new Error("Could not make run public");

      setShareUrl(`${window.location.origin}/share/${encodeURIComponent(item.id)}`);
      setShareState("shared");
      track("share_link_created", { mode });
    } catch {
      setShareState("idle");
      toast.error("Could not create a share link. Confirm this run is saved, then try again.");
    }
  }, [accessToken, mode, sessionId, shareExpiryDays, workspaceId]);

  const copyShareUrl = useCallback(async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Public link copied.");
    } catch {
      toast.error("Copy failed. Select and copy the link shown here.");
    }
  }, [shareUrl]);

  return (
    <div className="flex flex-col h-full overflow-hidden relative">
      {/* Header bar with controls */}
      <div className="flex flex-wrap items-center justify-between border-b border-border bg-transparent px-4 py-2.5 gap-2">
        <div className="flex items-center gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {mode === "code-to-english" ? "AI Analysis" : "Generated Code"}
          </p>

          {/* View switcher tabs: Monaco Editor, Structured Blocks, Diff */}
          <div className="flex items-center bg-muted rounded-lg p-0.5 ml-2 border border-border">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setViewType("editor")}
              className={cn(
                "h-6 gap-1 px-2 text-[10px] rounded-md font-bold transition-all",
                viewType === "editor"
                  ? "bg-background shadow-sm text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Code2 className="h-3 w-3" /> Monaco
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setViewType("blocks")}
              className={cn(
                "h-6 gap-1 px-2 text-[10px] rounded-md font-bold transition-all",
                viewType === "blocks"
                  ? "bg-background shadow-sm text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <FileCode className="h-3 w-3" /> Blocks
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setViewType("diff")}
              className={cn(
                "h-6 gap-1 px-2 text-[10px] rounded-md font-bold transition-all",
                viewType === "diff"
                  ? "bg-background shadow-sm text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Diff className="h-3 w-3" /> Diff
            </Button>
          </div>
        </div>

        {/* Quick action buttons & export utilities */}
        {outputBlocks && outputBlocks.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyCode}
              className="h-7 gap-1.5 px-2.5 text-[10px] bg-background border-border hover:bg-muted font-bold"
              title="Copy raw code snippet"
            >
              <Copy className="h-3 w-3 text-amber-500" />
              Copy Code
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyMarkdown}
              className="h-7 gap-1.5 px-2.5 text-[10px] bg-background border-border hover:bg-muted font-bold"
              title="Copy as formatted Markdown"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy as Markdown"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCode}
              className="h-7 gap-1.5 px-2.5 text-[10px] bg-background border-border hover:bg-muted font-bold"
              title="Export as target code file (.py, .ts, .rs, etc.)"
            >
              <FileOutput className="h-3 w-3 text-amber-500" />
              Export Code
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleShare}
              disabled={shareState === "sharing"}
              className={cn(
                "h-7 gap-1.5 px-2.5 text-[10px] bg-background border-border font-bold transition-colors",
                shareState === "shared"
                  ? "border-emerald-500/30 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/20"
                  : "hover:bg-muted"
              )}
              title="Review and create a public share link"
            >
              {shareState === "sharing" ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : shareState === "shared" ? (
                <Link className="h-3 w-3 text-emerald-600" />
              ) : (
                <Share2 className="h-3 w-3 text-amber-500" />
              )}
              {shareState === "shared" ? "Share link" : "Share"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadJson}
              className="h-7 gap-1.5 px-2.5 text-[10px] bg-background border-border hover:bg-muted font-bold"
              title="Download JSON blocks"
            >
              <Download className="h-3 w-3" />
              Download JSON
            </Button>
          </div>
        )}
      </div>

      {/* Sync Banner for Modified Explanations */}
      {hasEdits && mode === "code-to-english" && (
        <div className="bg-amber-500/5 border-b border-amber-500/10 px-4 py-2 flex items-center justify-between animate-in fade-in slide-in-from-top-1 duration-200">
          <span className="text-xs font-bold text-amber-500 dark:text-amber-500/90 flex items-center gap-1.5 pr-4">
            <Sparkles className="h-3.5 w-3.5 animate-pulse text-amber-500 shrink-0" />
            Modified explanations detected. Sync back to update code?
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
              onClick={() => setOutputBlocks(originalBlocks ? JSON.parse(JSON.stringify(originalBlocks)) : null)}
              disabled={isSyncing}
            >
              Reset Edits
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs bg-amber-500 hover:bg-amber-600 text-white gap-1.5 shadow-sm font-bold"
              onClick={handleSyncEnglishToCode}
              disabled={isSyncing}
            >
              {isSyncing ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowLeftRight className="h-3 w-3" />}
              Sync to Code
            </Button>
          </div>
        </div>
      )}

      {/* Output Body View */}
      <div className="flex-1 overflow-auto bg-transparent relative min-h-0">
        <AnimatePresence mode="wait">
          {/* Live SSE Streaming View with Real-time Metrics */}
          {isStreaming || (streamText.length > 0 && !outputBlocks) ? (
            <motion.div
              key="streaming"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className={cn(
                "p-5 m-4 rounded-xl bg-card border backdrop-blur-md shadow-lg flex flex-col h-[calc(100%-2rem)] overflow-hidden",
                rawError ? "border-destructive" : "border-border"
              )}
            >
              {/* Real-time SSE metrics header bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-border shrink-0">
                <div className="flex items-center gap-3">
                  <div className="relative flex h-4 w-4 items-center justify-center">
                    {isStreaming ? (
                      <>
                        <motion.span 
                          animate={{ rotate: 360 }} 
                          transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                          className="absolute inset-0 rounded-full border-[2px] border-emerald-500/20 border-t-emerald-500" 
                        />
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(34,197,94,0.8)]" />
                      </>
                    ) : (
                      <>
                        <motion.span 
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ type: "spring", stiffness: 300, damping: 20 }}
                          className="absolute inset-0 rounded-full border-[2px] border-emerald-500/30" 
                        />
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      </>
                    )}
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.span 
                      key={isStreaming ? (streamText.length === 0 ? "connecting" : "streaming") : "completed"}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                      transition={{ duration: 0.2 }}
                      className="text-[11px] font-bold uppercase tracking-widest text-slate-700 dark:text-slate-200"
                    >
                      {isStreaming 
                        ? (streamText.length === 0 ? "Connecting via SSE..." : "Receiving Stream (SSE)...") 
                        : "Stream Complete"}
                    </motion.span>
                  </AnimatePresence>
                </div>

                <div className="flex items-center gap-3 text-[10px] font-mono">
                  <motion.span 
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    className="flex items-center gap-1 text-muted-foreground bg-muted px-2.5 py-1 rounded-md shadow-sm border border-border"
                  >
                    <Clock className="h-3 w-3 text-amber-500" />
                    {elapsedTime}s
                  </motion.span>
                  <motion.span 
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}
                    className="flex items-center gap-1 text-muted-foreground bg-muted px-2.5 py-1 rounded-md shadow-sm border border-border"
                  >
                    <Code2 className="h-3 w-3 text-blue-400" />
                    {tokenCount} tok
                  </motion.span>
                  <motion.span 
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}
                    className="flex items-center gap-1 text-muted-foreground bg-muted px-2.5 py-1 rounded-md shadow-sm border border-border"
                  >
                    <Zap className="h-3 w-3 text-emerald-400" />
                    {throughput} t/s
                  </motion.span>
                </div>
              </div>

              {/* Progress shimmer bar when streaming */}
              <AnimatePresence>
                {isStreaming && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 4, opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden mb-3 shrink-0"
                  >
                    <motion.div 
                      className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 w-full"
                      animate={{ backgroundPosition: ["200% 0", "-200% 0"] }}
                      transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                      style={{ backgroundSize: "200% 100%" }}
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {rawError && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 text-sm text-red-700 dark:text-red-300 mb-3 p-3 bg-red-500/10 rounded-lg border border-red-500/20"
                >
                  <span>{rawError}</span>
                  {!isStreaming && (
                    <Button type="button" variant="outline" size="sm" onClick={onRetry} aria-label="Try translation again">
                      <RefreshCw aria-hidden="true" />
                      Try again
                    </Button>
                  )}
                </motion.div>
              )}

              <div
                aria-live="polite"
                aria-atomic="false"
                aria-label="Translation output"
                className="flex-1 overflow-y-auto custom-scrollbar relative"
              >
                <pre
                  className={cn(
                    "font-mono text-[13px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed p-2",
                    isStreaming ? "blinking-cursor" : ""
                  )}
                >
                  {streamText}
                </pre>
              </div>
            </motion.div>
          ) : rawError && !streamText ? (
            <motion.div
              key="error"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              role="alert"
              className="m-4 flex flex-col items-start gap-4 p-6 text-sm text-red-700 dark:text-red-300 bg-red-500/5 rounded-xl border border-red-500/30 shadow-md"
            >
              {rawError}
              <Button type="button" variant="outline" onClick={onRetry} aria-label="Try translation again">
                <RefreshCw aria-hidden="true" />
                Try again
              </Button>
            </motion.div>
          ) : outputBlocks ? (
            <motion.div
              key="output"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="h-full flex flex-col"
            >
              {/* Monaco Editor View */}
              {viewType === "editor" ? (
                <div className="h-full w-full relative min-h-[300px]">
                  <MonacoEditor
                    height="100%"
                    language={editorLanguage}
                    theme={isDark ? "vs-dark" : "light"}
                    value={editorValue}
                    options={{
                      ...monacoOptions,
                      readOnly: true,
                      domReadOnly: true,
                    }}
                  />
                  {modelUsed && (
                    <div className="absolute bottom-3 right-4 z-20">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-card-foreground bg-card/90 backdrop-blur-md px-3 py-1 rounded-full shadow-md border border-border flex items-center gap-1.5">
                        <Sparkles className="h-3 w-3 text-amber-500" />
                        Model: {modelUsed}
                      </span>
                    </div>
                  )}
                </div>
              ) : viewType === "diff" ? (
                /* Monaco Diff Editor View */
                <div className="h-full w-full p-2 flex flex-col">
                  {diffOriginalCode && (
                    <div className="mb-2 flex items-center justify-between rounded-md border border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-600 dark:text-amber-400">
                      <div className="flex items-center gap-1.5 font-medium">
                        <Diff className="h-3.5 w-3.5" />
                        <span>Showing inline diff: Original Code vs Updated Code from English edits</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDiffOriginalCode(null)}
                        className="text-[11px] font-semibold text-muted-foreground hover:text-foreground underline underline-offset-2"
                      >
                        Reset Reference
                      </button>
                    </div>
                  )}
                  <div className="flex-1 w-full overflow-hidden min-h-[300px]">
                    <DiffEditor
                      height="100%"
                      original={diffOriginalCode ?? input}
                      modified={diffOriginalCode ? input : (fullCodeText || fullEnglishText)}
                      language={monacoLang}
                      theme={isDark ? "vs-dark" : "light"}
                      options={{
                        ...monacoOptions,
                        readOnly: true,
                        renderSideBySide: true,
                        originalEditable: false,
                      }}
                    />
                  </div>
                </div>
              ) : (
                /* Structured Blocks View */
                <div
                  className="p-4 flex flex-col gap-3 overflow-y-auto custom-scrollbar"
                  style={{ overflowAnchor: "auto" }}
                >
                  {outputBlocks.map((block, idx) => {
                    const blockId = block.id || `block-${idx}`;
                    return (
                      <BlockCard
                        key={blockId}
                        blockId={blockId}
                        block={block}
                        index={idx}
                        onEditBlock={handleEditBlock}
                      />
                    );
                  })}

                  {modelUsed && (
                    <div className="mt-4 flex items-center justify-center">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground bg-muted px-3.5 py-1.5 rounded-full shadow-sm border border-border flex items-center gap-1.5">
                        <Sparkles className="h-3 w-3 text-amber-500" />
                        Generated by {modelUsed}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          ) : (
            /* Empty State */
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex h-full min-h-[350px] items-center justify-center p-6"
            >
              <div className="text-center max-w-md w-full">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 border border-emerald-500/20 shadow-lg">
                  <Code2 className="h-7 w-7 text-emerald-500" />
                </div>
                <p className="mt-4 text-sm font-bold text-foreground">Workspace Ready</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Paste code or requirements into the Monaco editor, or choose a quick-start template below:
                </p>

                <div className="mt-5 flex flex-col gap-2 text-left">
                  {[
                    {
                      title: "FastAPI Endpoint → TypeScript Fetch",
                      desc: "Converts Python route & Pydantic schema to typed TS",
                      code: `@app.get("/users/{user_id}", response_model=UserResponse)\nasync def get_user(user_id: int, db: AsyncSession = Depends(get_db)):\n    user = await db.get(User, user_id)\n    if not user:\n        raise HTTPException(status_code=404, detail="User not found")\n    return user`,
                    },
                    {
                      title: "Concurrent Task Pool",
                      desc: "Translates async gather with semaphore to Tokio",
                      code: `async def run_worker_pool(tasks: list[Coroutine], max_concurrency: int = 5):\n    semaphore = asyncio.Semaphore(max_concurrency)\n    async def sem_task(task):\n        async with semaphore:\n            return await task\n    return await asyncio.gather(*(sem_task(t) for t in tasks))`,
                    },
                    {
                      title: "Modernize SQL Subquery to CTE",
                      desc: "Optimizes nested subquery to clean CTE with index hints",
                      code: `SELECT u.id, u.email, COUNT(o.id) as order_count\nFROM users u\nLEFT JOIN orders o ON o.user_id = u.id\nWHERE u.created_at >= NOW() - INTERVAL '30 days'\nGROUP BY u.id, u.email\nHAVING COUNT(o.id) > 5;`,
                    },
                  ].map((example) => (
                    <button
                      key={example.title}
                      type="button"
                      onClick={() => {
                        setInput(example.code);
                        toast.success(`Loaded template: ${example.title}`);
                      }}
                      className="group flex flex-col items-start gap-1 p-2.5 rounded-lg border border-border bg-card/60 hover:bg-muted/80 hover:border-emerald-500/40 transition-all text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 cursor-pointer"
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="text-xs font-semibold text-foreground group-hover:text-emerald-500 transition-colors">
                          {example.title}
                        </span>
                        <Sparkles className="h-3 w-3 text-muted-foreground group-hover:text-emerald-500 transition-colors shrink-0" />
                      </div>
                      <span className="text-[11px] text-muted-foreground font-normal line-clamp-1">
                        {example.desc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {outputBlocks && outputBlocks.length > 0 && !isStreaming && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2 text-xs">
          {mode !== "code-to-english" && (
            <p className="w-full text-[10px] text-muted-foreground">
              Anuvaad checks syntax when a parser is available. A syntax check does not confirm that code runs or preserves behavior.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Rate this result">
            <span className="text-muted-foreground">Was this result useful?</span>
            {(["useful", "incorrect", "unsupported"] as const).map((rating) => (
              <Button
                key={rating}
                type="button"
                variant={feedbackRating === rating ? "secondary" : "ghost"}
                size="sm"
                aria-pressed={feedbackRating === rating}
                onClick={() => submitFeedback(rating)}
                className="h-7 px-2 text-xs capitalize"
              >
                {rating}
              </Button>
            ))}
          </div>
          <span className="text-[10px] text-muted-foreground" aria-live="polite">
            {feedbackRating
              ? "Thanks. Only result metadata is sent, and only with analytics consent."
              : "Feedback never includes your code or prompt."}
          </span>
        </div>
      )}
      <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{shareUrl ? "Public link ready" : "Create a public link?"}</DialogTitle>
            <DialogDescription>
              Anyone with this link can view the saved translation. You can make it private from History at any time.
            </DialogDescription>
          </DialogHeader>
          {!shareUrl && outputBlocks?.length ? (
            <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-3">
              <div>
                <p className="mb-1 text-xs font-semibold text-foreground">Input preview (first 80 characters)</p>
                <pre className="max-h-24 overflow-auto whitespace-pre-wrap break-words text-xs text-muted-foreground">{input.slice(0, 80)}</pre>
              </div>
              <div>
                <p className="mb-1 text-xs font-semibold text-foreground">Result preview (first 320 characters)</p>
                <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-words text-xs text-muted-foreground">
                  {(mode === "code-to-english" ? outputBlocks[0]?.english_translation : outputBlocks[0]?.code_snippet)?.slice(0, 320) || "No preview available."}
                </pre>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="translation-share-expiry" className="text-xs font-semibold text-foreground">Link expires</label>
                <select
                  id="translation-share-expiry"
                  value={shareExpiryDays}
                  onChange={(event) => setShareExpiryDays(event.target.value as typeof shareExpiryDays)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="1">After 1 day</option>
                  <option value="7">After 7 days</option>
                  <option value="30">After 30 days</option>
                  <option value="never">Never</option>
                </select>
              </div>
            </div>
          ) : null}
          {shareUrl ? (
            <div className="space-y-2">
              <input
                aria-label="Public share link"
                readOnly
                value={shareUrl}
                onFocus={(event) => event.currentTarget.select()}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <Button type="button" variant="outline" onClick={copyShareUrl} className="w-full">
                <Copy aria-hidden="true" />
                Copy link
              </Button>
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShareDialogOpen(false)} disabled={shareState === "sharing"}>
              {shareUrl ? "Close" : "Cancel"}
            </Button>
            {!shareUrl && (
              <Button type="button" onClick={makeSharePublic} disabled={shareState === "sharing"}>
                {shareState === "sharing" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Share2 aria-hidden="true" />}
                {shareState === "sharing" ? "Creating link…" : "Make public and create link"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
