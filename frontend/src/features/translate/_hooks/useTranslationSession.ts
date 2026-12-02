import { useState, useCallback } from "react";
import { toast } from "sonner";
import { mutate } from "swr";
import { track } from "@/lib/analytics";
import { parseQuotaErrorPayload, type QuotaError } from "@/components/modals/QuotaExceededModal";
import { useShallow } from "zustand/react/shallow";
import { useTranslationStore } from "../_store/useTranslationStore";

import type { Workspace } from "@/context/WorkspaceContext";
import type { AnuvaadSession } from "@/lib/supabase-types";

interface UseTranslationSessionProps {
  sourceLanguage: string;
  targetLanguage: string;
  customInstructions: string;
  activeWorkspace: Workspace | null;
  session: AnuvaadSession | null;
  repositoryName: string;
  filePath: string;
  mode: string;
  skipAppHistory?: boolean;
  onQuotaExceeded?: (error: QuotaError) => void;
  onSyncSuccess?: () => void;
}

export function useTranslationSession({
  sourceLanguage,
  targetLanguage,
  customInstructions,
  activeWorkspace,
  session,
  repositoryName,
  filePath,
  mode,
  skipAppHistory = false,
  onQuotaExceeded,
  onSyncSuccess,
}: UseTranslationSessionProps) {
  const {
    input,
    outputBlocks,
    setOutputBlocks,
    originalBlocks,
    setOriginalBlocks,
    setInput,
    setModelUsed,
    setRawError,
    sessionId,
    setDiffOriginalCode,
  } = useTranslationStore(
    useShallow((state) => ({
      input: state.input,
      outputBlocks: state.outputBlocks,
      setOutputBlocks: state.setOutputBlocks,
      originalBlocks: state.originalBlocks,
      setOriginalBlocks: state.setOriginalBlocks,
      setInput: state.setInput,
      setModelUsed: state.setModelUsed,
      setRawError: state.setRawError,
      sessionId: state.sessionId,
      setDiffOriginalCode: state.setDiffOriginalCode,
    }))
  );

  const [isSyncing, setIsSyncing] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleSyncEnglishToCode = async () => {
    if (!outputBlocks || !outputBlocks.length || isSyncing) return;
    setIsSyncing(true);
    setRawError("");
    
    try {
      // Use relative /api/... path — routed through Next.js proxy (next.config.ts rewrites).
      const payload: Record<string, any> = {
        blocks: outputBlocks.map(b => ({
          id: b.id,
          code_snippet: b.code_snippet,
          english_translation: b.english_translation
        })),
        language: sourceLanguage,
        custom_instructions: customInstructions.trim() || null
      };

      if (session?.access_token) {
        payload.access_token = session.access_token;
      }
      if (activeWorkspace) {
        payload.workspace_id = activeWorkspace.id;
      }
      if (sessionId) payload.session_id = sessionId;
      if (repositoryName) payload.repository_name = repositoryName;
      if (filePath) payload.file_path = filePath;

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }
      if (skipAppHistory) headers["X-Anuvaad-Privacy-Mode"] = "ephemeral";

      const res = await fetch(`/api/sync-english-to-code`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        if (res.status === 429) {
          const retryAfterHeader = res.headers.get("Retry-After");
          const errData = await res.json().catch(() => null);
          const quotaErr = parseQuotaErrorPayload(errData, retryAfterHeader);
          onQuotaExceeded?.(quotaErr);
          return;
        }
        const err = await res.json().catch(() => null);
        throw new Error(err?.detail || `HTTP ${res.status}`);
      }

      const data = await res.json();
      if (data.status === "success" && data.updated_code) {
        setDiffOriginalCode(input);
        setInput(data.updated_code);
        setOutputBlocks(data.blocks);
        // setOutputBlocks normalizes blocks and adds parser line ranges. Keep
        // the edit baseline identical to that normalized store value so the
        // sync banner clears after a successful regeneration.
        const normalizedBlocks = useTranslationStore.getState().outputBlocks;
        setOriginalBlocks(normalizedBlocks ? JSON.parse(JSON.stringify(normalizedBlocks)) : null);
        if (data.model_used) {
          setModelUsed(data.model_used);
        }

        // Use relative /api/... paths — routed through Next.js proxy (next.config.ts rewrites).
        if (session?.access_token) {
          mutate(['/api/stats', session.access_token]);
          if (!skipAppHistory) mutate(['/api/history?limit=5', session.access_token]);
          mutate(['/api/check-credits', session.access_token]);
        }

        toast.success("Synchronized successfully! Reviewing changes in diff mode.");
        onSyncSuccess?.();
      } else {
        throw new Error("No updated code returned from engine.");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Sync failed";
      setRawError(`Error: ${message}`);
      toast.error(message);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCopyMarkdown = useCallback(() => {
    if (!outputBlocks) return;
    let content = "";
    
    if (mode === "code-to-english") {
      content = outputBlocks.map((b, i) => `## Block ${i + 1}\n\n### Code\n\`\`\`${sourceLanguage}\n${b.code_snippet}\n\`\`\`\n\n### Explanation\n${b.english_translation}\n`).join("\n---\n\n");
    } else {
      content = outputBlocks.map((b, i) => `## Block ${i + 1}\n\n\`\`\`${targetLanguage}\n${b.code_snippet}\n\`\`\`\n\n**Note**: ${b.english_translation}\n`).join("\n---\n\n");
    }
    
    navigator.clipboard.writeText(content);
    track("translation_action", { action: "copy_markdown", mode, source_language: sourceLanguage, target_language: targetLanguage });
    setCopied(true);
    toast.success("Copied Markdown to clipboard");
    setTimeout(() => setCopied(false), 2000);
  }, [outputBlocks, mode, sourceLanguage, targetLanguage]);

  const handleCopyCode = useCallback(() => {
    if (!outputBlocks || !outputBlocks.length) return;
    const pureCode = outputBlocks.map((b) => b.code_snippet).join("\n\n");
    navigator.clipboard.writeText(pureCode);
    track("translation_action", { action: "copy_code", target_language: targetLanguage });
    toast.success("Copied code to clipboard");
  }, [outputBlocks, targetLanguage]);

  const handleExportCode = useCallback(() => {
    if (!outputBlocks || !outputBlocks.length) return;
    const pureCode = outputBlocks.map((b) => b.code_snippet).join("\n\n");
    const extMap: Record<string, string> = {
      python: "py",
      typescript: "ts",
      javascript: "js",
      cpp: "cpp",
      c: "c",
      csharp: "cs",
      go: "go",
      rust: "rs",
      java: "java",
      ruby: "rb",
      php: "php",
      swift: "swift",
      kotlin: "kt",
      dart: "dart",
      sql: "sql",
      html: "html",
      css: "css",
      json: "json",
      yaml: "yaml",
      bash: "sh",
      powershell: "ps1",
      lua: "lua",
      r: "r",
      scala: "scala",
      haskell: "hs",
      elixir: "ex",
      clojure: "clj",
      markdown: "md",
    };
    const ext = extMap[targetLanguage?.toLowerCase()] || "txt";
    const filename = `translated_code.${ext}`;
    const blob = new Blob([pureCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    track("translation_action", { action: "export_code", target_language: targetLanguage });
    toast.success(`Exported ${filename}`);
  }, [outputBlocks, targetLanguage]);

  const handleDownloadJson = useCallback(() => {
    if (!outputBlocks) return;
    const blob = new Blob([JSON.stringify(outputBlocks, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `anuvaad-blocks.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [outputBlocks]);

  const hasEdits = !!(originalBlocks && outputBlocks && JSON.stringify(originalBlocks) !== JSON.stringify(outputBlocks));

  return {
    isSyncing,
    copied,
    hasEdits,
    handleSyncEnglishToCode,
    handleCopyMarkdown,
    handleCopyCode,
    handleExportCode,
    handleDownloadJson,
  };
}
