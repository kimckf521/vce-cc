// Validate out/<PAPER>.json drafts: structure, marks, step marks, MCQ header,
// money format, KaTeX parse, and verbatim overlap with the paper text.
// Usage: node validate.cjs <vcaa2026 dir> [PAPER ...]
const fs = require("fs");
const path = require("path");
const katex = require("/Volumes/Extreme/Claude/VCE-Claude/atar-hero/node_modules/katex");

const dir = process.argv[2];
const TOTALS = {
  "2026-Math-Methods-1": { total: 40, sections: false },
  "2026-Math-Methods-2": { total: 80, sections: true, A: 20 },
  "2026-Specialist-Maths-1": { total: 40, sections: false },
  "2026-Specialist-Maths-2": { total: 80, sections: true, A: 20 },
  "2026-General-Maths-1": { total: 40, sections: false, allMcq: true },
  "2026-General-Maths-2": { total: 60, sections: false },
  "2026-Foundation-Maths": { total: 80, sections: true, A: 20 },
};
const papers = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(TOTALS);

function mathSegments(s) {
  // Split markdown into math segments ($$...$$ and $...$), ignoring escaped \$.
  const segs = [];
  const re = /\$\$([\s\S]+?)\$\$|(?<!\\)\$((?:\\\$|[^$])+?)(?<!\\)\$/g;
  let m;
  while ((m = re.exec(s))) segs.push({ tex: m[1] ?? m[2], display: !!m[1] });
  return segs;
}

function words(s) {
  return s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
}

let failed = 0;
for (const paper of papers) {
  const cfg = TOTALS[paper];
  const file = path.join(dir, "out", paper + ".json");
  if (!fs.existsSync(file)) { console.log(`${paper}: (no draft yet)`); continue; }
  const items = JSON.parse(fs.readFileSync(file, "utf8"));
  const txtWords = words(fs.readFileSync(path.join(dir, "txt", paper + ".txt"), "utf8"));
  const grams = new Set();
  const N = 8;
  for (let i = 0; i + N <= txtWords.length; i++) grams.add(txtWords.slice(i, i + N).join(" "));

  const problems = [];
  let total = 0, totalA = 0;
  const seen = new Set();
  for (const it of items) {
    const id = `${it.section ?? "-"}${it.questionNumber}${it.part ? "." + it.part : ""}`;
    const p = (msg) => problems.push(`${id}: ${msg}`);
    total += it.marks;
    if (seen.has(id)) p("duplicate item");
    seen.add(id);
    const isMcq = cfg.allMcq || (cfg.sections && it.section === "A");
    if (cfg.sections && !["A", "B"].includes(it.section)) p("section must be A/B");
    if (!cfg.sections && it.section !== null) p("section must be null");
    if (it.section === "A") totalA += it.marks;
    // The site has no section column: on two-section papers part=null means MCQ.
    if (cfg.sections && it.section === "B" && it.part === null) p("Section B item with part=null would be read as an MCQ");
    if (!["EASY", "MEDIUM", "HARD"].includes(it.difficulty)) p("bad difficulty");
    if (!it.topicSlug) p("missing topicSlug");
    if (it.part !== null && !/^[a-z](\.(i|ii|iii|iv|v|vi))?$/.test(it.part)) p(`odd part label ${it.part}`);
    const sol = it.solution || "";
    if (isMcq) {
      if (it.part !== null || it.marks !== 1) p("MCQ must be part=null marks=1");
      const m = sol.match(/^\*\*Answer: ([A-E])\*\*/);
      if (!m) p("MCQ solution must start with **Answer: X**");
      else if (String(it.answer).trim()[0] !== m[1]) p(`answer field ${it.answer} != header ${m[1]}`);
    } else {
      const steps = [...sol.matchAll(/\*\*Step \d+\*\* \*\((\d+) marks?\)\*/g)].map((x) => +x[1]);
      const sum = steps.reduce((a, b) => a + b, 0);
      if (!steps.length) p("no **Step N** *(k mark)* blocks");
      else if (sum !== it.marks) p(`step marks ${sum} != marks ${it.marks}`);
    }
    // Money: \$ must not sit inside math; a bare $<digit> outside math is suspicious.
    for (const seg of mathSegments(sol)) {
      if (seg.tex.includes("\\$")) p(`\\$ inside math: ${seg.tex.slice(0, 40)}`);
      try { katex.renderToString(seg.tex, { displayMode: seg.display, throwOnError: true }); }
      catch (e) { p(`KaTeX: ${e.message.slice(0, 90)} in ${seg.tex.slice(0, 50)}`); }
    }
    const outside = sol.replace(/\$\$[\s\S]+?\$\$/g, "").replace(/(?<!\\)\$(?:\\\$|[^$])+?(?<!\\)\$/g, "");
    if (/(?<!\\)\$\s?\d/.test(outside)) p("bare $<number> outside math (unescaped money?)");
    // Copyright: any 8-word run shared with the paper text.
    const sw = words(sol);
    const hits = [];
    for (let i = 0; i + N <= sw.length; i++) {
      const g = sw.slice(i, i + N).join(" ");
      if (grams.has(g)) hits.push(g);
    }
    if (hits.length) p(`shares ${hits.length} 8-word run(s) with paper, e.g. "${hits[0]}"`);
  }
  if (total !== cfg.total) problems.push(`TOTAL marks ${total} != ${cfg.total}`);
  if (cfg.sections && totalA !== cfg.A) problems.push(`Section A marks ${totalA} != ${cfg.A}`);
  const lowConf = items.filter((i) => i.confidence !== "high").map((i) => `${i.section ?? "-"}${i.questionNumber}${i.part ? "." + i.part : ""}(${i.confidence})`);
  console.log(`${paper}: ${items.length} items, ${total}/${cfg.total} marks, ${problems.length} problem(s)` +
    (lowConf.length ? `; not-high confidence: ${lowConf.join(", ")}` : ""));
  for (const x of problems) console.log("   - " + x);
  failed += problems.length;
}
process.exit(failed ? 1 : 0);
