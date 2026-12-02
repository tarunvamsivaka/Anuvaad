"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/dashboard/translate", label: "Studio" },
  { href: "/dashboard/history", label: "Saved" },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, signOut } = useAuth();

  const initials =
    user?.user_metadata?.full_name?.[0]?.toUpperCase() ||
    user?.email?.[0]?.toUpperCase() ||
    "U";

  async function handleSignOut() {
    await signOut();
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#E6E1D8] bg-[#FAF8F4]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        {/* Left: Ink-book badge + Newsreader wordmark */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D4BFF] rounded-lg px-1"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E1D8] bg-white shadow-xs">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="text-[#18181B]"
            >
              <path
                d="M4 5.5C4 4.4 4.9 3.5 6 3.5H11C11.6 3.5 12 4 12 4.5V19.5C12 19.5 9.5 18 6 18.5C4.9 18.7 4 17.8 4 16.7V5.5Z"
                stroke="#18181B"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M20 5.5C20 4.4 19.1 3.5 18 3.5H13C12.4 3.5 12 4 12 4.5V19.5C12 19.5 14.5 18 18 18.5C19.1 18.7 20 17.8 20 16.7V5.5Z"
                stroke="#2D4BFF"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="font-serif text-2xl tracking-tight text-[#18181B]">
            Anuvaad
          </span>
        </Link>

        {/* Center: Clean pill switcher */}
        <nav
          aria-label="Primary navigation"
          className="flex shrink-0 items-center rounded-full border border-[#E6E1D8] bg-[#F3EFE7]/80 p-1"
        >
          {NAV_LINKS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded-full px-3 py-1 text-xs sm:px-4 sm:text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D4BFF] ${
                  isActive
                    ? "bg-white text-[#18181B] shadow-xs"
                    : "text-[#4B5563] hover:text-[#18181B]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Sign in OR compact avatar + Sign out */}
        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
          {loading ? (
            <div className="h-8 w-16 rounded-full bg-[#F3EFE7]" aria-hidden="true" />
          ) : user ? (
            <div className="flex items-center gap-2">
              <span
                title={user.email || "Signed in"}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E6E1D8] bg-[#2D4BFF] text-xs font-semibold text-white"
              >
                {initials}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="whitespace-nowrap rounded-full border border-[#E6E1D8] bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-[#18181B] transition-colors hover:bg-[#F3EFE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D4BFF]"
              >
                Sign out
              </button>
            </div>
          ) : (
            <Link
              href="/signin"
              className="whitespace-nowrap rounded-full bg-[#18181B] px-4 py-1.5 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-[#2D4BFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D4BFF]"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
