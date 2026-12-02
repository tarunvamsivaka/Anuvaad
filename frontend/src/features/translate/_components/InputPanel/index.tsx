import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, RotateCcw, Sparkles, X, FileCode, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { FileDropZone } from "./FileDropZone";
import { AstToolbar } from "./AstToolbar";
import { languages } from "../../_constants/languages";
import { MonacoSkeleton } from "@/components/ui/monaco-skeleton";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { useTranslationStore } from "../../_store/useTranslationStore";
import { detectLanguage } from "../../_hooks/useLanguageDetection";

import type { DropzoneRootProps, DropzoneInputProps } from "react-dropzone";

const Editor = dynamic(() => import("@monaco-editor/react").then((mod) => mod.Editor), {
  ssr: false,
  loading: () => <MonacoSkeleton lines={16} />,
});

const GithubIcon = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
    <path d="M9 18c-4.51 2-5-2-7-2" />
  </svg>
);

interface InputPanelProps {
  mode: string;
  uploadedFile: { name: string; size: number } | null;
  handleClearFile: () => void;
  gistSource: { username: string; filename: string } | null;
  setGistSource: (source: { username: string; filename: string } | null) => void;
  handleTranslate: () => void;
  saveRunToHistory: boolean;
  setSaveRunToHistory: (value: boolean) => void;
  isSignedIn: boolean;
  handleClear: () => void;
  sourceLanguage: string;
  setSourceLanguage: (lang: string) => void;
  isDark: boolean;
  monacoOptions: Record<string, unknown>;
  isTypingManually: boolean;
  setIsTypingManually: (val: boolean) => void;
  getRootProps: <T extends DropzoneRootProps>(props?: T) => T;
  getInputProps: <T extends DropzoneInputProps>(props?: T) => T;
  isDragActive: boolean;
  showGistInput: boolean;
  setShowGistInput: (val: boolean) => void;
  gistUrl: string;
  setGistUrl: (val: string) => void;
  gistLoading: boolean;
  handleGistImport: () => void;
  fileList: {name: string; path: string; type: string}[] | null;
  repoInfo: {username: string; repo: string} | null;
  handleSelectFile: (path: string) => void;
  setFileList: (list: {name: string; path: string; type: string}[] | null) => void;
}

export function InputPanel({
  mode,
  uploadedFile,
  handleClearFile,
  gistSource,
  setGistSource,
  handleTranslate,
  saveRunToHistory,
  setSaveRunToHistory,
  isSignedIn,
  handleClear,
  sourceLanguage,
  setSourceLanguage,
  isDark,
  monacoOptions,
  isTypingManually,
  setIsTypingManually,
  getRootProps,
  getInputProps,
  isDragActive,
  showGistInput,
  setShowGistInput,
  gistUrl,
  setGistUrl,
  gistLoading,
  handleGistImport,
  fileList,
  repoInfo,
  handleSelectFile,
  setFileList,
}: InputPanelProps) {
  const { input, setInput, isStreaming, detectedLang, setDetectedLang, outputBlocks, activeHoveredBlockId } = useTranslationStore(
    useShallow((state) => ({
      input: state.input,
      setInput: state.setInput,
      isStreaming: state.isStreaming,
      detectedLang: state.detectedLang,
      setDetectedLang: state.setDetectedLang,
      outputBlocks: state.outputBlocks,
      activeHoveredBlockId: state.activeHoveredBlockId,
    }))
  );
  const hasOutputBlocks = !!outputBlocks && outputBlocks.length > 0;
  const primaryActionLabel = mode === "code-to-english"
    ? "Explain code"
    : mode === "english-to-code"
      ? "Generate code"
      : "Translate code";
  const decorationsRef = useRef<string[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const editor = (window as unknown as Record<string, any>).__monacoEditor;
    if (!editor || typeof editor.deltaDecorations !== "function") return;

    if (!activeHoveredBlockId || !outputBlocks) {
      decorationsRef.current = editor.deltaDecorations(decorationsRef.current, []);
      return;
    }

    const targetBlock = outputBlocks.find((b) => b.id === activeHoveredBlockId);
    if (!targetBlock || targetBlock.startLine === undefined || targetBlock.endLine === undefined) {
      decorationsRef.current = editor.deltaDecorations(decorationsRef.current, []);
      return;
    }

    decorationsRef.current = editor.deltaDecorations(decorationsRef.current, [
      {
        range: {
          startLineNumber: targetBlock.startLine,
          startColumn: 1,
          endLineNumber: targetBlock.endLine,
          endColumn: 1000,
        },
        options: {
          isWholeLine: true,
          className: "bg-amber-500/15 border-l-2 border-amber-500",
        },
      },
    ]);

    if (typeof editor.revealLineInCenterIfOutsideViewport === "function") {
      editor.revealLineInCenterIfOutsideViewport(targetBlock.startLine);
    }
  }, [activeHoveredBlockId, outputBlocks]);

  useEffect(() => {
    if (isStreaming || !input) return;
    const timeout = setTimeout(() => {
      const detected = detectLanguage(input);
      if (detected && detected !== sourceLanguage) {
        setDetectedLang(detected);
      } else {
        setDetectedLang(null);
      }
    }, 1000);
    return () => clearTimeout(timeout);
  }, [input, isStreaming, sourceLanguage, setDetectedLang]);

  return (
    <div className="flex flex-col h-full overflow-hidden relative">
      <div className="flex items-center justify-between border-b border-border bg-transparent px-4 py-3">
        <div className="flex items-center gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {mode === "english-to-code" ? "Requirements (English)" : "Source Code"}
          </p>
          {uploadedFile && (
            <Badge variant="secondary" className="gap-1.5 text-[10px] font-bold border border-slate-200 dark:border-amber-500/10">
              <FileCode className="h-3 w-3 text-amber-500" />
              {uploadedFile.name}
              <button aria-label="Remove file" onClick={handleClearFile} className="ml-1 rounded-full hover:bg-muted p-0.5">
                <X className="h-2.5 w-2.5" />
              </button>
            </Badge>
          )}
          {gistSource && (
            <Badge variant="secondary" className="gap-1.5 text-[10px] font-bold border border-[#24292e]/20 dark:border-white/10 bg-surface-high/5 text-text-on-brand dark:bg-white/5 dark:text-white">
              <GithubIcon className="h-3 w-3 text-amber-500" />
              github.com/{gistSource.username} — {gistSource.filename}
              <button aria-label="Remove GitHub source" onClick={() => { setGistSource(null); handleClearFile(); }} className="ml-1 rounded-full hover:bg-muted p-0.5">
                <X className="h-2.5 w-2.5" />
              </button>
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2.5">
          {mode !== "english-to-code" && <AstToolbar sourceLanguage={sourceLanguage} />}
          <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">{input.length.toLocaleString()} chars</span>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Clear"
            onClick={handleClear}
            className="h-8 w-8 p-0 rounded-full hover:bg-slate-100 dark:hover:bg-white/5 flex items-center justify-center focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <RotateCcw className="h-3.5 w-3.5 text-slate-400 hover:text-foreground transition-colors" />
          </Button>
          <Button onClick={handleTranslate} disabled={!input.trim() && !isStreaming} 
            aria-label={isStreaming ? "Stop processing" : `${primaryActionLabel} (⌘ + Enter)`}
            title={isStreaming ? "Stop processing" : `${primaryActionLabel} (⌘ + Enter)`}
            size="sm"
            className={cn(
              "gap-1.5 shadow-sm transition-all text-white h-8 px-3 text-xs font-bold cursor-pointer rounded-md focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2",
              isStreaming ? "bg-destructive hover:bg-destructive/90" : "bg-emerald-600 hover:bg-emerald-500"
            )}>
            {isStreaming ? (
              <><X className="h-3.5 w-3.5" /> Stop</>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" /> {primaryActionLabel}
                <kbd className="hidden sm:inline-flex items-center text-[9px] font-mono px-1 py-0.2 rounded bg-black/25 text-emerald-100 font-semibold ml-0.5">⌘↵</kbd>
              </>
            )}
          </Button>
        </div>
      </div>
      
      {mode === "english-to-code" ? (
        <textarea 
          aria-label="Input editor"
          title="Input editor"
          value={input} onChange={(e) => setInput(e.target.value)}
          placeholder="Describe the functionality you need. Be as detailed as possible..."
          className="flex-1 resize-none border-0 bg-transparent p-6 font-sans text-sm leading-relaxed focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 min-h-0"
          onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") handleTranslate(); }}
        />
      ) : (
        <div className="flex-1 relative min-h-[300px]">
          <Editor
            height="100%"
            language={languages.find(l => l.value === sourceLanguage)?.monacoId || sourceLanguage}
            theme={isDark ? "vs-dark" : "light"}
            value={input}
            onChange={(val) => setInput(val || "")}
            onMount={(editor) => {
              if (typeof window !== "undefined") {
                (window as unknown as Record<string, unknown>).__monacoEditor = editor;
              }
            }}
            options={monacoOptions}
          />
          
          {detectedLang && (
            <div className="absolute bottom-3 right-3 z-30 animate-in fade-in slide-in-from-bottom-2 duration-300">
              <Button 
                size="sm" 
                onClick={() => {
                  setSourceLanguage(detectedLang);
                  setDetectedLang(null);
                  toast.success(`Language switched to ${languages.find(l => l.value === detectedLang)?.label}!`);
                }}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs gap-1.5 shadow-lg border border-emerald-500/20 px-4 h-8 rounded-full focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <Sparkles className="h-3.5 w-3.5 animate-pulse text-emerald-200" />
                Switch to {languages.find(l => l.value === detectedLang)?.label}?
              </Button>
            </div>
          )}
          {!input && !isTypingManually && !fileList && (
            <FileDropZone
              getRootProps={getRootProps}
              getInputProps={getInputProps}
              isDragActive={isDragActive}
              setIsTypingManually={setIsTypingManually}
              setInput={setInput}
              setSourceLanguage={setSourceLanguage}
            />
          )}

          {!input && fileList && (
            <div className="absolute inset-0 z-40 bg-white/95 dark:bg-[#0c1222]/95 backdrop-blur-sm p-6 flex flex-col items-center justify-center animate-in fade-in duration-300">
              <div className="w-full max-w-lg bg-white dark:bg-surface-charcoal border border-slate-200 dark:border-white/10 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[80%]">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/20">
                  <div className="flex items-center gap-2">
                    <GithubIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    <h3 className="font-bold text-sm text-slate-800 dark:text-slate-200">
                      {repoInfo?.username}/{repoInfo?.repo}
                    </h3>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setFileList(null)} className="h-7 w-7 p-0 rounded-full hover:bg-slate-200 dark:hover:bg-white/10">
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <div className="p-2 overflow-y-auto flex-1 custom-scrollbar">
                  {fileList.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">No files or folders found.</div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {/* Render directories first */}
                      {fileList.filter(f => f.type === "dir").map((dir) => (
                        <button
                          key={dir.path}
                          onClick={async () => {
                            // Update fileList to the contents of this directory
                            try {
                              // Use relative /api/... path — routed through Next.js proxy (next.config.ts rewrites).
                              const res = await fetch(`/api/import-gist?url=${encodeURIComponent(gistUrl.trim())}&file_path=${encodeURIComponent(dir.path)}`);
                              if (res.ok) {
                                const data = await res.json();
                                if (data.type === "directory") {
                                  setFileList(data.files);
                                }
                              }
                            } catch (err) {
                              console.error(err);
                            }
                          }}
                          disabled={gistLoading}
                          className="flex items-center gap-3 w-full text-left px-3 py-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 transition-colors group disabled:opacity-50"
                        >
                          <svg className="h-4 w-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 transition-colors" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>
                          <span className="text-sm font-medium text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white truncate flex-1">
                            {dir.name}
                          </span>
                        </button>
                      ))}
                      {/* Render files */}
                      {fileList.filter(f => f.type === "file").map((file) => (
                        <button
                          key={file.path}
                          onClick={() => handleSelectFile(file.path)}
                          disabled={gistLoading}
                          className="flex items-center gap-3 w-full text-left px-3 py-2.5 rounded-lg hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-400 transition-colors group disabled:opacity-50"
                        >
                          <FileCode className="h-4 w-4 text-slate-400 group-hover:text-amber-500 transition-colors" />
                          <span className="text-sm font-medium text-slate-700 dark:text-slate-300 group-hover:text-amber-600 dark:group-hover:text-amber-400 truncate flex-1">
                            {file.name}
                          </span>
                          <ArrowRight className="h-4 w-4 opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 transition-all text-amber-500" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {!input && mode !== "english-to-code" && !fileList && (
            <div className="absolute bottom-4 left-0 right-0 z-20 flex justify-center">
              {showGistInput ? (
                <div className="flex items-center gap-2 bg-white dark:bg-surface-charcoal border border-slate-200 dark:border-amber-500/20 rounded-lg px-3 py-2 shadow-lg w-[90%] max-w-md animate-in fade-in slide-in-from-bottom-2 duration-200">
                  <GithubIcon className="h-4 w-4 text-slate-400 dark:text-slate-600 shrink-0" />
                  <input
                    type="url"
                    value={gistUrl}
                    onChange={(e) => setGistUrl(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") handleGistImport(); }}
                    placeholder="https://gist.github.com/username/abc123"
                    className="flex-1 bg-transparent border-none text-sm focus:outline-none placeholder:text-slate-400 dark:placeholder:text-slate-600"
                    autoFocus
                    disabled={gistLoading}
                  />
                  {gistLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
                  ) : (
                    <>
                      <Button variant="ghost" size="sm" aria-label="Import Gist" className="h-7 w-7 p-0" onClick={handleGistImport} disabled={!gistUrl.trim()}>
                        <ArrowRight className="h-3.5 w-3.5 text-amber-500" />
                      </Button>
                      <Button variant="ghost" size="sm" aria-label="Cancel Gist import" className="h-7 w-7 p-0" onClick={() => { setShowGistInput(false); setGistUrl(""); }}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowGistInput(true)}
                  className="gap-2 bg-white dark:bg-surface-charcoal border border-slate-200 dark:border-amber-500/10 hover:bg-slate-50 dark:hover:bg-amber-900/10 shadow-sm text-xs font-bold"
                >
                  <GithubIcon className="h-3.5 w-3.5 text-amber-500" />
                  Import Gist
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      
      <div className="border-t border-border bg-transparent px-4 py-2.5 flex flex-wrap justify-between items-center gap-3 text-[10px] text-muted-foreground font-medium">
        <div className="flex gap-4">
          <span><kbd className="px-1 py-0.5 bg-slate-100 dark:bg-surface-high rounded border border-slate-200 dark:border-amber-500/20 text-[9px] font-mono">Ctrl</kbd> + <kbd className="px-1 py-0.5 bg-slate-100 dark:bg-surface-high rounded border border-slate-200 dark:border-amber-500/20 text-[9px] font-mono">Alt</kbd> + <kbd className="px-1 py-0.5 bg-slate-100 dark:bg-surface-high rounded border border-slate-200 dark:border-amber-500/20 text-[9px] font-mono">C</kbd> Clear</span>
          {hasOutputBlocks && (
            <span><kbd className="px-1 py-0.5 bg-slate-100 dark:bg-surface-high rounded border border-slate-200 dark:border-amber-500/20 text-[9px] font-mono">Ctrl</kbd> + <kbd className="px-1 py-0.5 bg-slate-100 dark:bg-surface-high rounded border border-slate-200 dark:border-amber-500/20 text-[9px] font-mono">Shift</kbd> + <kbd className="px-1 py-0.5 bg-slate-100 dark:bg-surface-high rounded border border-slate-200 dark:border-amber-500/20 text-[9px] font-mono">C</kbd> Copy Markdown</span>
          )}
        </div>
        <label className="flex items-start gap-2 max-w-[28rem] cursor-pointer">
          <input
            type="checkbox"
            checked={isSignedIn && saveRunToHistory}
            onChange={(event) => setSaveRunToHistory(event.target.checked)}
            disabled={isStreaming || !isSignedIn}
            className="mt-0.5 accent-amber-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
          />
          <span>
            <span className="block text-foreground">Save runs to my Anuvaad history and translation cache</span>
            <span className="block font-normal">
              {isSignedIn
                ? "While checked, new runs are saved by Anuvaad. The AI provider still processes your request; provider, hosting, and diagnostic logs are separate."
                : "Sign in to save runs. Your request is still sent to the selected AI provider."}
            </span>
          </span>
        </label>
        <span>Press <kbd className="px-1 py-0.5 bg-slate-100 dark:bg-surface-high rounded border border-slate-200 dark:border-amber-500/20 text-[9px] font-mono">Ctrl/⌘</kbd> + <kbd className="px-1 py-0.5 bg-slate-100 dark:bg-surface-high rounded border border-slate-200 dark:border-amber-500/20 text-[9px] font-mono">Enter</kbd></span>
      </div>
    </div>
  );
}
