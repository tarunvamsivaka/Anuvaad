"use client";

export const LANGUAGE_OPTIONS = [
  { value: "python", label: "Python" },
  { value: "c", label: "C" },
  { value: "cpp", label: "C++" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "java", label: "Java" },
  { value: "html", label: "HTML" },
  { value: "sql", label: "SQL" },
] as const;

interface LanguageSelectPillProps {
  value: string;
  detectedLanguage: string;
  onChange: (value: string) => void;
}

export function LanguageSelectPill({
  value,
  detectedLanguage,
  onChange,
}: LanguageSelectPillProps) {
  return (
    <select
      aria-label="Code language"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="cursor-pointer rounded-full border border-[#E6E1D8] bg-white px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-[#4B5563] transition-colors hover:border-[#2D4BFF]/50 hover:text-[#18181B] focus:border-[#2D4BFF] focus:outline-none"
    >
      <option value="auto">Auto ({detectedLanguage.toUpperCase()})</option>
      {LANGUAGE_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
