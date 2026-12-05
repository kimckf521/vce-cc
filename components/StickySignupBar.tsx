"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";

const DISMISS_KEY = "atar-hero:signup-bar-dismissed";

/**
 * Slim sticky signup bar for logged-out visitors on <lg viewports.
 *
 * One row (~56px) instead of the stacked compact nudge (~130px, about 16% of a
 * phone screen while reading long solutions), and dismissible for the rest of
 * the browser session. The full SignupNudge block still sits after the content.
 */
export default function StickySignupBar() {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === "1") setDismissed(true);
    } catch {
      // Storage blocked (private mode etc.) — just show the bar.
    }
  }, []);

  if (dismissed) return null;

  function dismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Non-persistent dismiss is fine.
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-brand-100 dark:border-brand-900 bg-white/95 dark:bg-gray-900/95 backdrop-blur-sm pl-4 pr-1 py-2 lg:hidden">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-sm leading-snug text-gray-700 dark:text-gray-300">
          <span className="font-semibold text-gray-900 dark:text-gray-100">Free account:</span>{" "}
          timed Exam 1 practice — no card.
        </p>
        <Link
          href="/signup"
          className="inline-flex min-h-[40px] shrink-0 items-center rounded-lg bg-brand-600 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
        >
          Sign up free
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss signup bar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
