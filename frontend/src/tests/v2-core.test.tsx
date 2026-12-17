import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { detectCodeLanguage } from "@/lib/translate-api";
import * as translateApi from "@/lib/translate-api";
import { NoticeCard } from "@/components/NoticeCard";
import { LanguageSelectPill } from "@/components/LanguageSelectPill";
import { StagedProgressBanner, EXPLAIN_STAGES, SYNC_STAGES } from "@/components/StagedProgressBanner";
import { BrandMark } from "@/components/BrandMark";
import StudioPage from "@/app/dashboard/translate/page";
import SharedTranslationClient from "@/app/share/[id]/ShareClient";

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: null, session: null, loading: false }),
}));

describe("detectCodeLanguage (Anuvaad V2)", () => {
  it("detects C code (#include <stdio.h>, printf, scanf, int main()) without misclassifying as Python", () => {
    expect(
      detectCodeLanguage(`#include <stdio.h>
int main() {
    int n;
    scanf("%d", &n);
    printf("Value: %d\\n", n);
    return 0;
}`)
    ).toBe("c");
    expect(detectCodeLanguage('printf("hi");')).toBe("c");
    expect(detectCodeLanguage("int main() { return 0; }")).toBe("c");
  });

  it("detects C++ code (#include <iostream>, std::cout)", () => {
    expect(
      detectCodeLanguage(`#include <iostream>
int main() {
    std::cout << "Hello" << std::endl;
    return 0;
}`)
    ).toBe("cpp");
  });

  it("detects Python, JavaScript, TypeScript, HTML, and SQL", () => {
    expect(detectCodeLanguage('print("Hello")')).toBe("python");
    expect(detectCodeLanguage("def add(a, b):\n    return a + b")).toBe("python");
    expect(detectCodeLanguage("const x = 1; console.log(x);")).toBe("javascript");
    expect(detectCodeLanguage("const name: string = 'Maya';")).toBe("typescript");
    expect(detectCodeLanguage("<div>Hello</div>")).toBe("html");
    expect(detectCodeLanguage("SELECT * FROM users;")).toBe("sql");
  });

  it("detects C#, PHP, Ruby, Bash, Kotlin, and CSS", () => {
    expect(detectCodeLanguage("using System;\nConsole.WriteLine(\"Hi\");")).toBe("csharp");
    expect(detectCodeLanguage("<?php\n$name = 'Anuvaad';\necho $name;")).toBe("php");
    expect(detectCodeLanguage("def greet\n  puts 'hi'\nend")).toBe("ruby");
    expect(detectCodeLanguage("#!/bin/bash\necho \"hello\"")).toBe("bash");
    expect(detectCodeLanguage("fun main() {\n  val x = 1\n  println(x)\n}")).toBe("kotlin");
    expect(detectCodeLanguage(".card {\n  color: #18181B;\n}")).toBe("css");
  });

  it("detects Java with import java.* without misclassifying as Python", () => {
    expect(detectCodeLanguage("import java.util.*;\nclass Cashier { int n; }")).toBe("java");
  });
});

describe("NoticeCard (Anuvaad V2)", () => {
  it("renders title, message, and triggers Try again and Dismiss callbacks", () => {
    const onRetry = vi.fn();
    const onDismiss = vi.fn();

    render(
      <NoticeCard
        message="Could not reach the translation engine."
        onRetry={onRetry}
        onDismiss={onDismiss}
      />
    );

    expect(screen.getByText("Hold on — something tripped us up")).toBeInTheDocument();
    expect(screen.getByText("Could not reach the translation engine.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /dismiss notice/i }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe("LanguageSelectPill (Anuvaad V2)", () => {
  it("renders Auto with detected language and allows manual override", () => {
    const onChange = vi.fn();
    render(
      <LanguageSelectPill value="auto" detectedLanguage="python" onChange={onChange} />
    );

    const select = screen.getByRole("combobox", { name: /code language/i });
    expect(select).toHaveValue("auto");
    expect(screen.getByRole("option", { name: "Auto (PYTHON)" })).toBeInTheDocument();

    fireEvent.change(select, { target: { value: "c" } });
    expect(onChange).toHaveBeenCalledWith("c");
  });
});

describe("StagedProgressBanner (Anuvaad V2)", () => {
  it("cycles through Explain stages every 2.5 seconds and shows Sync stage", () => {
    vi.useFakeTimers();
    const { rerender } = render(<StagedProgressBanner mode="explain" active={true} />);
    expect(screen.getByText(EXPLAIN_STAGES[0])).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.getByText(EXPLAIN_STAGES[1])).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.getByText(EXPLAIN_STAGES[2])).toBeInTheDocument();

    rerender(<StagedProgressBanner mode="sync" active={true} />);
    expect(screen.getByText(SYNC_STAGES[2] || SYNC_STAGES[0])).toBeInTheDocument();
    vi.useRealTimers();
  });
});

describe("StudioPage Steps view & manual language override", () => {
  it("passes manual language override and renders interactive Steps cards", async () => {
    const explainSpy = vi
      .spyOn(translateApi, "explainCodeToEnglish")
      .mockResolvedValue({
        plain_english: "What this does:\nSays hello to Maya.",
        blocks: [
          {
            id: "b1",
            code_snippet: 'name = "Maya"',
            english_translation: "Stores the name Maya.",
          },
          {
            id: "b2",
            code_snippet: 'print("Hello, " + name)',
            english_translation: "Prints a greeting.",
          },
        ],
      });

    render(<StudioPage />);

    const langSelect = screen.getByRole("combobox", { name: /code language/i });
    fireEvent.change(langSelect, { target: { value: "c" } });

    fireEvent.click(screen.getByRole("button", { name: /explain in english/i }));

    await waitFor(() => {
      expect(explainSpy).toHaveBeenCalledWith(
        expect.objectContaining({ language: "c" })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Steps" }));
    expect(screen.getByText("Stores the name Maya.")).toBeInTheDocument();
    expect(screen.getByText("Prints a greeting.")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Prints a greeting."));
    expect(screen.getByText('print("Hello, " + name)')).toBeInTheDocument();

    explainSpy.mockRestore();
  });
});

describe("BrandMark (Warm Terracotta Open Book)", () => {
  it("renders Warm Terracotta tile and Deep Charcoal code bracket", () => {
    const { container } = render(<BrandMark size={40} />);
    const svg = container.querySelector("svg");
    expect(svg).toBeInTheDocument();
    expect(container.querySelector('rect[fill="#C25934"]')).toBeInTheDocument();
    expect(container.querySelector('path[stroke="#18181B"]')).toBeInTheDocument();
  });
});

describe("explainCodeToEnglish session cache", () => {
  it("returns cached result on identical second call without refetching", async () => {
    translateApi.clearTranslateSessionCache();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        plain_english: "Prints hello.",
        blocks: [{ id: "b1", code_snippet: "print('hello')", english_translation: "Prints hello." }],
        model_used: "Groq GPT-OSS 20B",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const first = await translateApi.explainCodeToEnglish({
      rawCode: "  print('hello')  ",
      language: "python",
      tone: "simple",
    });
    const second = await translateApi.explainCodeToEnglish({
      rawCode: "print('hello')",
      language: "python",
      tone: "simple",
    });

    expect(first).toEqual(second);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.unstubAllGlobals();
    translateApi.clearTranslateSessionCache();
  });

  it("separates auth vs anon cache keys and formats FastAPI array-422 errors", async () => {
    translateApi.clearTranslateSessionCache();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          plain_english: "Anon explanation.",
          blocks: [{ id: "b1", code_snippet: "x = 1", english_translation: "Sets x to 1." }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          plain_english: "Auth explanation.",
          blocks: [{ id: "b1", code_snippet: "x = 1", english_translation: "Sets x to 1." }],
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          detail: [{ loc: ["body", "raw_code"], msg: "String should have at most 50000 characters" }],
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    await translateApi.explainCodeToEnglish({
      rawCode: "x = 1",
      language: "python",
      tone: "simple",
      accessToken: null,
    });
    await translateApi.explainCodeToEnglish({
      rawCode: "x = 1",
      language: "python",
      tone: "simple",
      accessToken: "jwt-token-123",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);

    await expect(
      translateApi.explainCodeToEnglish({
        rawCode: "x = 2",
        language: "python",
        tone: "simple",
      })
    ).rejects.toThrow("String should have at most 50000 characters");

    vi.unstubAllGlobals();
    translateApi.clearTranslateSessionCache();
  });
});

describe("SharedTranslationClient (/share/[id])", () => {
  it("renders actual code and plain-English steps from result_blocks", () => {
    render(
      <SharedTranslationClient
        id="share-123"
        initialItem={{
          id: "share-123",
          source_language: "python",
          input_preview: "[ZDR-PROTECTED: 12 chars | python]",
          result_blocks: [
            {
              id: "b1",
              code_snippet: "print('hi')",
              english_translation: "Shows hi on screen.",
            },
          ],
        }}
      />
    );

    expect(screen.getByText("print('hi')")).toBeInTheDocument();
    expect(screen.getByText("Shows hi on screen.")).toBeInTheDocument();
    expect(screen.queryByText(/ZDR-PROTECTED/)).not.toBeInTheDocument();
  });
});

describe("SEO & Growth (robots, sitemap, explain pages, study notes)", () => {
  it("robots() returns clean V2 rules without deleted V1 paths", async () => {
    const { default: robots } = await import("@/app/robots");
    const result = robots();
    const rule = Array.isArray(result.rules) ? result.rules[0] : result.rules;
    const disallow = Array.isArray(rule.disallow) ? rule.disallow : [rule.disallow];
    expect(rule.allow).toBe("/");
    expect(disallow).toEqual(["/api/", "/dashboard/saved"]);
    expect(disallow.join(",")).not.toMatch(/settings|billing|team|workspace/);
  });

  it("sitemap() includes / and all 6 /explain/* URLs and excludes /signin", async () => {
    const { default: sitemap } = await import("@/app/sitemap");
    const entries = sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/"))).toBe(true);
    for (const slug of ["python", "java", "c", "cpp", "javascript", "sql"]) {
      expect(urls.some((u) => u.endsWith(`/explain/${slug}`))).toBe(true);
    }
    expect(urls.some((u) => u.includes("/signin"))).toBe(false);
  });

  it("generateStaticParams() returns all 6 language slugs with valid examples and FAQs", async () => {
    const { generateStaticParams } = await import("@/app/explain/[lang]/page");
    const { getExplainLanguage } = await import("@/lib/explain-languages");
    const params = generateStaticParams();
    expect(params.map((p) => p.lang).sort()).toEqual(["c", "cpp", "java", "javascript", "python", "sql"]);
    for (const { lang } of params) {
      const cfg = getExplainLanguage(lang);
      expect(cfg).toBeDefined();
      expect(cfg!.examples.length).toBeGreaterThanOrEqual(2);
      expect(cfg!.faqs.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("formatStudyNotesMarkdown() produces fenced code and plain English explanation", async () => {
    const { formatStudyNotesMarkdown } = await import("@/lib/explain-languages");
    const md = formatStudyNotesMarkdown({
      language: "java",
      code: "int x = 1;",
      plainEnglish: "Sets x to 1.",
    });
    expect(md).toContain("```java\nint x = 1;\n```");
    expect(md).toContain("Sets x to 1.");
  });
});

describe("Privacy disclosure & no-secrets warning", () => {
  it("PrivacyPage accurately states free-tier AI terms and warns against secrets", async () => {
    const { default: PrivacyPage } = await import("@/app/privacy/page");
    render(<PrivacyPage />);
    expect(screen.getByText(/Google Gemini free tier, NVIDIA NIM, and OpenRouter free routes/i)).toBeInTheDocument();
    expect(screen.getByText(/Do not submit passwords, API keys, proprietary source code, or personal secrets/i)).toBeInTheDocument();
  });

  it("explain-languages FAQs do not claim zero training", async () => {
    const { EXPLAIN_LANGUAGE_LIST } = await import("@/lib/explain-languages");
    const serialized = JSON.stringify(EXPLAIN_LANGUAGE_LIST);
    expect(serialized).not.toMatch(/without training|used for AI training|never used for training/i);
  });
});
