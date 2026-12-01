"use server";

import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import type { TopicQuestionFilters, QuestionGroupData } from "@/lib/question-groups";
import { fetchQuestionSetGroupsPaginated } from "@/lib/question-set-groups";
import { canAccessTopic } from "@/lib/subscription";
import { isAdminRole } from "@/lib/utils";

const BATCH_SIZE = 10;

export async function loadMoreGroups(
  topicSlug: string,
  filters: TopicQuestionFilters,
  offset: number,
  subjectSlug?: string
): Promise<{ groups: QuestionGroupData[]; hasMore: boolean }> {
  // Topic.slug is NOT globally unique — every subject has its own
  // "algebra-number-and-structure", "calculus", etc. The lookup MUST be scoped
  // by subject: an unscoped findFirst resolves to an arbitrary subject's topic
  // (Postgres returns rows in unspecified order), so "load more" would serve a
  // different subject's questions than the page rendered initially.
  const [topic, supabaseResult] = await Promise.all([
    prisma.topic.findFirst({
      where: {
        slug: topicSlug,
        ...(subjectSlug ? { subject: { slug: subjectSlug } } : {}),
      },
      select: { id: true, name: true, subject: { select: { slug: true } } },
    }),
    createClient().then((s) => s.auth.getUser()),
  ]);

  if (!topic) return { groups: [], hasMore: false };

  // A server action is a public POST endpoint: anyone holding its action ID
  // (shipped in the free topic page's JS) can call it with ANY topic slug. The
  // page's paywall check does not run here, so re-check access — otherwise a
  // free account can page through every paid topic, solutions included.
  const user = supabaseResult.data.user;
  if (!user) return { groups: [], hasMore: false };
  const resolvedSubjectSlug = subjectSlug ?? topic.subject?.slug;
  const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { role: true } });
  if (!isAdminRole(dbUser?.role)) {
    const access = await canAccessTopic(user.id, topicSlug, resolvedSubjectSlug);
    if (!access.allowed) return { groups: [], hasMore: false };
  }

  const { groups, hasMore } = await fetchQuestionSetGroupsPaginated(
    topic.id,
    topic.name,
    filters,
    offset,
    BATCH_SIZE,
    user.id,
    resolvedSubjectSlug,
  );

  return { groups, hasMore };
}
