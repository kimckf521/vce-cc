import { describe, expect, it } from "vitest";
import { progressLockProps } from "@/lib/progress-lock";

const base = {
  freeTopicSlug: "algebra-number-and-structure",
  returnPath: "/vce/methods/exams/2024-exam-1",
};

describe("progressLockProps", () => {
  it("anonymous on the free topic → sign up free, returning to the page", () => {
    expect(
      progressLockProps({ ...base, signedIn: false, savesEverywhere: false, topicSlug: "algebra-number-and-structure" }),
    ).toEqual({
      canTrackProgress: false,
      lockedCtaHref: "/signup?next=%2Fvce%2Fmethods%2Fexams%2F2024-exam-1",
      lockedTitle: "Sign up free to save your progress",
    });
  });

  it("anonymous on a paid topic → never promises a free account can save it", () => {
    const p = progressLockProps({ ...base, signedIn: false, savesEverywhere: false, topicSlug: "calculus" });
    expect(p).toMatchObject({ canTrackProgress: false, lockedCtaHref: "/pricing" });
    expect("lockedTitle" in p && p.lockedTitle).not.toMatch(/free/i);
  });

  it("free account: live on the free topic, upgrade elsewhere", () => {
    expect(
      progressLockProps({ ...base, signedIn: true, savesEverywhere: false, topicSlug: "algebra-number-and-structure" }),
    ).toEqual({});
    expect(progressLockProps({ ...base, signedIn: true, savesEverywhere: false, topicSlug: "calculus" })).toEqual({
      canTrackProgress: false,
      lockedCtaHref: "/pricing",
      lockedTitle: "Upgrade to save your progress",
    });
  });

  it("subscriber or admin: live everywhere", () => {
    expect(progressLockProps({ ...base, signedIn: true, savesEverywhere: true, topicSlug: "calculus" })).toEqual({});
  });

  it("subject without a free topic: anonymous goes to pricing", () => {
    expect(
      progressLockProps({ ...base, freeTopicSlug: null, signedIn: false, savesEverywhere: false, topicSlug: "x" }),
    ).toMatchObject({ lockedCtaHref: "/pricing" });
  });
});
