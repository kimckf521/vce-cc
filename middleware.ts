import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  // Every page path on the site is lowercase (slugs, cuids, uuids), so a path
  // with capitals is a mistyped or hand-written link. 308 it to the lowercase
  // URL instead of letting it fall through to the login redirect or a 404.
  // The matcher entry at the bottom only sends such paths here; API routes,
  // Next internals and files (anything with a dot) are excluded there.
  const { pathname } = request.nextUrl;
  if (/[A-Z]/.test(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.toLowerCase();
    return NextResponse.redirect(url, 308);
  }
  return await updateSession(request);
}

export const config = {
  // Only run middleware on routes that need auth checks — skip API routes,
  // static assets, and the landing page to eliminate unnecessary overhead.
  matcher: [
    "/dashboard/:path*",
    // Curriculum-prefixed subject routes (the canonical URLs as of Phase 2):
    // /vce/methods/topics/... → TWO segments (curriculum + subject) before the
    // route type. The earlier single-segment patterns (/:subject/topics/...)
    // never matched these real URLs, so session refresh silently skipped every
    // page students actually use — expired tokens then surfaced as random
    // logged-out chrome. `[subject]/layout.tsx` validates the slugs and 404s
    // unknown ones. Flat /topics, /exams, ... are 308-redirected here by
    // next.config.mjs before middleware runs.
    "/:curriculum/:subject/topics/:path*",
    "/:curriculum/:subject/exams/:path*",
    "/:curriculum/:subject/practice/:path*",
    "/:curriculum/:subject/questions/:path*",
    "/:curriculum/:subject/bookmark/:path*",
    "/:curriculum/:subject/history/:path*",
    "/search/:path*",
    "/history/:path*",
    "/profile/:path*",
    "/admin/:path*",
    "/teacher/:path*",
    // Teacher print views live outside (app) and self-guard via getUser();
    // without session refresh here, an expired-but-refreshable session would
    // bounce through /login instead of reaching the paper directly.
    "/print/:path*",
    "/referrals/:path*",
    "/login",
    "/signup",
    // Any page path containing a capital letter (see the redirect above).
    // Excludes /api, /_next and anything with a dot (static files).
    "/((?!api/|_next/)[^.]*[A-Z][^.]*)",
  ],
};
