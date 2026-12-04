"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { BrandMark } from "@/components/BrandMark";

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
        {/* Left: Official Warm Terracotta Open Book mark + Newsreader wordmark */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C25934]"
        >
          <BrandMark size={32} className="shrink-0 shadow-xs" />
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
                className={`whitespace-nowrap rounded-full px-3 py-1 text-xs sm:px-4 sm:text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C25934] ${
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
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E6E1D8] bg-[#B44B27] text-xs font-semibold text-white"
              >
                {initials}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="whitespace-nowrap rounded-full border border-[#E6E1D8] bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-[#18181B] transition-colors hover:bg-[#F3EFE7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C25934]"
              >
                Sign out
              </button>
            </div>
          ) : (
            <Link
              href="/signin"
              className="whitespace-nowrap rounded-full bg-[#18181B] px-4 py-1.5 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-[#B44B27] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B44B27]"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
