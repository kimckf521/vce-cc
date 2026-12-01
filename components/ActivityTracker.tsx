"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Measures how long a signed-in student actively spends on each page and sends
 * it to /api/activity (stored in UserActivity, shown on /admin/usage).
 *
 * "Active" = tab visible AND some input (scroll, tap, key, mouse) in the last
 * IDLE_MS. A segment is flushed on navigation, when the tab is hidden (the only
 * reliable "leaving" signal on mobile), and every FLUSH_EVERY_MS so long visits
 * aren't lost if the browser is killed. Anonymous visitors send nothing.
 *
 * Also tags Google Analytics with the account's internal ID (GA4 `user_id`) so
 * GA reports can be split per student. The ID is our opaque UUID, never email.
 */

const TICK_MS = 5_000;
const IDLE_MS = 5 * 60_000;
const FLUSH_EVERY_MS = 5 * 60_000;
const MIN_SECONDS = 3;
const MAX_SECONDS = 1_800;

type Segment = { path: string; startedAt: number; activeMs: number };

type GtagWindow = Window & { dataLayer?: unknown[] };

// Mirrors the gtag() shim GA installs: it must push the `arguments` object,
// not an array, or gtag.js ignores the command. Safe before GA loads — the
// queue is drained when gtag.js arrives.
function gtag(..._args: unknown[]) {
  const w = window as GtagWindow;
  w.dataLayer = w.dataLayer || [];
  // eslint-disable-next-line prefer-rest-params
  w.dataLayer.push(arguments);
}

function sendSegment(payload: { path: string; startedAt: string; durationSeconds: number }) {
  const body = JSON.stringify(payload);
  try {
    if (navigator.sendBeacon?.("/api/activity", new Blob([body], { type: "application/json" }))) {
      return;
    }
  } catch {
    // fall through to fetch
  }
  fetch("/api/activity", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
    credentials: "same-origin",
  }).catch(() => {});
}

export default function ActivityTracker() {
  const pathname = usePathname();
  const userIdRef = useRef<string | null>(null);
  const segRef = useRef<Segment | null>(null);
  const lastTickRef = useRef(Date.now());
  const lastInputRef = useRef(Date.now());

  // Add elapsed time since the last tick if the student is actually here.
  const accrue = () => {
    const now = Date.now();
    const seg = segRef.current;
    if (
      seg &&
      document.visibilityState === "visible" &&
      now - lastInputRef.current < IDLE_MS
    ) {
      seg.activeMs += now - lastTickRef.current;
    }
    lastTickRef.current = now;
  };

  // Send the current segment (if long enough) and start a fresh one on the same path.
  const flush = () => {
    accrue();
    const seg = segRef.current;
    if (!seg) return;
    const seconds = Math.min(Math.round(seg.activeMs / 1000), MAX_SECONDS);
    if (userIdRef.current && seconds >= MIN_SECONDS) {
      sendSegment({
        path: seg.path,
        startedAt: new Date(seg.startedAt).toISOString(),
        durationSeconds: seconds,
      });
    }
    segRef.current = { path: seg.path, startedAt: Date.now(), activeMs: 0 };
  };

  // Who is signed in (local session read, no network) + GA user_id.
  //
  // supabase-js is ~48 KB gzip, so it is only loaded once a Supabase auth
  // cookie exists — anonymous visitors (most traffic, and they send nothing
  // anyway) never download it. Re-checked on navigation so a soft-navigation
  // login (router.push after sign-in) still starts tracking.
  const authStartedRef = useRef(false);
  useEffect(() => {
    if (authStartedRef.current) return;
    if (!/(?:^|;\s*)sb-[^=;]*-auth-token/.test(document.cookie)) return;
    authStartedRef.current = true;
    const apply = (id: string | null) => {
      if (id === userIdRef.current) return;
      userIdRef.current = id;
      gtag("set", { user_id: id ?? null });
    };
    // The tracker lives in the root layout and never unmounts, so the auth
    // listener is intentionally kept for the page's lifetime.
    import("@/lib/supabase/client").then(({ createClient }) => {
      const supabase = createClient();
      supabase.auth.getSession().then(({ data }) => apply(data.session?.user.id ?? null));
      supabase.auth.onAuthStateChange((_event, session) => {
        apply(session?.user.id ?? null);
      });
    });
  }, [pathname]);

  // New segment per path; flush the previous page's time on navigation.
  useEffect(() => {
    const now = Date.now();
    segRef.current = { path: pathname, startedAt: now, activeMs: 0 };
    lastTickRef.current = now;
    lastInputRef.current = now;
    return () => flush();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Ticking, input, visibility and unload handling.
  useEffect(() => {
    const onInput = () => {
      lastInputRef.current = Date.now();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        flush();
      } else {
        // Don't count the time the tab was hidden.
        const now = Date.now();
        lastTickRef.current = now;
        lastInputRef.current = now;
        if (segRef.current) segRef.current.startedAt = now;
      }
    };
    const interval = window.setInterval(() => {
      accrue();
      const seg = segRef.current;
      if (seg && Date.now() - seg.startedAt >= FLUSH_EVERY_MS) flush();
    }, TICK_MS);

    const inputEvents = ["pointerdown", "keydown", "scroll", "wheel", "touchstart", "mousemove"] as const;
    inputEvents.forEach((e) =>
      window.addEventListener(e, onInput, { passive: true, capture: true })
    );
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);

    return () => {
      window.clearInterval(interval);
      inputEvents.forEach((e) => window.removeEventListener(e, onInput, { capture: true }));
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
