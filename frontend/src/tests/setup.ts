/**
 * TEST-02/04: Vitest global test setup.
 * Configures @testing-library/jest-dom matchers and clears mocks between tests.
 */
import "@testing-library/jest-dom";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

// Cleanup React component renders between tests
afterEach(() => {
  cleanup();
});

// Mock next/font/google globally
vi.mock("next/font/google", () => ({
  DM_Sans: () => ({
    className: "font-dm-sans",
    variable: "--font-dm-sans",
    style: { fontFamily: "DM Sans, sans-serif" },
  }),
  Inter: () => ({
    className: "font-inter",
    variable: "--font-inter",
    style: { fontFamily: "Inter, sans-serif" },
  }),
  JetBrains_Mono: () => ({
    className: "font-mono",
    variable: "--font-mono",
    style: { fontFamily: "JetBrains Mono, monospace" },
  }),
}));

// Mock Next.js router globally
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
}));

// Mock window.matchMedia for jsdom environment
if (typeof window !== "undefined" && !window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion: no-preference"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

// Mock ResizeObserver for jsdom environment
if (typeof window !== "undefined" && !window.ResizeObserver) {
  class MockResizeObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
  window.ResizeObserver = MockResizeObserver as any;
}

// Mock IntersectionObserver for jsdom environment
if (typeof window !== "undefined" && !window.IntersectionObserver) {
  class MockIntersectionObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
  window.IntersectionObserver = MockIntersectionObserver as any;
}

// Mock WebGLRenderingContext stubs for jsdom environment
if (typeof window !== "undefined") {
  if (!window.WebGLRenderingContext) {
    (window as any).WebGLRenderingContext = function () {};
  }
  if (!window.WebGLRenderingContext.prototype.getShaderPrecisionFormat) {
    window.WebGLRenderingContext.prototype.getShaderPrecisionFormat = vi.fn().mockReturnValue({
      rangeMin: 127,
      rangeMax: 127,
      precision: 23,
    });
  }
}

// Ensure working Storage polyfill in Node 25+ / jsdom when --localstorage-file is absent
function createMemoryStorage(): Storage {
  let store: Record<string, string> = {};
  return {
    get length() {
      return Object.keys(store).length;
    },
    clear() {
      store = {};
    },
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
    },
    key(index: number) {
      return Object.keys(store)[index] ?? null;
    },
    removeItem(key: string) {
      delete store[key];
    },
    setItem(key: string, value: string) {
      store[key] = String(value);
    },
  };
}

if (typeof globalThis !== "undefined") {
  if (typeof globalThis.localStorage?.getItem !== "function") {
    const ls = createMemoryStorage();
    Object.defineProperty(globalThis, "localStorage", { value: ls, configurable: true, writable: true });
    if (typeof window !== "undefined") {
      Object.defineProperty(window, "localStorage", { value: ls, configurable: true, writable: true });
    }
  }
  if (typeof globalThis.sessionStorage?.getItem !== "function") {
    const ss = createMemoryStorage();
    Object.defineProperty(globalThis, "sessionStorage", { value: ss, configurable: true, writable: true });
    if (typeof window !== "undefined") {
      Object.defineProperty(window, "sessionStorage", { value: ss, configurable: true, writable: true });
    }
  }
}

