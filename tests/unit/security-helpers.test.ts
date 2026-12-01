import { describe, it, expect, afterEach } from "vitest";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { isFreePracticeItemType } from "@/lib/practice-gate";
import { safeUrl } from "@/components/MathContent";
import { socialMeta } from "@/lib/social-meta";

describe("isAuthorizedCron", () => {
  const original = process.env.CRON_SECRET;
  afterEach(() => {
    process.env.CRON_SECRET = original;
  });

  it("fails closed when CRON_SECRET is unset", () => {
    delete process.env.CRON_SECRET;
    expect(isAuthorizedCron("Bearer ")).toBe(false);
    expect(isAuthorizedCron(null)).toBe(false);
  });

  it("accepts only the exact bearer token", () => {
    process.env.CRON_SECRET = "s3cret";
    expect(isAuthorizedCron("Bearer s3cret")).toBe(true);
    expect(isAuthorizedCron("Bearer s3cre")).toBe(false);
    expect(isAuthorizedCron("Bearer s3cretX")).toBe(false);
    expect(isAuthorizedCron("s3cret")).toBe(false);
  });
});

describe("isFreePracticeItemType", () => {
  it("mirrors the free practice modes", () => {
    expect(isFreePracticeItemType("mathematical-methods", "SHORT_ANSWER")).toBe(true);
    expect(isFreePracticeItemType("mathematical-methods", "EXTENDED_RESPONSE")).toBe(false);
    expect(isFreePracticeItemType("mathematical-methods", "MCQ")).toBe(false);
    expect(isFreePracticeItemType("vce-general", "MCQ")).toBe(true);
    expect(isFreePracticeItemType("vce-general", "EXTENDED_RESPONSE")).toBe(false);
    expect(isFreePracticeItemType("vce-foundation", "EXTENDED_ANSWER")).toBe(true);
    expect(isFreePracticeItemType("unknown-subject", "MCQ")).toBe(false);
  });
});

describe("safeUrl (markdown links/images)", () => {
  it("blocks script URLs", () => {
    expect(safeUrl("javascript:alert(1)")).toBe("");
    expect(safeUrl("  JavaScript:alert(1)")).toBe("");
    expect(safeUrl("vbscript:x")).toBe("");
    expect(safeUrl("data:text/html,<script>")).toBe("");
  });
  it("keeps the URLs content uses", () => {
    for (const u of [
      "https://example.com/a.png",
      "http://x.y",
      "mailto:support@atarhero.com.au",
      "/vce/methods/exams",
      "#q1",
      "figure.png",
      "data:image/png;base64,AAAA",
    ]) {
      expect(safeUrl(u)).toBe(u);
    }
  });
});

describe("socialMeta", () => {
  it("keeps the share image and gives twitter the page title", () => {
    const m = socialMeta({ title: "T", description: "D", url: "/x", type: "article" });
    const og = m.openGraph as { images: unknown[]; title: string; url: string };
    expect(og.images.length).toBe(1);
    expect(og.title).toBe("T");
    expect(og.url).toBe("/x");
    expect((m.twitter as { title: string }).title).toBe("T");
  });
});
