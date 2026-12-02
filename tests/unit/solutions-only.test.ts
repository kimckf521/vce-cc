import { describe, it, expect } from "vitest";
import {
  SOLUTIONS_ONLY_YEARS,
  NON_PRACTICE_YEARS,
  isSolutionsOnlyYear,
  stripVcaaContent,
} from "@/lib/solutions-only";

describe("solutions-only years", () => {
  it("flags 2026 and leaves published past papers alone", () => {
    expect(isSolutionsOnlyYear(2026)).toBe(true);
    expect(isSolutionsOnlyYear(2025)).toBe(false);
    expect(isSolutionsOnlyYear(2016)).toBe(false);
  });

  it("keeps practice surfaces away from fixtures AND solutions-only papers", () => {
    // A question with no stem cannot be practised, so /try, topics, search and
    // timed practice must never draw from these years.
    expect(NON_PRACTICE_YEARS).toContain(9999);
    for (const y of SOLUTIONS_ONLY_YEARS) expect(NON_PRACTICE_YEARS).toContain(y);
  });
});

describe("stripVcaaContent", () => {
  const part = {
    id: "q1",
    questionNumber: 5,
    part: "a",
    marks: 3,
    content: "Let $f(x) = x^2$. Find the derivative.",
    imageUrl: "function:{...}",
    solution: { content: "**Answer: C** — our own working." },
  };

  it("removes the stem and the figure", () => {
    const out = stripVcaaContent(part);
    expect(out.content).toBe("");
    expect(out.imageUrl).toBeNull();
  });

  it("keeps everything a student needs to check their paper", () => {
    const out = stripVcaaContent(part);
    expect(out.questionNumber).toBe(5);
    expect(out.part).toBe("a");
    expect(out.marks).toBe(3);
    expect(out.solution).toEqual(part.solution);
  });

  it("leaves no trace of the stem anywhere in the serialised props", () => {
    // The real failure this guards: QuestionGroup is a client component, so its
    // props are serialised into the page source. Hiding the stem in render left
    // 21 of 23 stems readable in the HTML; removing it from the props does not.
    expect(JSON.stringify(stripVcaaContent(part))).not.toContain("Find the derivative");
  });

  it("does not mutate the original row", () => {
    stripVcaaContent(part);
    expect(part.content).toContain("Find the derivative");
  });
});
