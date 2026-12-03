import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const LEGACY_V1_DASHBOARD_PREFIXES = [
  "/dashboard/billing",
  "/dashboard/pr-review",
  "/dashboard/workspace",
  "/dashboard/team",
  "/dashboard/settings",
  "/dashboard/welcome",
];

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    LEGACY_V1_DASHBOARD_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  ) {
    return NextResponse.redirect(new URL("/dashboard/translate", request.url));
  }

  // Create a response object we can modify (set cookies for token refresh)
  let supabaseResponse = NextResponse.next({
    request: { headers: request.headers },
  });

  // SEC-PROXY-01: CI/testing bypass is strictly isolated to test/CI environments
  // where NEXT_PUBLIC_SUPABASE_URL is configured to the placeholder domain.
  // In production (Vercel, Docker production deployments), NEXT_PUBLIC_SUPABASE_URL is
  // always set to a genuine Supabase project URL, making this bypass impossible to trigger.
  const isPlaceholderUrl = process.env.NEXT_PUBLIC_SUPABASE_URL === "https://placeholder.supabase.co";
  const isTesting = isPlaceholderUrl && (
    process.env.CI === "true" ||
    process.env.NODE_ENV !== "production" ||
    request.cookies.getAll().some(c => {
      if (c.value.includes("fake_access_token_for_ci_testing_purposes")) return true;
      if (c.value.startsWith("base64-")) {
        try {
          const decoded = Buffer.from(c.value.substring(7), "base64").toString("utf-8");
          return decoded.includes("fake_access_token_for_ci_testing_purposes");
        } catch {
          return false;
        }
      }
      return false;
    })
  );
  let user = null;

  if (isTesting) {
    // In CI/Testing, simulate a logged-in user if they have an active auth-token cookie.
    // Playwright stores state including session cookies (e.g. sb-placeholder-auth-token).
    const hasAuthCookie = request.cookies.getAll().some(c => 
      c.name.includes("auth-token") ||
      c.name.includes("-token") ||
      c.name.startsWith("sb-") ||
      c.value.includes("fake_access_token_for_ci_testing_purposes")
    );
    if (hasAuthCookie) {
      user = {
        id: "test-user-id",
        email: "test@example.com",
        user_metadata: { name: "Test User" },
      };
    }
  } else {
    try {
      const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll();
            },
            setAll(cookiesToSet) {
              // Set cookies on the request (for downstream server components)
              cookiesToSet.forEach(({ name, value }) =>
                request.cookies.set(name, value)
              );
              // Recreate the response so it carries the updated request cookies
              supabaseResponse = NextResponse.next({
                request: { headers: request.headers },
              });
              // Set cookies on the response (for the browser)
              cookiesToSet.forEach(({ name, value, options }) =>
                supabaseResponse.cookies.set(name, value, options)
              );
            },
          },
        }
      );

      const {
        data: { user: supabaseUser },
      } = await supabase.auth.getUser();
      user = supabaseUser;
    } catch {
      user = null;
    }
  }

  // Unauthenticated → redirect to /signin immediately (no HTML flash)
  if (!user) {
    const signInUrl = new URL("/signin", request.url);
    // Preserve the original destination so we can redirect back after login
    signInUrl.searchParams.set("redirectTo", request.nextUrl.pathname);
    return NextResponse.redirect(signInUrl);
  }

  // Authenticated → pass through with refreshed cookie headers
  return supabaseResponse;
}

// ---------------------------------------------------------------------------
// Matcher: only run proxy on /dashboard and its sub-routes.
// Explicitly EXCLUDE /api/*, /signin, /signup, /_next/*, and static assets.
// ---------------------------------------------------------------------------
export const config = {
  matcher: ["/dashboard/:path*"],
};
