export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import QuestionGroup from "@/components/QuestionGroup";
import BackLink from "@/components/BackLink";
import JsonLd from "@/components/JsonLd";
import SignupNudge from "@/components/SignupNudge";
import { isAdminRole } from "@/lib/utils";
import { FREE_PREVIEW_TOPIC_BY_SUBJECT, hasActiveSubscription } from "@/lib/subscription";
import { progressLockProps } from "@/lib/progress-lock";
import { workingPdfUrl } from "@/lib/vcaa-status";
import { getDbSubjectSlug, getSubjectMetadata, getUrlSubjectSlug } from "@/lib/subject-context";
import { questionBackLink } from "@/lib/question-back-link";
import { SITE_URL } from "@/lib/site";
import { sectionSuffix } from "@/lib/exam-structure";
import { isSolutionsOnlyYear, stripVcaaContent } from "@/lib/solutions-only";
import SolutionsOnlyNotice from "@/components/SolutionsOnlyNotice";
import { examSlug } from "@/lib/exam-slug";
import { socialMeta } from "@/lib/social-meta";
import { groupSlugLookup, isQuestionSlug } from "@/lib/question-slug";

interface PageProps {
  params: Promise<{ curriculum: string; subject: string; id: string }>;
  searchParams: Promise<{ from?: string }>;
}

/**
 * Every part of a Section B question renders the identical full group, so all
 * parts canonicalise to the GROUP LEADER (first part by part-label order) —
 * otherwise a 4-part question is 4 competing near-duplicate URLs to Google.
 * MCQs (part=null) are their own leader. The `part: { not: null }` filter
 * matters: two-section papers restart numbering, so an MCQ can share
 * (examId, questionNumber) with an unrelated Section B question.
 */
async function groupLeaderId(q: {
  id: string;
  part: string | null;
  examId: string;
  questionNumber: number;
}): Promise<string> {
  if (q.part === null) return q.id;
  const leader = await prisma.question.findFirst({
    where: { examId: q.examId, questionNumber: q.questionNumber, part: { not: null } },
    orderBy: { part: "asc" },
    select: { id: true },
  });
  return leader?.id ?? q.id;
}

/**
 * The question id behind the route param, which is either a keyword slug
 * (lib/question-slug.ts) or a question id. A slug is looked up within the
 * URL's subject only: the same slug exists once in every subject.
 */
async function resolveQuestionId(param: string, dbSubjectSlug: string): Promise<string | null> {
  if (!isQuestionSlug(param)) return param;
  const q = await prisma.question.findFirst({
    where: { slug: param, exam: { subject: { slug: dbSubjectSlug } } },
    select: { id: true },
  });
  return q?.id ?? null;
}

/**
 * The keyword slug of a question's group, or null for a group seeded since
 * the last backfill run. One row per group carries it, normally the leader;
 * the lookup does not assume which (lib/question-slug.ts).
 */
async function groupSlug(q: {
  slug: string | null;
  part: string | null;
  examId: string;
  questionNumber: number;
}): Promise<string | null> {
  if (q.slug || q.part === null) return q.slug;
  const owner = await prisma.question.findFirst({
    where: {
      examId: q.examId,
      questionNumber: q.questionNumber,
      part: { not: null },
      slug: { not: null },
    },
    select: { slug: true },
  });
  return owner?.slug ?? null;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { curriculum, subject, id: param } = await params;
  const { from } = await searchParams;
  const qs = from ? `?from=${encodeURIComponent(from)}` : "";
  const id = await resolveQuestionId(param, getDbSubjectSlug(subject));
  if (!id) return { robots: { index: false, follow: false } };
  const q = await prisma.question.findUnique({
    where: { id },
    select: {
      id: true,
      questionNumber: true,
      part: true,
      slug: true,
      examId: true,
      exam: { select: { year: true, examType: true } },
      topic: { select: { name: true } },
      subject: { select: { slug: true } },
    },
  });
  if (!q) return { robots: { index: false, follow: false } };
  // Admin-testing fixture questions (year 9999) must never enter the index.
  if (q.exam.year === 9999) return { robots: { index: false, follow: false } };
  // A question id identifies its subject. Reached under any other valid
  // subject slug, redirect to the true subject's URL — otherwise every
  // question exists as four competing indexable URL spaces. Redirect from
  // generateMetadata, which resolves before the page body's own mirror of this
  // check — so this is the redirect that actually determines the response.
  const trueSubject = (q.subject ? getUrlSubjectSlug(q.subject.slug) : null) ?? subject;
  const canonicalId = await groupLeaderId(q);
  // The page's URL is its group's keyword slug; a group seeded since the last
  // slug backfill falls back to its leader's id.
  const canonicalKey = (await groupSlug(q)) ?? canonicalId;
  // A follower part serves a BYTE-IDENTICAL document to its group leader (the
  // page renders the whole group whichever part is asked for), so every part is
  // another indexable URL for one question. rel=canonical alone did not hold:
  // Google overrode it and parked 913 pages in "Duplicate, Google chose
  // different canonical than user", repeatedly electing a follower that is in
  // no sitemap and has no inbound links. Redirect for real instead of asking.
  //
  // Every non-canonical form (an id URL, a follower part, the wrong subject)
  // reaches the slug URL in ONE 308, never a chain.
  if (trueSubject !== subject || param !== canonicalKey) {
    permanentRedirect(`/${curriculum}/${trueSubject}/questions/${canonicalKey}${qs}`);
  }
  const short = getSubjectMetadata(subject)?.shortName ?? "Methods";
  const examLabel = q.exam.examType === "EXAM_1" ? "Exam 1" : "Exam 2";
  // Section A (MCQ) and Section B restart question numbering, so "2023 Exam 2
  // Q1" names two different questions. Without the section both pages shipped
  // byte-identical titles AND descriptions while both self-canonicalising — a
  // second duplicate axis the group-leader logic does not touch.
  // Derived from the paper's SHAPE, not its examType: Foundation Exam 1 is a
  // real two-section paper, and keying off examType left 72 Foundation URLs
  // still sharing a title. One slim indexed query; this page already runs
  // several, and correctness here is the whole point of the change.
  const paperRows = await prisma.question.findMany({
    where: { examId: q.examId },
    select: { part: true, questionNumber: true },
  });
  const paperLabel = `${examLabel}${sectionSuffix(paperRows, q.part)}`;
  const canonical = `${SITE_URL}/${curriculum}/${subject}/questions/${canonicalKey}`;
  const title = `${q.exam.year} VCAA ${short} ${paperLabel} Q${q.questionNumber} — Worked Solution`;
  const description = `Step-by-step worked solution to ${q.exam.year} VCAA ${short} ${paperLabel} Question ${q.questionNumber} (${q.topic.name}). Free.`;
  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: true, follow: true },
    ...socialMeta({ title, description, url: canonical, type: "article" }),
  };
}

const questionSelect = (userId?: string) => ({
  id: true,
  questionNumber: true,
  part: true,
  slug: true,
  marks: true,
  content: true,
  imageUrl: true,
  difficulty: true,
  examId: true,
  exam: { select: { year: true, examType: true, pdfUrl: true } },
  topic: { select: { name: true, slug: true } },
  subject: { select: { slug: true } },
  subtopics: { select: { name: true } },
  solution: { select: { content: true, imageUrl: true, videoUrl: true } },
  attempts: userId
    ? ({ where: { userId }, select: { status: true, bookmarked: true } } as const)
    : (false as const),
} as const);

export default async function QuestionPage({ params, searchParams }: PageProps) {
  const { curriculum, subject: subjectSlug, id: param } = await params;
  const dbSubjectSlug = getDbSubjectSlug(subjectSlug);
  const id = await resolveQuestionId(param, dbSubjectSlug);
  if (!id) notFound();
  const { from } = await searchParams;

  // Parallel: fetch question metadata (lightweight) + auth
  const [questionMeta, supabaseResult] = await Promise.all([
    prisma.question.findUnique({
      where: { id },
      select: { id: true, questionNumber: true, part: true, examId: true },
    }),
    createClient().then((s) => s.auth.getUser()),
  ]);
  if (!questionMeta) notFound();

  const user = supabaseResult.data.user;
  const select = questionSelect(user?.id);

  // Fetch full question data + sibling parts in parallel if multi-part
  const isSectionB = questionMeta.part !== null;
  const question = isSectionB
    ? await prisma.question.findUnique({ where: { id }, select })
    : await prisma.question.findUnique({ where: { id }, select });

  if (!question) notFound();

  // Mirror of the generateMetadata cross-subject redirect. It fires below,
  // together with the slug redirect, so a wrong-subject id URL still reaches
  // its slug in ONE 308. In production the page body can redirect before
  // generateMetadata does, so this copy must be just as direct.
  const trueSubjectSlug =
    (question.subject ? getUrlSubjectSlug(question.subject.slug) : null) ?? subjectSlug;

  let parts: (typeof question)[];
  if (isSectionB) {
    // `part: { not: null }` is load-bearing: two-section papers restart
    // question numbering, so an unrelated Section A MCQ can share this
    // (examId, questionNumber) and must not be pulled in as a phantom part.
    parts = await prisma.question.findMany({
      where: {
        examId: questionMeta.examId,
        questionNumber: questionMeta.questionNumber,
        part: { not: null },
      },
      select,
      orderBy: { part: "asc" },
    });
  } else {
    parts = [question];
  }

  // `parts` uses the identical filter+order as groupLeaderId, so parts[0] IS
  // the group leader — no extra query. This mirrors the generateMetadata
  // redirect, which resolves first and is what actually serves the 308; this
  // copy is defense in depth for any path that skips metadata generation.
  // Placed before the auth/subscription work so a follower request pays for
  // nothing it is about to throw away.
  const leaderId = question.part === null ? question.id : parts[0].id;
  // The group's keyword slug sits on one of `parts` (lib/question-slug.ts).
  const canonicalKey = parts.find((p) => p.slug)?.slug ?? leaderId;
  if (trueSubjectSlug !== subjectSlug || canonicalKey !== param) {
    permanentRedirect(
      `/${curriculum}/${trueSubjectSlug}/questions/${canonicalKey}${from ? `?from=${encodeURIComponent(from)}` : ""}`
    );
  }
  const leaderPath = `/${curriculum}/${subjectSlug}/questions/${canonicalKey}`;

  const examLabel = question.exam.examType === "EXAM_1" ? "Exam 1" : "Exam 2";
  const sectionLabel: "Exam 1" | "Exam 2A" | "Exam 2B" =
    question.exam.examType === "EXAM_1"
      ? "Exam 1"
      : question.part === null
        ? "Exam 2A"
        : "Exam 2B";

  const subjectShort = getSubjectMetadata(subjectSlug)?.shortName ?? "Methods";

  // A solutions-only paper must not send VCAA's stem or figure to the client
  // at all: QuestionGroup is a client component, so anything passed to it is
  // serialised into the page source even when it is not rendered. Computed out
  // here because a hoisted function declaration cannot see the null-narrowing.
  const stripStems = isSolutionsOnlyYear(question.exam.year);
  function toGroupParts(qs: typeof parts) {
    return qs.map((q) => {
      const part = {
        id: q.id,
        questionNumber: q.questionNumber,
        part: q.part,
        marks: q.marks,
        content: q.content,
        imageUrl: q.imageUrl,
        difficulty: q.difficulty,
        solution: q.solution,
        initialStatus: q.attempts?.[0]?.status ?? null,
        initialBookmarked: q.attempts?.[0]?.bookmarked ?? false,
      };
      return stripStems ? stripVcaaContent(part) : part;
    });
  }

  // Self-marking and bookmarking are paid-only. Admins and active subscribers
  // pass; free users see locked Mark Correct / Mark Incorrect / Bookmark icons.
  const dbUser = user
    ? await prisma.user.findUnique({ where: { id: user.id }, select: { role: true } })
    : null;
  // Mark/bookmark unlocked where the user can save on this question's topic
  // ("save what you can access"): free accounts on the preview topic only.
  // Locked buttons lead where the save would work (lib/progress-lock.ts) — the
  // same rule as the past-paper page and /api/attempts.
  const savesEverywhere =
    isAdminRole(dbUser?.role) ||
    (!!user && (await hasActiveSubscription(user.id, dbSubjectSlug)));

  // Prev/next question-group navigation. Papers come in two shapes:
  // two-section (Section A MCQ + Section B extended, numbering RESTARTS
  // between sections — stay inside this question's section) and
  // single-section (ONE continuous numbering that freely interleaves
  // standalone and multi-part questions — e.g. Specialist Exam 1, where a
  // section filter would silently skip real neighbours). Detection mirrors
  // the exam page's thresholds, so fetch the paper's slim question list once
  // and compute group-leader neighbours in JS.
  const examQuestions = await prisma.question.findMany({
    where: { examId: question.examId },
    select: { id: true, questionNumber: true, part: true, slug: true },
    orderBy: [{ questionNumber: "asc" }, { part: "asc" }],
  });
  // Without the subject and section the h1 read "2023 Exam 2 — Question 1" on
  // all four subjects and on both sections of the same paper. It is also the
  // name used by the BreadcrumbList and LearningResource JSON-LD below, so it
  // is computed here — once `examQuestions` makes the paper's shape known.
  const title = `${question.exam.year} ${subjectShort} ${examLabel}${sectionSuffix(examQuestions, question.part)} — Question ${question.questionNumber}`;

  const mcqCount = examQuestions.filter((q) => q.part === null).length;
  const sectionBCount = new Set(
    examQuestions.filter((q) => q.part !== null).map((q) => q.questionNumber)
  ).size;
  const isTwoSection = mcqCount >= 10 && sectionBCount >= 2;
  const navPool = isTwoSection
    ? examQuestions.filter((q) => (q.part === null) === (question.part === null))
    : examQuestions;
  const navLeaders: { id: string; questionNumber: number }[] = [];
  const seenGroups = new Set<string>();
  for (const q of navPool) {
    const key = q.part === null ? `mcq:${q.id}` : `group:${q.questionNumber}`;
    if (seenGroups.has(key)) continue;
    seenGroups.add(key);
    navLeaders.push({ id: q.id, questionNumber: q.questionNumber });
  }
  const currentIdx = navLeaders.findIndex((l) => l.id === leaderId);
  const prevQ = currentIdx > 0 ? navLeaders[currentIdx - 1] : null;
  const nextQ =
    currentIdx >= 0 && currentIdx < navLeaders.length - 1 ? navLeaders[currentIdx + 1] : null;

  const paperSlug = examSlug(question.exam);
  const paperHref = `/${curriculum}/${subjectSlug}/exams/${paperSlug}`;
  // Resolved here rather than at the top of the function because the fallback
  // is this question's own paper — which needs the loaded question. The old
  // default pointed at /history, a robots.txt-Disallowed route, making it the
  // first in-content link a crawler met on every public question page.
  const { href: backHref, label: backLabel } = questionBackLink(
    from,
    curriculum,
    subjectSlug,
    { href: paperHref, label: "Back to paper" }
  );
  const slugOf = groupSlugLookup(examQuestions);
  const siblingHref = (qid: string) =>
    `/${curriculum}/${subjectSlug}/questions/${slugOf(qid) ?? qid}${from ? `?from=${encodeURIComponent(from)}` : ""}`;

  const subjectName = getSubjectMetadata(subjectSlug)?.displayName ?? "VCE Mathematics";
  const canonicalUrl = `${SITE_URL}${leaderPath}`;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        {
          "@type": "ListItem",
          position: 2,
          name: `${subjectName} past papers`,
          item: `${SITE_URL}/${curriculum}/${subjectSlug}/exams`,
        },
        { "@type": "ListItem", position: 3, name: title, item: canonicalUrl },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "LearningResource",
      name: title,
      url: canonicalUrl,
      learningResourceType: "Practice problem",
      educationalLevel: "VCE / Year 12",
      inLanguage: "en-AU",
      about: question.topic.name,
      isAccessibleForFree: true,
      provider: { "@type": "Organization", name: "ATAR Hero", url: SITE_URL },
    },
  ];

  return (
    <div>
      <JsonLd data={jsonLd} />
      <BackLink href={backHref} label={backLabel} className="mb-6" />

      <h1 className="text-2xl lg:text-3xl font-bold text-gray-900 dark:text-gray-100 mb-1">{title}</h1>
      <p className="text-gray-500 dark:text-gray-400 lg:text-base mb-8">
        {question.topic.name}
        {question.subtopics.length > 0 && ` · ${question.subtopics.map((s) => s.name).join(", ")}`}
      </p>

      {isSolutionsOnlyYear(question.exam.year) && (
        <SolutionsOnlyNotice
          year={question.exam.year}
          examLabel={examLabel}
          subjectDisplayName={subjectName}
          paperUrl={workingPdfUrl(question.exam.pdfUrl)}
        />
      )}

      <QuestionGroup
        year={question.exam.year}
        examType={question.exam.examType}
        sectionLabel={sectionLabel}
        topic={question.topic.name}
        subtopics={question.subtopics.map((s) => s.name)}
        parts={toGroupParts(parts)}
        solutionDisplay="inline"
        solutionsOnly={isSolutionsOnlyYear(question.exam.year)}
        {...progressLockProps({
          signedIn: !!user,
          savesEverywhere,
          topicSlug: question.topic.slug,
          freeTopicSlug: FREE_PREVIEW_TOPIC_BY_SUBJECT[dbSubjectSlug] ?? null,
          returnPath: leaderPath,
        })}
      />

      {/* Lateral navigation: neighbours in this paper + the full paper. */}
      <nav
        aria-label="More questions from this paper"
        className="mt-8 flex flex-wrap items-center gap-2"
      >
        {prevQ && (
          <Link
            href={siblingHref(prevQ.id)}
            className="inline-flex items-center rounded-xl border border-gray-200 dark:border-gray-700 px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:border-brand-300 dark:hover:border-brand-700 hover:text-brand-700 dark:hover:text-brand-300 transition-colors"
          >
            ← Question {prevQ.questionNumber}
          </Link>
        )}
        <Link
          href={paperHref}
          className="inline-flex items-center rounded-xl border border-gray-200 dark:border-gray-700 px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:border-brand-300 dark:hover:border-brand-700 hover:text-brand-700 dark:hover:text-brand-300 transition-colors"
        >
          Full {question.exam.year} {examLabel} paper
        </Link>
        {nextQ && (
          <Link
            href={siblingHref(nextQ.id)}
            className="inline-flex items-center rounded-xl border border-gray-200 dark:border-gray-700 px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:border-brand-300 dark:hover:border-brand-700 hover:text-brand-700 dark:hover:text-brand-300 transition-colors"
          >
            Question {nextQ.questionNumber} →
          </Link>
        )}
      </nav>

      {/* Anonymous SEO traffic lands here — nudge a free signup at the value
          moment (right after the worked solution). Logged-in users skip it. */}
      {!user && <SignupNudge variant="compact" className="mt-8" />}
    </div>
  );
}
