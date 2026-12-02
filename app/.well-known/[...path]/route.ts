/**
 * We publish nothing under /.well-known. Without this route the path fell
 * through to (app)/[curriculum]/[subject] and its auth layout, so a logged-out
 * probe for /.well-known/security.txt or /.well-known/ai-catalog.json got a 307
 * to /login: a soft-404 that sends crawlers and AI agents to the login page
 * (SEO audit 2026-12-03). A static segment outranks the dynamic one, so this
 * catch-all answers first with a plain 404.
 *
 * Adding a real well-known file later: put it in public/.well-known/ (public
 * files are served before app routes) or add a sibling route.
 */
export const dynamic = "force-static";

function notFound() {
  return new Response("Not found", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

export const GET = notFound;
export const HEAD = notFound;
