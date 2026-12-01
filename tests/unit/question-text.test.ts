import { describe, expect, it } from "vitest";
import { stripExtractionLabels } from "@/lib/question-text";

describe("stripExtractionLabels", () => {
  it("drops a leading 'Qn preamble:' label", () => {
    expect(stripExtractionLabels("Q7 preamble: The data in the table below")).toBe(
      "The data in the table below",
    );
    expect(stripExtractionLabels("**Q12a preamble:** The graph")).toBe("The graph");
    expect(
      stripExtractionLabels("Q10 preamble (Module 1 – Matrices): The car park"),
    ).toBe("The car park");
  });

  it("drops a leading module label", () => {
    expect(stripExtractionLabels("Module 1 - Matrices, Q2: Matrix $A$ is")).toBe("Matrix $A$ is");
    expect(stripExtractionLabels("Module 1 Matrices Q4: Five staff members")).toBe(
      "Five staff members",
    );
  });

  it("drops a 'Section B Question 3.' heading line", () => {
    expect(stripExtractionLabels("Section B Question 3.\n\nPart of the graph")).toBe(
      "Part of the graph",
    );
  });

  it("leaves ordinary stems alone", () => {
    const stems = [
      "Question 3 asks about $f(x)$.",
      "Let $f: R \\to R$, $f(x) = x^2$.",
      "The preamble: is not a label here",
      "Find the module of $z$.",
    ];
    for (const s of stems) expect(stripExtractionLabels(s)).toBe(s);
  });
});
