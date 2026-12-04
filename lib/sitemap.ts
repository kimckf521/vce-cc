import { prisma } from "@/lib/prisma";
import { SUBJECTS, getDbSubjectSlug } from "@/lib/subject-context";
import { DEFAULT_CURRICULUM_SLUG } from "@/lib/curriculum-context";
import { SITE_URL } from "@/lib/site";
import { examSlug } from "@/lib/exam-slug";

/**
 * Data and XML for the split sitemap. /sitemap.xml is an index
 * (app/sitemap.xml/route.ts) pointing at the files served by
 * app/sitemaps/[file]/route.ts:
 *
 *   /sitemaps/pages.xml                 marketing pages, tools, legal
 *   /sitemaps/exams.xml                 each subject's Past Papers page + every exam
 *   /sitemaps/questions-<subject>.xml   every question page of one subject
 *
 * One file per subject means Search Console reports indexing per subject, so
 * a drop in one subject's question pages shows up on its own line instead of
 * vanishing into one 3,000-URL total.
 *
 * `<lastmod>` is the real `updatedAt` of the rows behind each page, never the
 * request time: emitting `new Date()` teaches Google to ignore lastmod
 * entirely. `<changefreq>` and `<priority>` are left out because Google
 * ignores both.
 *
 * Excluded by design: topic / practice / dashboard pages (still behind auth)
 * and the drill-bank `questions/set/:id` pages (page-level noindex).
 */

/**
 * The date the RENDERED OUTPUT of the content pages last changed materially —
 * not the date any row changed. On 2026-09-02 worked solutions moved out of a
 * click-to-open modal into server-rendered inline markup, so what Google can
 * read on these pages changed completely while every `updatedAt` stayed put.
 * Without a floor, the sitemap told Google nothing had changed since July and
 * gave it no reason to re-crawl and re-open stale duplicate clusters.
 *
 * Bump this ONLY when the rendered output genuinely changes. Never mass-touch
 * `updatedAt` in the database to fake freshness — that destroys the only real
 * per-row signal and teaches Google to distrust lastmod entirely.
 */
const CONTENT_TEMPLATE_VERSION = new Date("2026-09-02T00:00:00Z");

/** Later of a row's real mtime and the template version. */
const freshest = (d: Date) => (d > CONTENT_TEMPLATE_VERSION ? d : CONTENT_TEMPLATE_VERSION);

export type SitemapEntry = { url: string; lastModified?: Date };

const STATIC_PATHS = [
  "/",
  // Per-subject marketing landing pages.
  "/methods",
  "/specialist",
  "/general",
  "/foundation",
  "/pricing",
  // Free-tools hub and the tools it links. The countdown's /embed variant is
  // deliberately absent (noindex, chrome-less duplicate).
  "/tools",
  "/tools/study-score-calculator",
  "/tools/exam-countdown",
  // Teacher landing only: the apply + verify sub-pages are account-scoped
  // and carry page-level noindex.
  "/teachers",
  "/faqs",
  "/about",
  "/privacy",
  "/terms",
];

export function staticPages(): SitemapEntry[] {
  return STATIC_PATHS.map((path) => ({ url: `${SITE_URL}${path}` }));
}

/**
 * Public URL of a question page: its group's keyword slug
 * (lib/question-slug.ts), or the leader's id for a group seeded since the
 * last slug backfill. The one place question URLs are built here.
 */
export function questionUrl(subjectUrlSlug: string, slugOrId: string): string {
  return `${SITE_URL}/${DEFAULT_CURRICULUM_SLUG}/${subjectUrlSlug}/questions/${slugOrId}`;
}

export type SubjectContent = {
  urlSlug: string;
  /** The subject's Past Papers landing page; lastModified absent when it has no questions. */
  landing: SitemapEntry;
  exams: SitemapEntry[];
  questions: SitemapEntry[];
};

/**
 * Every public content URL of one subject. Pulled from the DB so new exams
 * and questions appear automatically.
 */
export async function loadSubjectContent(urlSlug: string): Promise<SubjectContent> {
  const dbSlug = getDbSubjectSlug(urlSlug);
  const base = `${SITE_URL}/${DEFAULT_CURRICULUM_SLUG}/${urlSlug}`;

  const [rows, examRows] = await Promise.all([
    prisma.question.findMany({
      where: { exam: { subject: { slug: dbSlug }, year: { not: 9999 } } },
      select: {
        id: true,
        examId: true,
        questionNumber: true,
        part: true,
        slug: true,
        updatedAt: true,
        // Worked solutions live on their own row and are edited through
        // their own admin path — a solution fix must bump lastmod even
        // when the question text is untouched.
        solution: { select: { updatedAt: true } },
        exam: { select: { year: true, examType: true } },
      },
      orderBy: [{ questionNumber: "asc" }, { part: "asc" }],
    }),
    // Exams are seeded from the EXAM rows, not from questions: a paper
    // published ahead of its sitting has zero questions, and deriving the
    // exam list from questions would silently omit exactly the URLs that most
    // need to be crawled early. Questions then refine lastMod where they exist.
    prisma.exam.findMany({
      where: { subject: { slug: dbSlug }, year: { not: 9999 } },
      select: { id: true, year: true, examType: true, createdAt: true },
    }),
  ]);

  const examMeta = new Map<string, { slug: string; lastMod: Date }>();
  for (const e of examRows) examMeta.set(e.id, { slug: examSlug(e), lastMod: e.createdAt });

  // Multi-part (Section B) questions share one page: every part's URL renders
  // the whole group, so only the GROUP LEADER (first part by part order) is
  // listed — the other parts canonicalise to it. Listing every part would
  // hand Google 3-4 competing near-duplicates per question.
  const groupLeaders = new Map<string, { id: string; slug: string | null; lastMod: Date }>();
  let subjectLastMod: Date | null = null;

  for (const row of rows) {
    const updatedAt =
      row.solution && row.solution.updatedAt > row.updatedAt
        ? row.solution.updatedAt
        : row.updatedAt;
    if (!subjectLastMod || updatedAt > subjectLastMod) subjectLastMod = updatedAt;

    const em = examMeta.get(row.examId);
    if (!em) examMeta.set(row.examId, { slug: examSlug(row.exam), lastMod: updatedAt });
    else if (updatedAt > em.lastMod) em.lastMod = updatedAt;

    // MCQs (part=null) are their own group; Section B groups by
    // (examId, questionNumber). Rows arrive ordered by part, so the first
    // row seen for a key is the leader.
    const key =
      row.part === null ? `${row.examId}::mcq::${row.id}` : `${row.examId}::${row.questionNumber}`;
    const g = groupLeaders.get(key);
    if (!g) groupLeaders.set(key, { id: row.id, slug: row.slug, lastMod: updatedAt });
    else {
      if (updatedAt > g.lastMod) g.lastMod = updatedAt;
      // The slug sits on one row of the group, not necessarily the first.
      if (!g.slug && row.slug) g.slug = row.slug;
    }
  }

  return {
    urlSlug,
    landing: {
      url: `${base}/exams`,
      ...(subjectLastMod ? { lastModified: freshest(subjectLastMod) } : {}),
    },
    exams: Array.from(examMeta.values()).map(({ slug, lastMod }) => ({
      url: `${base}/exams/${slug}`,
      lastModified: freshest(lastMod),
    })),
    questions: Array.from(groupLeaders.values()).map(({ id, slug, lastMod }) => ({
      url: questionUrl(urlSlug, slug ?? id),
      lastModified: freshest(lastMod),
    })),
  };
}

export async function loadAllSubjectContent(): Promise<SubjectContent[]> {
  return Promise.all(SUBJECTS.map((s) => loadSubjectContent(s.urlSlug)));
}

export const SUBJECT_URL_SLUGS: string[] = SUBJECTS.map((s) => s.urlSlug);

export const sitemapFileUrl = (file: string) => `${SITE_URL}/sitemaps/${file}`;

export function latest(entries: SitemapEntry[]): Date | undefined {
  let max: Date | undefined;
  for (const e of entries) {
    if (e.lastModified && (!max || e.lastModified > max)) max = e.lastModified;
  }
  return max;
}

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const lastmodTag = (d?: Date) => (d ? `<lastmod>${d.toISOString()}</lastmod>` : "");

export function urlsetXml(entries: SitemapEntry[]): string {
  const body = entries
    .map((e) => `<url><loc>${escapeXml(e.url)}</loc>${lastmodTag(e.lastModified)}</url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export function sitemapIndexXml(files: { url: string; lastModified?: Date }[]): string {
  const body = files
    .map((f) => `<sitemap><loc>${escapeXml(f.url)}</loc>${lastmodTag(f.lastModified)}</sitemap>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`;
}

export function xmlResponse(xml: string, status = 200): Response {
  return new Response(xml, {
    status,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      // Same as Next's built-in sitemap route: always revalidate.
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
