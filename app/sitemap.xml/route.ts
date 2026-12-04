import {
  SUBJECT_URL_SLUGS,
  latest,
  loadAllSubjectContent,
  sitemapFileUrl,
  sitemapIndexXml,
  xmlResponse,
} from "@/lib/sitemap";

// Built on request, so new exams and questions appear at once and the
// production build needs no database.
export const dynamic = "force-dynamic";

/**
 * /sitemap.xml: a sitemap index pointing at the split files (see lib/sitemap.ts).
 * It stays at this URL because Search Console, Bing and robots.txt already
 * point here.
 */
export async function GET() {
  try {
    const subjects = await loadAllSubjectContent();
    const examEntries = subjects.flatMap((s) => [s.landing, ...s.exams]);
    return xmlResponse(
      sitemapIndexXml([
        { url: sitemapFileUrl("pages.xml") },
        { url: sitemapFileUrl("exams.xml"), lastModified: latest(examEntries) },
        ...subjects
          .filter((s) => s.questions.length > 0)
          .map((s) => ({
            url: sitemapFileUrl(`questions-${s.urlSlug}.xml`),
            lastModified: latest(s.questions),
          })),
      ])
    );
  } catch (err) {
    // Database down: still list every file, without lastmod, rather than
    // fail the index. The content files answer 503 until it is back.
    console.error("[sitemap] index failed to load content:", err);
    return xmlResponse(
      sitemapIndexXml(
        ["pages.xml", "exams.xml", ...SUBJECT_URL_SLUGS.map((s) => `questions-${s}.xml`)].map(
          (file) => ({ url: sitemapFileUrl(file) })
        )
      )
    );
  }
}
