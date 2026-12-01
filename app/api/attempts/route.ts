import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuthenticatedUser } from "@/lib/auth";
import { createAttemptSchema, deleteAttemptSchema } from "@/lib/validations";
import { rateLimit } from "@/lib/rate-limit";
import { canAccessQuestion } from "@/lib/subscription";
import { isAdminRole } from "@/lib/utils";

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUser();
  if (auth.response) return auth.response;
  const { user } = auth;

  const limited = rateLimit(`attempts:${user.id}`, { maxRequests: 60, windowMs: 60_000 });
  if (limited) return limited;

  const body = await req.json().catch(() => null);
  const parsed = createAttemptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const { questionId, status, bookmarked } = parsed.data;

  // "Save what you can access": marking/bookmarking is allowed iff the user can
  // access this question's topic — so free users save on the free Algebra topic,
  // paid users everywhere, admins bypass. Server-side guard; the client already
  // hides the buttons when locked.
  if (bookmarked !== undefined || status !== undefined) {
    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { role: true },
    });
    const isAdmin = isAdminRole(dbUser?.role);
    if (!isAdmin && !(await canAccessQuestion(user.id, questionId))) {
      return NextResponse.json(
        { error: "Saving progress on this topic is part of the paid plan", code: "PAYWALL" },
        { status: 403 },
      );
    }
  }

  const attempt = await prisma.attempt.upsert({
    where: { userId_questionId: { userId: user.id, questionId } },
    update: {
      // lastAttemptedAt feeds the study streak: re-marking an old question is
      // study, toggling a bookmark is not.
      ...(status !== undefined && { status, lastAttemptedAt: new Date() }),
      ...(bookmarked !== undefined && { bookmarked }),
    },
    create: {
      userId: user.id,
      questionId,
      ...(status !== undefined && { status }),
      ...(bookmarked !== undefined && { bookmarked }),
    },
  });

  return NextResponse.json({ attempt });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuthenticatedUser();
  if (auth.response) return auth.response;
  const { user } = auth;

  const limited = rateLimit(`attempts:${user.id}`, { maxRequests: 60, windowMs: 60_000 });
  if (limited) return limited;

  const body = await req.json().catch(() => null);
  const parsed = deleteAttemptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const { questionId } = parsed.data;

  await prisma.attempt.deleteMany({
    where: { userId: user.id, questionId },
  });

  return NextResponse.json({ ok: true });
}
