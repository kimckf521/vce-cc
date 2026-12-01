/**
 * VCAA website availability.
 *
 * vcaa.vic.edu.au has been offline since a security incident on 11 Nov 2026
 * (it serves a maintenance page; deep links such as past-paper PDFs 404).
 * VCAA publishes the 2026 exams on a temporary official page on vic.gov.au.
 *
 * While VCAA_SITE_DOWN is true, links to vcaa.vic.edu.au are swapped for the
 * temporary page and dead PDF links are hidden. When VCAA is back, flip the
 * flag to false — nothing else needs to change. (No VCAA PDFs are re-hosted
 * here: links only ever point at VCAA's own official pages.)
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

/** An exam PDF link that currently works, or null when it points at the offline VCAA site. */
export function workingPdfUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (VCAA_SITE_DOWN && isVcaaSiteUrl(url)) return null;
  return url;
}
