/**
 * VCAA website availability.
 *
 * vcaa.vic.edu.au has been offline since a security incident on 11 Nov 2026
 * (it serves a maintenance page; deep links such as past-paper PDFs 404).
 * VCAA publishes the 2026 exams on a temporary official page on vic.gov.au.
 *
 * While VCAA_SITE_DOWN is true, links to vcaa.vic.edu.au are swapped for the
 * temporary page and dead PDF links are hidden. When VCAA is back, flip the
 * flag to false — nothing else needs to change. (Links only ever point at
 * VCAA's own official pages; re-hosted copies are filtered out below.)
 */
export const VCAA_SITE_DOWN = true;
export const VCAA_DOWN_SINCE_LABEL = "11 November 2026";
export const VCAA_HOME_URL = "https://www.vcaa.vic.edu.au";
export const VCAA_TEMP_URL = "https://www.vic.gov.au/vcaa-examinations-2026";

/** Where "visit VCAA" links should point right now. */
export function vcaaHomeHref(): string {
  return VCAA_SITE_DOWN ? VCAA_TEMP_URL : VCAA_HOME_URL;
}

/** True when a URL is hosted on the (currently offline) VCAA website. */
export function isVcaaSiteUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname;
    return host === "vcaa.vic.edu.au" || host.endsWith(".vcaa.vic.edu.au");
  } catch {
    return false;
  }
}

/**
 * True for our own Supabase Storage copies of VCAA papers / examiner reports
 * (the `exams` and `solutions` buckets, populated by scripts/upload-*.ts).
 * Those buckets were made private on 2026-12-02: the copyright posture is to
 * link only to VCAA's own official pages, never to re-hosted copies. Older
 * Exam.pdfUrl / Exam.answerUrl rows still hold these URLs, so they're filtered
 * here rather than rewritten.
 */
export function isRehostedVcaaCopy(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return (
      u.hostname.endsWith(".supabase.co") &&
      /^\/storage\/v1\/object\/(public|sign)\/(exams|solutions)\//.test(u.pathname)
    );
  } catch {
    return false;
  }
}

/**
 * Can this official document be shown inside our own page (an <iframe>)?
 * vic.gov.au — VCAA's temporary exams page, which hosts the 2026 papers and
 * the Foundation reports — sends `X-Frame-Options: SAMEORIGIN` (checked
 * 2026-12-02), so the browser would show a blank frame; a .docx never renders
 * inline. Those open in their own tab instead.
 */
export function canEmbedDocument(url: string): boolean {
  try {
    const u = new URL(url);
    if (!/\.pdf$/i.test(u.pathname)) return false;
    return !(u.hostname === "vic.gov.au" || u.hostname.endsWith(".vic.gov.au"));
  } catch {
    return false;
  }
}

/**
 * An exam PDF / examiner-report link we can show, or null when it points at
 * the offline VCAA site or at a re-hosted copy.
 */
export function workingPdfUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (VCAA_SITE_DOWN && isVcaaSiteUrl(url)) return null;
  if (isRehostedVcaaCopy(url)) return null;
  return url;
}
