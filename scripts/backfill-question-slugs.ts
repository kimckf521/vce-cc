/**
 * Give every public question group its keyword slug (lib/question-slug.ts).
 *
 *   npm run backfill-question-slugs            # dry run: report only
 *   npm run backfill-question-slugs -- --write # save the new slugs
 *   npm run backfill-question-slugs -- --list  # print every new slug
 *
 * Run it after seeding new papers: until then their questions are served at
 * their id URLs, which works but is not the keyword URL.
 *
 * Only groups with NO slug are touched. An existing slug is never rewritten,
 * even if the paper's shape has since changed, because a slug is a published
 * URL. Every new slug is checked against all slugs of the same subject before
 * anything is written, and the unique (examId, slug) index backs that up.
 */
import { PrismaClient } from "@prisma/client";
import { buildQuestionSlug, questionGroupKey, slugSection } from "../lib/question-slug";

const prisma = new PrismaClient();
const WRITE = process.argv.includes("--write");

async function main() {
  const exams = await prisma.exam.findMany({
    where: { year: { not: 9999 } },
    select: {
      id: true,
      year: true,
      examType: true,
      subject: { select: { slug: true } },
      questions: {
        select: { id: true, part: true, questionNumber: true, slug: true },
        // Same order as the question page's leader election: the first row
        // of a group is its leader.
        orderBy: [{ questionNumber: "asc" }, { part: "asc" }],
      },
    },
    orderBy: [{ year: "asc" }, { examType: "asc" }],
  });

  const taken = new Map<string, Set<string>>(); // subject -> slugs in use
  const used = (subject: string) => taken.get(subject) ?? taken.set(subject, new Set()).get(subject)!;
  for (const e of exams) for (const q of e.questions) if (q.slug) used(e.subject.slug).add(q.slug);

  const updates: { id: string; slug: string; subject: string }[] = [];
  const problems: string[] = [];
  let existingGroups = 0;

  for (const exam of exams) {
    const groups = new Map<string, typeof exam.questions>();
    for (const q of exam.questions) {
      const key = questionGroupKey(q);
      groups.set(key, [...(groups.get(key) ?? []), q]);
    }
    for (const rows of Array.from(groups.values())) {
      const owners = rows.filter((r) => r.slug);
      if (owners.length > 1) problems.push(`${exam.id}: group has ${owners.length} slugs (${owners.map((o) => o.slug).join(", ")})`);
      if (owners.length > 0) {
        existingGroups++;
        continue;
      }
      const leader = rows[0];
      const slug = buildQuestionSlug(exam, slugSection(exam.questions, leader.part), leader.questionNumber);
      const inUse = used(exam.subject.slug);
      if (inUse.has(slug)) {
        problems.push(`${exam.subject.slug}/${slug}: already in use (question ${leader.id})`);
        continue;
      }
      inUse.add(slug);
      updates.push({ id: leader.id, slug, subject: exam.subject.slug });
    }
  }

  const bySubject = new Map<string, number>();
  for (const u of updates) bySubject.set(u.subject, (bySubject.get(u.subject) ?? 0) + 1);
  console.log(`Groups that already have a slug: ${existingGroups}`);
  console.log(`New slugs: ${updates.length}`, Object.fromEntries(bySubject));
  const list = process.argv.includes("--list") ? updates : updates.slice(0, 5);
  for (const u of list) console.log(`  ${u.subject}/${u.slug}  <- ${u.id}`);
  if (problems.length) {
    console.error(`\n${problems.length} problem(s); nothing written:`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  if (!WRITE) {
    console.log("\nDry run. Add --write to save.");
    return;
  }
  // Raw SQL on purpose: Prisma's update/updateMany would also set the
  // @updatedAt column, and Question.updatedAt is the sitemap's <lastmod>.
  // Adding a slug does not change the page, so it must not look like an edit
  // (the first run did exactly that to 1,511 rows on 2026-12-05 and the
  // values had to be restored). Only rows still without a slug are updated,
  // so a concurrent run cannot overwrite a slug another run just set.
  const BATCH = 200;
  let written = 0;
  for (let i = 0; i < updates.length; i += BATCH) {
    const batch = updates.slice(i, i + BATCH);
    const results = await prisma.$transaction(
      batch.map(
        (u) =>
          prisma.$executeRaw`UPDATE "Question" SET "slug" = ${u.slug} WHERE "id" = ${u.id} AND "slug" IS NULL`
      )
    );
    written += results.reduce((n, r) => n + r, 0);
  }
  console.log(`\nWrote ${written} slug(s).`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
