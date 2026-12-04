import {
  SUBJECT_URL_SLUGS,
  loadAllSubjectContent,
  loadSubjectContent,
  staticPages,
  urlsetXml,
  xmlResponse,
} from "@/lib/sitemap";

export const dynamic = "force-dynamic";

/** The files listed by the /sitemap.xml index. See lib/sitemap.ts. */
export async function GET(_req: Request, { params }: { params: { file: string } }) {
  const { file } = params;

  if (file === "pages.xml") return xmlResponse(urlsetXml(staticPages()));

  const subject = /^questions-([a-z-]+)\.xml$/.exec(file)?.[1];
  const known = file === "exams.xml" || (subject && SUBJECT_URL_SLUGS.includes(subject));
  if (!known) return new Response("Not found", { status: 404 });

  try {
    if (file === "exams.xml") {
      const subjects = await loadAllSubjectContent();
      return xmlResponse(urlsetXml(subjects.flatMap((s) => [s.landing, ...s.exams])));
    }
    const content = await loadSubjectContent(subject as string);
    return xmlResponse(urlsetXml(content.questions));
  } catch (err) {
    // 503 tells crawlers to come back later. An empty or partial file would
    // instead read as "these pages are gone".
    console.error(`[sitemap] ${file} failed to load content:`, err);
    return new Response("Sitemap temporarily unavailable", {
      status: 503,
      headers: { "Retry-After": "3600" },
    });
  }
}
