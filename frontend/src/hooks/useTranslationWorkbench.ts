"use client";

import { useState, useEffect, useCallback } from "react";
import {
  detectCodeLanguage,
  explainCodeToEnglish,
  syncEnglishToCode,
  type ExplainCodeResult,
  type TranslateBlock,
} from "@/lib/translate-api";

export type WorkbenchAction = "explain" | "sync" | "example";

export interface WorkbenchNotice {
  message: string;
  action: WorkbenchAction;
}

export interface UseTranslationWorkbenchOptions {
  initialCode?: string;
  initialEnglish?: string;
  initialTone?: "simple" | "student";
  accessToken?: string | null;
  isAuthenticated?: boolean;
  onExplainSuccess?: (res: ExplainCodeResult) => void;
  onSyncSuccess?: (res: { updated_code: string; blocks: TranslateBlock[]; model_used?: string }) => void;
}

export function useTranslationWorkbench(options: UseTranslationWorkbenchOptions = {}) {
  const {
    initialCode = "",
    initialEnglish = "",
    initialTone = "simple",
    accessToken,
    isAuthenticated = false,
    onExplainSuccess,
    onSyncSuccess,
  } = options;

  const [code, setCode] = useState<string>(initialCode);
  const [english, setEnglish] = useState<string>(initialEnglish);
  const [language, setLanguage] = useState<string>("auto");
  const [tone, setTone] = useState<"simple" | "student">(initialTone);
  const [blocks, setBlocks] = useState<TranslateBlock[]>([]);
  const [loadingExplain, setLoadingExplain] = useState(false);
  const [loadingSync, setLoadingSync] = useState(false);
  const [errorNotice, setErrorNotice] = useState<WorkbenchNotice | null>(null);
  const [statusNotice, setStatusNotice] = useState<"idle" | "saved">("idle");
  const [flashCode, setFlashCode] = useState(false);
  const [flashEnglish, setFlashEnglish] = useState(false);
  const [copiedPane, setCopiedPane] = useState<"code" | "english" | null>(null);

  const hasManuallyPickedLanguage = language !== "auto";
  const detectedLanguage = detectCodeLanguage(code);
  const effectiveLanguage = hasManuallyPickedLanguage ? language : detectedLanguage;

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

  const handleCodeChange = useCallback((nextCode: string) => {
    setCode(nextCode);
  }, []);

  const handleLanguageChange = useCallback((nextLanguage: string) => {
    setLanguage(nextLanguage);
  }, []);

  const handleExplain = useCallback(async () => {
    if (!code.trim()) {
      setErrorNotice({ message: "Paste some code first so I can explain it.", action: "explain" });
      return null;
    }
    setErrorNotice(null);
    setLoadingExplain(true);
    try {
      const res = await explainCodeToEnglish({
        rawCode: code,
        language: effectiveLanguage,
        tone,
        accessToken,
      });
      setEnglish(res.plain_english);
      setBlocks(Array.isArray(res.blocks) ? res.blocks : []);
      setFlashEnglish(true);
      if (isAuthenticated && accessToken) {
        setStatusNotice(res.history_queued !== false ? "saved" : "idle");
      }
      onExplainSuccess?.(res);
      return res;
    } catch (err) {
      setErrorNotice({
        message: err instanceof Error ? err.message : "Could not explain this code right now.",
        action: "explain",
      });
      return null;
    } finally {
      setLoadingExplain(false);
    }
  }, [code, effectiveLanguage, tone, accessToken, isAuthenticated, onExplainSuccess]);

  const handleSync = useCallback(
    async (syncOpts?: {
      overrideEnglish?: string;
      emptyMessage?: string;
      onBeforeCodeUpdate?: (previousCode: string) => void;
    }) => {
      const targetEnglish =
        typeof syncOpts?.overrideEnglish === "string" ? syncOpts.overrideEnglish : english;
      if (!targetEnglish.trim()) {
        setErrorNotice({
          message: syncOpts?.emptyMessage ?? "Write or edit the plain English first.",
          action: "sync",
        });
        return null;
      }
      if (typeof syncOpts?.overrideEnglish === "string") {
        setEnglish(syncOpts.overrideEnglish);
        setFlashEnglish(true);
      }
      setErrorNotice(null);
      setLoadingSync(true);
      try {
        const res = await syncEnglishToCode({
          originalCode: code || "# empty",
          updatedEnglish: targetEnglish,
          language: effectiveLanguage,
          tone,
          accessToken,
        });
        syncOpts?.onBeforeCodeUpdate?.(code);
        setCode(res.updated_code);
        if (Array.isArray(res.blocks) && res.blocks.length > 0) {
          setBlocks(res.blocks);
        }
        setFlashCode(true);
        if (isAuthenticated && accessToken) {
          setStatusNotice("saved");
        }
        onSyncSuccess?.(res);
        return res;
      } catch (err) {
        setErrorNotice({
          message: err instanceof Error ? err.message : "Could not update the code right now.",
          action: "sync",
        });
        return null;
      } finally {
        setLoadingSync(false);
      }
    },
    [code, english, effectiveLanguage, tone, accessToken, isAuthenticated, onSyncSuccess]
  );

  const handleResetBlank = useCallback(() => {
    setCode("");
    setEnglish("");
    setBlocks([]);
    setLanguage("auto");
    setStatusNotice("idle");
    setErrorNotice(null);
  }, []);

  const handleCopy = useCallback(async (which: "code" | "english", value: string) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopiedPane(which);
    setTimeout(() => setCopiedPane(null), 1600);
  }, []);

  return {
    code,
    setCode,
    english,
    setEnglish,
    language,
    setLanguage,
    hasManuallyPickedLanguage,
    detectedLanguage,
    effectiveLanguage,
    tone,
    setTone,
    blocks,
    setBlocks,
    loadingExplain,
    loadingSync,
    errorNotice,
    setErrorNotice,
    statusNotice,
    setStatusNotice,
    flashCode,
    setFlashCode,
    flashEnglish,
    setFlashEnglish,
    copiedPane,
    handleCodeChange,
    handleLanguageChange,
    handleExplain,
    handleSync,
    handleResetBlank,
    handleCopy,
  };
}
