// Seed ATAR Hero's own worked solutions for the seven 2026 VCAA maths papers.
// Solutions-only (lib/solutions-only.ts): Question.content is "" — no VCAA text.
//
//   node seed_2026.cjs                       # dry run: checks + plan, writes nothing
//   node seed_2026.cjs --execute             # write all papers in ONE transaction
//   node seed_2026.cjs --rollback            # dry run of the rollback
//   node seed_2026.cjs --rollback --execute  # delete exactly the rows in MANIFEST_2026.json
//
// Safety:
// - APPLY aborts unless every target exam has 0 questions (nothing to overwrite).
// - Every topicSlug must exist for the exam's subject, or nothing is written.
// - The created question ids are saved to MANIFEST_2026.json; rollback deletes
//   only those ids (Solutions cascade) and refuses if any of them changed shape.
const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("/Volumes/Extreme/Claude/VCE-Claude/atar-hero/node_modules/@prisma/client");

const EXECUTE = process.argv.includes("--execute");
const ROLLBACK = process.argv.includes("--rollback");
const DIR = __dirname;
const MANIFEST = path.join(DIR, "MANIFEST_2026.json");

const PAPERS = {
  "2026-Math-Methods-1": "cmtjq025t0001jowqznuipqq8",
  "2026-Math-Methods-2": "cmtjq02gt0003jowqlidyjao6",
  "2026-Specialist-Maths-1": "cmtjq02rz0005jowqv6nrrvwp",
  "2026-Specialist-Maths-2": "cmtjq03290007jowqom0bkf3o",
  "2026-General-Maths-1": "cmtjq03ci0009jowq6m149ntr",
  "2026-General-Maths-2": "cmtjq03lx000bjowqn7bs6iwc",
  "2026-Foundation-Maths": "cmtjq03w8000djowq2xds4w2r",
};
const ONLY = process.argv.filter((a) => a.startsWith("--paper=")).map((a) => a.slice(8));

const p = new PrismaClient();

async function rollback() {
  if (!fs.existsSync(MANIFEST)) throw new Error("No MANIFEST_2026.json — nothing to roll back.");
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));
  const ids = manifest.questions.map((q) => q.id);
  const rows = await p.question.findMany({ where: { id: { in: ids } }, select: { id: true, examId: true, content: true } });
  const bad = rows.filter((r) => !Object.values(PAPERS).includes(r.examId) || r.content !== "");
  console.log(`ROLLBACK — ${ids.length} questions in manifest, ${rows.length} still present — ${EXECUTE ? "EXECUTE" : "DRY RUN"}`);
  if (bad.length) { console.log("ABORT: rows no longer match the seeded shape:", bad.map((b) => b.id)); process.exit(2); }
  if (!EXECUTE) return console.log("Dry run only.");
  const attempts = await p.attempt.count({ where: { questionId: { in: ids } } });
  if (attempts) console.log(`Note: ${attempts} student attempt(s) on these questions will be deleted with them.`);
  await p.$transaction([
    p.question.deleteMany({ where: { id: { in: ids } } }),
    p.adminActionLog.create({ data: { action: "QUESTION_DELETE", targetType: "Question", targetId: null,
      summary: `ROLLBACK: removed ${ids.length} seeded 2026 solutions-only questions`, metadata: { manifest: path.basename(MANIFEST) } } }),
  ]);
  const left = await p.question.count({ where: { id: { in: ids } } });
  console.log(`Deleted. Post-check: ${left} remaining (expected 0).`);
}

async function apply() {
  const papers = ONLY.length ? ONLY : Object.keys(PAPERS);
  const exams = await p.exam.findMany({ where: { id: { in: papers.map((k) => PAPERS[k]) } },
    select: { id: true, year: true, subjectId: true, _count: { select: { questions: true } } } });
  const examById = Object.fromEntries(exams.map((e) => [e.id, e]));
  const topics = await p.topic.findMany({ where: { subjectId: { in: exams.map((e) => e.subjectId) } }, select: { id: true, slug: true, subjectId: true } });
  const topicId = (subjectId, slug) => topics.find((t) => t.subjectId === subjectId && t.slug === slug)?.id;

  const problems = [];
  const plan = [];
  for (const paper of papers) {
    const examId = PAPERS[paper];
    const exam = examById[examId];
    if (!exam) { problems.push(`${paper}: exam ${examId} not found`); continue; }
    if (exam.year !== 2026) problems.push(`${paper}: exam year is ${exam.year}`);
    if (exam._count.questions !== 0) problems.push(`${paper}: exam already has ${exam._count.questions} questions`);
    const file = path.join(DIR, "final", paper + ".json");
    if (!fs.existsSync(file)) { problems.push(`${paper}: final/${paper}.json missing`); continue; }
    const items = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const it of items) {
      const tId = topicId(exam.subjectId, it.topicSlug);
      const label = `${paper} ${it.section ?? ""}Q${it.questionNumber}${it.part ? it.part : ""}`;
      if (!tId) problems.push(`${label}: topic ${it.topicSlug} not in subject`);
      if (!it.solution || !it.solution.trim()) problems.push(`${label}: empty solution`);
      plan.push({ paper, label, examId, subjectId: exam.subjectId, topicId: tId, it });
    }
    console.log(`${paper}: ${items.length} items, ${items.reduce((a, b) => a + b.marks, 0)} marks`);
  }
  console.log(`APPLY — ${plan.length} questions + solutions across ${papers.length} papers — ${EXECUTE ? "EXECUTE" : "DRY RUN"}`);
  if (problems.length) { console.log("ABORT: precondition failed, nothing written:\n  " + problems.join("\n  ")); process.exit(2); }
  console.log("Precondition OK: target exams are empty and every topic resolves.");
  if (!EXECUTE) return console.log("Dry run only. Re-run with --execute to write.");
  if (fs.existsSync(MANIFEST)) throw new Error("MANIFEST_2026.json already exists — roll back or move it before seeding again.");

  const created = await p.$transaction(async (tx) => {
    const out = [];
    for (const r of plan) {
      const q = await tx.question.create({
        data: {
          examId: r.examId, subjectId: r.subjectId, topicId: r.topicId,
          questionNumber: r.it.questionNumber, part: r.it.part, marks: r.it.marks,
          difficulty: r.it.difficulty, content: "",
          solution: { create: { content: r.it.solution } },
        },
        select: { id: true },
      });
      out.push({ id: q.id, paper: r.paper, label: r.label });
    }
    await tx.adminActionLog.create({ data: { action: "OTHER", targetType: "Question", targetId: null,
      summary: `Seeded ${out.length} 2026 solutions-only questions (ATAR Hero worked solutions, no VCAA text)`,
      metadata: { papers, source: "reports/content-2026-solutions" } } });
    return out;
  }, { timeout: 120000, maxWait: 20000 });
  fs.writeFileSync(MANIFEST, JSON.stringify({ createdAt: new Date().toISOString(), questions: created }, null, 2));

  // Post-check: every row present with the reviewed solution text.
  const rows = await p.question.findMany({ where: { id: { in: created.map((c) => c.id) } }, select: { id: true, solution: { select: { content: true } } } });
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  const bad = created.filter((c, i) => byId[c.id]?.solution?.content !== plan[i].it.solution);
  console.log(`Written in one transaction. Manifest: ${MANIFEST}. Post-check: ${bad.length ? "FAILED for " + bad.map((b) => b.label).join(", ") : "all " + created.length + " rows verified"}`);
}

(ROLLBACK ? rollback() : apply())
  .catch((e) => { console.error("ERROR (transaction rolled back, nothing written):", e.message); process.exitCode = 1; })
  .finally(() => p.$disconnect());
