import { describe, it, expect } from "vitest";
import { canEmbedDocument, isRehostedVcaaCopy, isVcaaSiteUrl, workingPdfUrl, VCAA_SITE_DOWN } from "@/lib/vcaa-status";

const SUPA = "https://seouzwjvrptwpvhubxui.supabase.co/storage/v1/object/public";

describe("vcaa-status", () => {
  it("flags our re-hosted exam and examiner-report copies", () => {
    expect(isRehostedVcaaCopy(`${SUPA}/exams/vce-general/2019/2019-gm1.pdf`)).toBe(true);
    expect(isRehostedVcaaCopy(`${SUPA}/solutions/vce-specialist/2024/2024-sm2-sol.pdf`)).toBe(true);
    expect(workingPdfUrl(`${SUPA}/exams/vce-general/2019/2019-gm1.pdf`)).toBeNull();
  });

  it("does not flag other storage buckets or official links", () => {
    expect(isRehostedVcaaCopy(`${SUPA}/extraction/jobs/x.png`)).toBe(false);
    expect(isRehostedVcaaCopy("https://www.vic.gov.au/vcaa-examinations-2026")).toBe(false);
    expect(isRehostedVcaaCopy("not a url")).toBe(false);
    expect(isRehostedVcaaCopy(null)).toBe(false);
    const official = "https://www.vic.gov.au/sites/default/files/2026-11/2026-mm1.pdf";
    expect(workingPdfUrl(official)).toBe(official);
  });

  it("hides VCAA-site links only while the site is down", () => {
    const vcaa = "https://www.vcaa.vic.edu.au/Documents/exams/mathematics/2019/2019mm1.pdf";
    expect(isVcaaSiteUrl(vcaa)).toBe(true);
    expect(workingPdfUrl(vcaa)).toBe(VCAA_SITE_DOWN ? null : vcaa);
  });
});

describe("canEmbedDocument", () => {
  it("vic.gov.au refuses framing (X-Frame-Options: SAMEORIGIN), so it opens in a tab", () => {
    expect(canEmbedDocument("https://www.vic.gov.au/sites/default/files/2026-11/2026-Math-Methods-1.pdf")).toBe(false);
  });
  it("a Word report never renders inline", () => {
    expect(canEmbedDocument("https://example.org/report.docx")).toBe(false);
  });
  it("other PDFs can be framed", () => {
    expect(canEmbedDocument("https://www.vcaa.vic.edu.au/Documents/exams/mathematics/2024/2024-mm1.pdf")).toBe(true);
  });
  it("junk is not embeddable", () => {
    expect(canEmbedDocument("not a url")).toBe(false);
  });
});
