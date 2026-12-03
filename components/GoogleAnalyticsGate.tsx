"use client";

import { usePathname } from "next/navigation";
import { GoogleAnalytics } from "@next/third-parties/google";

// Pages whose URL carries a one-time secret (magic-link token_hash, OAuth
// code, teacher email-verification token). GA's automatic page_view sends the
// full URL including the query string, so loading GA on these pages would
// copy live tokens into Google Analytics. GA loads normally once the visitor
// moves on to a clean URL (soft navigation renders this gate again).
export const TOKEN_PATHS = [/^\/auth\//, /^\/teachers\/verify/, /^\/reset-password/];

export default function GoogleAnalyticsGate({ gaId }: { gaId: string }) {
  const pathname = usePathname() ?? "";
  if (TOKEN_PATHS.some((re) => re.test(pathname))) return null;
  return <GoogleAnalytics gaId={gaId} />;
}
