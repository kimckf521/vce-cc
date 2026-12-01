import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { activitySegmentSchema } from "@/lib/validations";
import { classifyPath } from "@/lib/activity-sections";

export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * POST /api/activity
 * Records one active-time segment for the signed-in user (sent by
 * components/ActivityTracker via navigator.sendBeacon). Anonymous visitors get
 * 204 and nothing is stored — GA covers them. Always answers 204 on success so
 * the beacon never surfaces errors to the student.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse(null, { status: 204 });

  const limited = rateLimit(`activity:${user.id}`, { maxRequests: 60, windowMs: 60_000 });
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = activitySegmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid segment" }, { status: 400 });
  }

  const { path, durationSeconds } = parsed.data;
  // Trust the client's clock only within sane bounds; otherwise use "now minus duration".
  const now = Date.now();
  let startedAt = new Date(parsed.data.startedAt);
  if (startedAt.getTime() > now + 60_000 || startedAt.getTime() < now - DAY_MS) {
    startedAt = new Date(now - durationSeconds * 1000);
  }

  const { section, subjectSlug } = classifyPath(path);

  try {
    await prisma.userActivity.create({
      data: { userId: user.id, path, section, subjectSlug, startedAt, durationSeconds },
    });
  } catch (err) {
    // Most likely the User row doesn't exist yet (signup race) — drop the segment.
    console.error("[activity] Failed to record segment:", err);
  }

  return new NextResponse(null, { status: 204 });
}
