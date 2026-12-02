import { NextRequest, NextResponse } from "next/server";
import { NON_PRACTICE_YEARS } from "@/lib/solutions-only";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { rateLimit } from "@/lib/rate-limit";
import { requireAuthenticatedUser } from "@/lib/auth";
import { isAdminRole } from "@/lib/utils";
import { canAccessFeature } from "@/lib/subscription";
import { z } from "zod";

const searchSchema = z.object({
  q: z.string().min(1).max(200),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") ?? "anonymous";
  const limited = rateLimit(`search:${ip}`, { maxRequests: 30, windowMs: 60_000 });
  if (limited) return limited;

  // Search is a paid tool. Login is always required (VCAA content — no
  // anonymous search); admins bypass, everyone else needs an active plan.
  const auth = await requireAuthenticatedUser();
  if (auth.response) return auth.response;
  if (!isAdminRole(auth.dbUser.role)) {
    const access = await canAccessFeature(auth.dbUser.id, "search");
    if (!access.allowed) {
      // Distinguishable body so the client can show the paywall rather
      // than a generic error state.
      return NextResponse.json({ error: "paywall" }, { status: 403 });
    }
  }

  const { searchParams } = req.nextUrl;
  const parsed = searchSchema.safeParse({
    q: searchParams.get("q") ?? "",
    limit: searchParams.get("limit") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid search query" }, { status: 400 });
  }

  const { q, limit } = parsed.data;

  // Split query into individual terms for partial matching.
  // "solution 2^x 16" → each term must appear somewhere in the content (any order).
  const terms = q.split(/\s+/).filter((t) => t.length > 0);

  // Build a raw SQL AND clause: every term must match the $-stripped content.
  // This handles both LaTeX delimiters and multi-word partial matching.
  const termConditions = terms.map(
    (term) => Prisma.sql`LOWER(REPLACE(q.content, '$', '')) LIKE LOWER(${`%${term}%`})`
  );
  const contentWhereClause =
    termConditions.length > 0
      ? Prisma.join(termConditions, " AND ")
      : Prisma.sql`TRUE`;

  const contentMatches = await prisma.$queryRaw<{ id: string }[]>`
    SELECT q.id FROM "Question" q
    JOIN "Exam" e ON e.id = q."examId"
    WHERE e.year NOT IN (${Prisma.join([...NON_PRACTICE_YEARS])})
    AND ${contentWhereClause}
  `;
  const contentIds = contentMatches.map((r) => r.id);

  // Build OR conditions: content matches, topic name, subtopic name, year, exam type
  const orConditions: Record<string, unknown>[] = [];
  if (contentIds.length > 0) {
    orConditions.push({ id: { in: contentIds } });
  }
  orConditions.push(
    { topic: { name: { contains: q, mode: "insensitive" } } },
    { subtopics: { some: { name: { contains: q, mode: "insensitive" } } } },
  );

  // If query looks like a year (4 digits), also match exam year
  const yearMatch = q.match(/^(\d{4})$/);
  if (yearMatch) {
    orConditions.push({ exam: { year: parseInt(yearMatch[1]) } });
  }

  // If query matches "exam 1" or "exam 2" pattern, filter by exam type
  const examMatch = q.match(/exam\s*([12])/i);
  if (examMatch) {
    orConditions.push({
      exam: { examType: examMatch[1] === "1" ? "EXAM_1" : "EXAM_2" },
    });
  }

  const where = {
    // Search results open as practice cards — excludes the 9999 test fixtures AND solutions-only papers (no stem to practise).
    exam: { year: { notIn: [...NON_PRACTICE_YEARS] } },
    OR: orConditions,
  };

  const [questions, totalCount] = await Promise.all([
    prisma.question.findMany({
      where,
      take: limit,
      orderBy: [
        { exam: { year: "desc" } },
        { questionNumber: "asc" },
      ],
      select: {
        id: true,
        questionNumber: true,
        part: true,
        marks: true,
        content: true,
        difficulty: true,
        topic: { select: { name: true, slug: true } },
        exam: { select: { year: true, examType: true } },
        subtopics: { select: { name: true } },
      },
    }),
    prisma.question.count({ where }),
  ]);

  return NextResponse.json({ questions, total: totalCount });
}
