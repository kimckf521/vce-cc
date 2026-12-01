import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { z } from "zod";
import { canAccessTopic } from "@/lib/subscription";
import { isFreePracticeItemType } from "@/lib/practice-gate";
import { isAdminRole } from "@/lib/utils";

const sessionQuestionSchema = z.object({
  questionSetItemId: z.string().min(1),
  order: z.number().int().min(0),
  groupIndex: z.number().int().min(0).nullish(),
  section: z.string().max(2).nullish(),
  selectedOption: z.string().max(2).nullish(),
  correct: z.boolean().nullish(),
});

const createSessionSchema = z.object({
  mode: z.string().min(1).max(50),
  totalQuestions: z.number().int().min(1).max(200),
  correctCount: z.number().int().min(0),
  incorrectCount: z.number().int().min(0),
  score: z.number().min(0).max(100),
  elapsedSeconds: z.number().int().min(0).nullish(),
  graded: z.boolean().optional(),
  /** Generated-set question IDs that were practiced (in display order). */
  questions: z.array(sessionQuestionSchema).max(200).optional(),
});

async function findInaccessibleItems(userId: string, itemIds: string[]): Promise<boolean> {
  const dbUser = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (isAdminRole(dbUser?.role)) return false;

  const uniqueIds = Array.from(new Set(itemIds));
  const items = await prisma.questionSetItem.findMany({
    where: { id: { in: uniqueIds } },
    select: {
      id: true,
      status: true,
      type: true,
      topic: { select: { slug: true, subject: { select: { slug: true } } } },
    },
  });
  if (items.length !== uniqueIds.length) return true; // unknown id

  const topicAccess = new Map<string, boolean>();
  for (const item of items) {
    if (item.status !== "APPROVED") return true;
    const subjectSlug = item.topic?.subject?.slug;
    if (!item.topic || !subjectSlug) return true;
    if (isFreePracticeItemType(subjectSlug, item.type)) continue;
    const key = `${subjectSlug}/${item.topic.slug}`;
    if (!topicAccess.has(key)) {
      const access = await canAccessTopic(userId, item.topic.slug, subjectSlug);
      topicAccess.set(key, access.allowed);
    }
    if (!topicAccess.get(key)) return true;
  }
  return false;
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUser();
  if (auth.response) return auth.response;
  const { user } = auth;

  const limited = rateLimit(`exam-sessions:${user.id}`, { maxRequests: 20, windowMs: 60_000 });
  if (limited) return limited;

  const body = await req.json().catch(() => null);
  const parsed = createSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const { questions, ...sessionData } = parsed.data;

  // The session review page (/history/[id]) renders every attached item WITH
  // its solution, so attaching an item must not be a way around the paywall.
  // Allowed: items the user could have been served — approved items from a
  // topic they can access, or of a type a free practice mode serves.
  if (questions && questions.length > 0) {
    const denied = await findInaccessibleItems(
      user.id,
      questions.map((q) => q.questionSetItemId),
    );
    if (denied) {
      return NextResponse.json(
        { error: "One or more questions can't be saved to this session", code: "PAYWALL" },
        { status: 403 },
      );
    }
  }

  const session = await prisma.examSession.create({
    data: {
      userId: user.id,
      ...sessionData,
      elapsedSeconds: sessionData.elapsedSeconds ?? null,
      graded: sessionData.graded ?? true,
      ...(questions && questions.length > 0
        ? {
            questions: {
              create: questions.map((q) => ({
                questionSetItemId: q.questionSetItemId,
                order: q.order,
                groupIndex: q.groupIndex ?? null,
                section: q.section ?? null,
                selectedOption: q.selectedOption ?? null,
                correct: q.correct ?? null,
              })),
            },
          }
        : {}),
    },
  });

  return NextResponse.json({ session });
}

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedUser();
  if (auth.response) return auth.response;
  const { user } = auth;

  const limited = rateLimit(`exam-sessions-read:${user.id}`, { maxRequests: 30, windowMs: 60_000 });
  if (limited) return limited;

  const { searchParams } = req.nextUrl;
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "50", 10), 100);

  const sessions = await prisma.examSession.findMany({
    where: { userId: user.id },
    orderBy: { completedAt: "desc" },
    take: limit,
  });

  return NextResponse.json({ sessions });
}
