# Brief: independently check proposed fixes to stored past-paper solutions

Folder: `/private/tmp/claude-501/-Volumes-Extreme-Claude-VCE-Claude/14056f03-b128-4834-afc1-d34a5eaefe46/scratchpad/fix183/`
Inputs for batch N: `in/batch-N.json` (question, current solution, audit finding, official PDF + examiners'
report paths) and `out/batch-N.json` (a fixer's decisions; `newSolution` for FIX items). Style rules are in
`BRIEF.md` — read it.

For EVERY item with decision FIX:
1. Solve the item yourself from the official paper (render the page with `pdftoppm -r 110 -f P -l P -png` into a
   temp folder of your own) and check the official report's answer. Verify numbers with Python (`python3 -I`).
2. Check `newSolution`: final answer correct (matches official); every line of working mathematically valid; the
   audit defect is actually fixed; no NEW error introduced; complete enough for the marks; step marks (if used)
   sum to the item's marks; MCQ starts with `**Answer: X**` with the right letter; KaTeX parses (node +
   `/Volumes/Extreme/Claude/VCE-Claude/atar-hero/node_modules/katex`); money `\$` only outside maths; no
   sentences copied from the examiners' report.
3. For NO_CHANGE items: read the current solution and the audit finding; if you believe the current solution IS
   wrong/misleading (not merely cosmetic), report it.

Write `verify/batch-N.json`: `{"batch": N, "checked": n, "issues": [{"questionId", "label", "severity":
"high|medium|low", "problem": "...", "fixedSolution": "full corrected markdown or null"}]}`. Only real
problems; no style preferences. high = wrong answer or invalid maths; medium = misleading/incomplete working;
low = minor.

Do not modify `in/` or `out/`, any repository file or the database. Final reply: issue counts by severity and
one line per high/medium issue.
