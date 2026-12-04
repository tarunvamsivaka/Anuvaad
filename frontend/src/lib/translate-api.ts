export type ToneMode = "simple" | "student" | "example";

export interface TranslateBlock {
  id: string;
  code_snippet: string;
  english_translation: string;
}

export function detectCodeLanguage(code: string): string {
  const sample = code.trim();
  if (!sample) return "python";
  if (/<(!DOCTYPE|html|div|span|p|button|script|style)\b/i.test(sample)) return "html";
  if (/#include\s*<(iostream|vector|string|algorithm|bits\/stdc\+\+\.h)>|\bstd::|\bcout\s*<<|\bcin\s*>>/.test(sample)) {
    return "cpp";
  }
  if (/#include\s*<(stdio|stdlib|string|math|ctype)\.h>|\bprintf\s*\(|\bscanf\s*\(|\bint\s+main\s*\(/.test(sample)) {
    return "c";
  }
  if (/\b(import\s+java\.|public\s+class|class\s+\w+\s*\{|System\.out\.println|static\s+void\s+main)\b/.test(sample)) return "java";
  if (/\b(def |import |elif |lambda |None\b|True\b|False\b)/.test(sample)) {
    if (/\bimport\s+(Foundation|SwiftUI|UIKit)\b/.test(sample)) return "swift";
    if (/\bdef\s+\w+[\s\S]*\bend\b/.test(sample)) return "ruby";
    return "python";
  }
  if (/(?:^|[^\w])print\s*\(/.test(sample)) {
    return "python";
  }
  if (/\b(function |const |let |var |=>|console\.log|document\.|async\s+function)\b/.test(sample)) {
    if (/:\s*(string|number|boolean|Record<|interface\s+|type\s+)/.test(sample)) return "typescript";
    return "javascript";
  }
  if (/\b(fn\s+main|let\s+mut|println!\()\b/.test(sample)) return "rust";
  if (/\b(package\s+main|func\s+main|fmt\.Println)\b/.test(sample)) return "go";
  if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE\s+TABLE)\b/im.test(sample)) return "sql";
  if (/^#!\/bin\/(ba)?sh/m.test(sample)) return "bash";
  if (/<\?php|\$[a-zA-Z_]\w*\s*=/.test(sample)) return "php";
  if (/\b(using\s+System;|Console\.WriteLine)\b|\bnamespace\s+[\w.]+\s*\{/.test(sample)) return "csharp";
  if (/\bputs\b|\bdef\s+\w+[\s\S]*\bend\b|\.each\s+do\s*\|/.test(sample)) return "ruby";
  if (/\becho\s+["'$]|\bfi\b|\bdone\b/.test(sample)) return "bash";
  if (/\bfunc\s+\w+.*->|\blet\s+\w+:\s*String/.test(sample)) return "swift";
  if (/\bfun\s+main\s*\(|\bval\s+\w+\s*=|\bprintln\(/.test(sample)) return "kotlin";
  if (/^\s*[.#]?[\w-]+\s*\{[^}]*:\s*[^;]+;/m.test(sample)) return "css";
  if (/^\s*[\[{]/.test(sample) && /"[^"]+"\s*:/.test(sample)) return "json";
  return "python";
}

function buildHeaders(accessToken?: string | null, cloudConsent = false): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (cloudConsent) {
    headers["X-Anuvaad-Cloud-Consent"] = "true";
  }
  if (accessToken) {
    headers["Authorization"] = `Bearer ${accessToken}`;
  }
  return headers;
}

export interface ExplainCodeResult {
  plain_english: string;
  blocks: TranslateBlock[];
  model_used?: string;
  history_queued?: boolean;
}

const SESSION_CACHE_MAX_ENTRIES = 30;
const explainSessionCache = new Map<string, ExplainCodeResult>();

export function clearTranslateSessionCache(): void {
  explainSessionCache.clear();
}

function extractApiErrorMessage(err: unknown, fallback: string): string {
  const detail = (err as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const msgs = detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object" && "msg" in item) {
          return String((item as { msg: unknown }).msg);
        }
        return "";
      })
      .filter(Boolean);
    if (msgs.length > 0) return msgs.join("; ");
  }
  if (detail && typeof detail === "object" && "detail" in detail) {
    const nested = (detail as { detail?: unknown }).detail;
    if (typeof nested === "string" && nested.trim()) return nested;
  }
  return fallback;
}

export async function explainCodeToEnglish(params: {
  rawCode: string;
  language: string;
  tone: ToneMode;
  accessToken?: string | null;
}): Promise<ExplainCodeResult> {
  const authScope = params.accessToken ? "auth" : "anon";
  const cacheKey = `${authScope}:${params.language}:${params.tone}:${params.rawCode.trim()}`;
  const cached = explainSessionCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    explainSessionCache.delete(cacheKey);
    explainSessionCache.set(cacheKey, cached);
    return cached;
  }

  const res = await fetch("/api/v1/translate/code-to-english", {
    method: "POST",
    headers: buildHeaders(params.accessToken, true),
    body: JSON.stringify({
      raw_code: params.rawCode,
      language: params.language,
      tone: params.tone,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      extractApiErrorMessage(err, "Could not explain this code right now. Please try again.")
    );
  }

  const data: ExplainCodeResult = await res.json();
  if (explainSessionCache.size >= SESSION_CACHE_MAX_ENTRIES) {
    const oldestKey = explainSessionCache.keys().next().value;
    if (oldestKey !== undefined) {
      explainSessionCache.delete(oldestKey);
    }
  }
  explainSessionCache.set(cacheKey, data);
  return data;
}

export async function syncEnglishToCode(params: {
  originalCode: string;
  updatedEnglish: string;
  language: string;
  tone: ToneMode;
  accessToken?: string | null;
}): Promise<{ updated_code: string; blocks: TranslateBlock[]; model_used?: string }> {
  const res = await fetch("/api/v1/translate/sync", {
    method: "POST",
    headers: buildHeaders(params.accessToken, true),
    body: JSON.stringify({
      original_code: params.originalCode,
      updated_english: params.updatedEnglish,
      language: params.language,
      tone: params.tone,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      extractApiErrorMessage(err, "Could not update the code right now. Please try again.")
    );
  }

  return res.json();
}
