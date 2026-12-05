# Brief: fix reasoning/working defects in ATAR Hero's stored past-paper solutions

ATAR Hero (atarhero.com.au) publishes VCE maths past papers with **our own worked solutions**. A July 2026 audit
flagged stored solutions whose working or reasoning is defective (final answer usually right, working wrong,
garbled, incomplete or misleading). Your job: for each item in your batch, decide whether the solution needs a
fix, and if so write the corrected solution.

Folder: `/private/tmp/claude-501/-Volumes-Extreme-Claude-VCE-Claude/14056f03-b128-4834-afc1-d34a5eaefe46/scratchpad/fix183/`
Input: `in/batch-N.json` — per item: ids, `questionContent` (our stored transcription), `currentSolution`,
`auditDetails` (the auditor's finding — a CLAIM to check, not truth), `officialQuestionPdf`, `officialReport`
(VCAA examiners' report PDF).

## Steps per item
1. Read the official question in the PDF (render only the pages you need: `pdftoppm -r 110 -f P -l P -png`
   into a temp folder of your own; `pdftotext -layout` to find the page). Figures/graphs come from the page image.
2. Solve it yourself; check numbers with Python/sympy (`python3 -I`, scripts in your own temp folder).
3. Check the official report's answer for that item.
4. Read `currentSolution` and the audit finding. Decide:
   - `FIX` — the working/reasoning is wrong, garbled, misleading, missing a step the marks require, or the final
     answer is wrong. Write `newSolution`.
   - `NO_CHANGE` — the audit claim is wrong, or the issue is purely cosmetic and the solution is correct and
     adequate for the marks. Give the reason.
   - `NEEDS_FOUNDER` — the problem is in the QUESTION transcription/figure, not the solution, or something you
     cannot resolve (explain). Do not edit question text.

## How to write `newSolution`
- **Minimal, surgical edit of the current solution** when most of it is fine: keep its structure, style and
  correct lines; change only what is wrong. Rewrite fully only when the current solution is beyond repair.
- Keep the current format conventions: extended response uses `**Step N** *(k mark)*` blocks whose marks sum to
  the item's marks (if the current solution already uses them); MCQ (part null on Section A / multiple-choice
  papers) must START with `**Answer: X**` (keep the letter matching the official answer), then concise working,
  referring to other options by letter only.
- LaTeX: `$...$` inline, `$$...$$` display, `\dfrac`. Must parse in KaTeX — check every math segment with
  node + `/Volumes/Extreme/Claude/VCE-Claude/atar-hero/node_modules/katex` (renderToString, throwOnError).
- Money: `\$123` in prose outside maths only; never `\$` inside `$...$`; never a bare `$123`.
- Calculator papers: "Using CAS / technology" for calculator steps; Exam 1 (no-calc, Methods/Specialist): by hand.
- Write in your own words. **Never copy sentences from the VCAA examiners' report** (copyright). Short
  mathematical expressions are fine.
- Text-only sketch answers: describe the key features (intercepts, endpoints with open/closed, turning points,
  asymptotes, shape) correctly and completely for the marks.

## Output
Write `out/batch-N.json`: an array, one object per input item, same order:
`{"questionId", "label": "<subject> <year> E<n> Q<num><part>", "decision": "FIX|NO_CHANGE|NEEDS_FOUNDER",
"officialAnswer": "...", "yourAnswer": "...", "reason": "1-3 sentences: what was wrong / why no change",
"newSolution": "full markdown or null"}`

Do not touch any repository file or database. Only write `out/batch-N.json` and your own temp files.
Final reply: counts by decision, and one line per FIX where the FINAL ANSWER changed, and per NEEDS_FOUNDER.
