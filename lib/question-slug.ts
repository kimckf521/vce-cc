import { isTwoSectionPaper, type PaperRow } from "@/lib/exam-structure";

/**
 * Keyword slugs for public question pages:
 *
 *   /vce/methods/questions/2023-exam-2-section-b-q3
 *
 * Grammar: `{year}-exam-{1|2}[-section-{a|b}]-q{n}`. The subject is NOT in the
 * slug: it is already a path segment, and repeating it would open a second
 * duplicate axis. Unique per subject (checked on all 1,511 question groups).
 *
 * The slug is STORED on the question row (`Question.slug`) and never
 * recomputed: the section segment comes from `isTwoSectionPaper`, a threshold
 * on the whole paper's row counts, so a re-extraction that adds or drops a few
 * rows could otherwise move a question's URL while the question itself did not
 * change. `scripts/backfill-question-slugs.ts` assigns slugs to groups that
 * have none and never rewrites an existing one.
 *
 * One slug per question GROUP (an MCQ, or all parts of one Section B
 * question), stored on the group leader as elected at backfill time. Readers
 * must take the group's slug from whichever row carries it, not assume the
 * current leader has it.
 */

/**
 * Anchored and strict: `q0005` or `q005` would otherwise make an unbounded
 * duplicate space, and the DB lookup compares the stored string exactly, so a
 * well-formed slug with the wrong section segment still 404s.
 */
export const QUESTION_SLUG_RE = /^(\d{4})-exam-([12])(?:-section-([ab]))?-q([1-9]\d?)$/;

/** True when a route param is shaped like a question slug (a cuid never is: it starts with a letter). */
export function isQuestionSlug(param: string): boolean {
  const m = QUESTION_SLUG_RE.exec(param);
  // Year 9999 is the admin-testing fixture exam, which never gets a public URL.
  return !!m && m[1] !== "9999";
}

export function buildQuestionSlug(
  exam: { year: number; examType: string },
  section: "a" | "b" | null,
  questionNumber: number
): string {
  const n = exam.examType === "EXAM_1" ? 1 : 2;
  return `${exam.year}-exam-${n}${section ? `-section-${section}` : ""}-q${questionNumber}`;
}

/** The section segment a question gets, judged from its whole paper's shape. */
export function slugSection(paperRows: PaperRow[], part: string | null): "a" | "b" | null {
  if (!isTwoSectionPaper(paperRows)) return null;
  return part === null ? "a" : "b";
}

/**
 * A question's group within its paper. MCQs (part=null) stand alone; Section B
 * parts share (examId, questionNumber). Two-section papers restart numbering,
 * so an MCQ never joins the Section B group with the same number.
 */
export function questionGroupKey(q: { id: string; part: string | null; questionNumber: number }) {
  return q.part === null ? `mcq:${q.id}` : `group:${q.questionNumber}`;
}

/**
 * From one paper's rows, a lookup from any question id to its group's slug
 * (null when the group has none yet, e.g. a paper seeded after the backfill).
 */
export function groupSlugLookup(
  rows: { id: string; part: string | null; questionNumber: number; slug: string | null }[]
): (questionId: string) => string | null {
  const slugByGroup = new Map<string, string>();
  const groupById = new Map<string, string>();
  for (const r of rows) {
    const key = questionGroupKey(r);
    groupById.set(r.id, key);
    if (r.slug) slugByGroup.set(key, r.slug);
  }
  return (questionId) => {
    const key = groupById.get(questionId);
    return (key && slugByGroup.get(key)) ?? null;
  };
}
