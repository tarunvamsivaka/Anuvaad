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
  if (/\b(def |import |elif |lambda |None\b|True\b|False\b)/.test(sample) || /(?:^|[^\w])print\s*\(/.test(sample)) {
    return "python";
  }
  if (/\b(function |const |let |var |=>|console\.log|document\.|async\s+function)\b/.test(sample)) {
    if (/:\s*(string|number|boolean|Record<|interface\s+|type\s+)/.test(sample)) return "typescript";
    return "javascript";
  }
  if (/\b(public\s+class|System\.out\.println|static\s+void\s+main)\b/.test(sample)) return "java";
  if (/\b(fn\s+main|let\s+mut|println!\()\b/.test(sample)) return "rust";
  if (/\b(package\s+main|func\s+main|fmt\.Println)\b/.test(sample)) return "go";
  if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE\s+TABLE)\b/im.test(sample)) return "sql";
  return "python";
}

function buildHeaders(accessToken?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Anuvaad-Cloud-Consent": "true",
  };
  if (accessToken) {
    headers["Authorization"] = `Bearer ${accessToken}`;
  }
  return headers;
}

export async function explainCodeToEnglish(params: {
  rawCode: string;
  language: string;
  tone: ToneMode;
  accessToken?: string | null;
}): Promise<{ plain_english: string; blocks: TranslateBlock[]; model_used?: string }> {
  const res = await fetch("/api/v1/translate/code-to-english", {
    method: "POST",
    headers: buildHeaders(params.accessToken),
    body: JSON.stringify({
      raw_code: params.rawCode,
      language: params.language,
      tone: params.tone,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const message =
      typeof err?.detail === "string"
        ? err.detail
        : err?.detail?.detail || "Could not explain this code right now. Please try again.";
    throw new Error(message);
  }

  return res.json();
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
    headers: buildHeaders(params.accessToken),
    body: JSON.stringify({
      original_code: params.originalCode,
      updated_english: params.updatedEnglish,
      language: params.language,
      tone: params.tone,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const message =
      typeof err?.detail === "string"
        ? err.detail
        : err?.detail?.detail || "Could not update the code right now. Please try again.";
    throw new Error(message);
  }

  return res.json();
}
