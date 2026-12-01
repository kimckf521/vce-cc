/**
 * Display-time cleanup for question stems.
 *
 * The extraction pipeline left internal labels at the START of some stored
 * question texts (about 350 rows, Dec 2026), e.g.
 *   "Q7 preamble: The data in the table below…"
 *   "Module 1 - Matrices, Q2: Matrix A = …"
 *   "Section B Question 3.\n\nPart of the graph…"
 * The card header already shows the year, section and question number, so the
 * label is noise (and confusing: "Module 1 Q4" on a card headed "Q13").
 *
 * Stripped only at render time — the stored text stays untouched, per the
 * source-fidelity rule that DB question text is changed only with founder
 * sign-off. Only a leading label is removed; text later in the stem is left
 * alone.
 */
const LEADING_LABELS: RegExp[] = [
  // "Q7 preamble:" / "**Q12a preamble:**" / "Q10 preamble (Module 1 – Matrices):"
  /^\s*(?:\*\*)?Q\d+[a-z]?\s+preamble(?:\s*\([^)\n]{0,60}\))?:\s*(?:\*\*)?\s*/i,
  // "Module 1 - Matrices, Q2:" / "Module 1 Matrices Q4:"
  /^\s*(?:\*\*)?Module\s+\d+\s*[-–—:]?\s*[A-Za-z][A-Za-z &]{0,40},?\s*Q\d+[a-z]?:\s*(?:\*\*)?\s*/i,
  // "Section B Question 3." on its own line (a heading, not a sentence)
  /^\s*(?:\*\*)?(?:Section\s+[AB]\s+)?Question\s+\d+\.?(?:\*\*)?[ \t]*\n+/i,
];

export function stripExtractionLabels(content: string): string {
  let out = content;
  for (const re of LEADING_LABELS) out = out.replace(re, "");
  return out;
}
