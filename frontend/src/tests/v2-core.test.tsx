import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { detectCodeLanguage } from "@/lib/translate-api";
import { NoticeCard } from "@/components/NoticeCard";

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
