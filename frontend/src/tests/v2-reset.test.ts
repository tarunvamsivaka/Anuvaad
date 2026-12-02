import { describe, expect, it } from "vitest";
import { detectCodeLanguage } from "@/lib/translate-api";

describe("detectCodeLanguage (Anuvaad V2)", () => {
  it("detects C code without misclassifying printf as Python", () => {
    const cCode = `#include <stdio.h>
int main() {
    printf("Hello, world!\\n");
    return 0;
}`;
    expect(detectCodeLanguage(cCode)).toBe("c");
  });

  it("detects C++ code with iostream and std::cout", () => {
    const cppCode = `#include <iostream>
int main() {
    std::cout << "Hello" << std::endl;
    return 0;
}`;
    expect(detectCodeLanguage(cppCode)).toBe("cpp");
  });

  it("detects Python print() without matching printf()", () => {
    expect(detectCodeLanguage('print("Hello")')).toBe("python");
    expect(detectCodeLanguage("def add(a, b):\n    return a + b")).toBe("python");
  });

  it("detects JavaScript, TypeScript, HTML, and SQL", () => {
    expect(detectCodeLanguage("const x = 1; console.log(x);")).toBe("javascript");
    expect(detectCodeLanguage("const name: string = 'Maya';")).toBe("typescript");
    expect(detectCodeLanguage("<div>Hello</div>")).toBe("html");
    expect(detectCodeLanguage("SELECT * FROM users;")).toBe("sql");
  });
});
