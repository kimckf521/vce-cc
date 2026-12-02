/**
 * Papers published SOLUTIONS-ONLY: ATAR Hero's own worked solutions, keyed by
 * question number, section and marks — with VCAA's question wording and
 * figures deliberately left out.
 *
 * Founder decision, 2026-10-14. The 2026 papers enter the site in their VCAA
 * release window, the moment the copyright exposure described in
 * reports/vcaa-copyright-brief-2026-07-11.md is highest. Publishing only our
 * own solutions is the reversible choice: question text can be added later if
 * VCAA grants permission, whereas a takedown would land on the whole site.
 * Students searching for these solutions already hold the paper.
 *
 * Rows for these papers carry an empty `Question.content`. The stem is OMITTED,
 * never paraphrased — a paraphrase would breach the exact-wording standard in
 * reports/MESSAGE-FOR-CLAUDE-past-paper-source-fidelity.md.
 *
 * To lift it for a year (say, once permission is granted), backfill the real
 * `content` for that paper first, THEN remove the year here. Removing it first
 * would render empty stems.
 */
export const SOLUTIONS_ONLY_YEARS: readonly number[] = [2026];

export function isSolutionsOnlyYear(year: number): boolean {
  return SOLUTIONS_ONLY_YEARS.includes(year);
}

/**
 * Years a PRACTICE surface must never draw from: the admin-testing fixture year
 * plus every solutions-only year. A question you cannot see cannot be practised,
 * so /try, topic lists, search and timed practice all exclude these.
 *
 * Public exam and question PAGES do not use this — they render solutions-only
 * papers in solutions-only mode, and the sitemap lists them so they get indexed.
 */
export const NON_PRACTICE_YEARS: readonly number[] = [9999, ...SOLUTIONS_ONLY_YEARS];

/**
 * Remove the VCAA-owned fields from a question part BEFORE it crosses into a
 * client component. Hiding them in render is not enough: QuestionGroup is a
 * client component, so every prop is serialised into the page's RSC payload.
 * Measured 2026-10-14 with a real paper flagged solutions-only — 21 of 23 stems
 * were absent from the visible page yet present verbatim in the HTML source,
 * where Google reads them and where, for copyright purposes, they are published.
 *
 * So the stem and figure are dropped server-side, and the client never holds
 * them. This keeps the guarantee even if a paper's real `content` is backfilled
 * while its year is still listed above.
 */
export function stripVcaaContent<T extends { content: string; imageUrl?: string | null }>(
  part: T
): T {
  return { ...part, content: "", imageUrl: null };
}
