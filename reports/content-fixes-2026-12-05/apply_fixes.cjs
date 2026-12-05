// Apply the reviewed reasoning/working fixes (solutions only). DRY RUN unless --execute.
// ROLLBACK with --rollback --execute. Aborts the whole batch if any stored solution
// differs from the version that was reviewed (or, on rollback, from what we wrote).
const { PrismaClient } = require('/Volumes/Extreme/Claude/VCE-Claude/atar-hero/node_modules/@prisma/client');
const patch = require(require('path').join(__dirname, 'PATCH_reasoning.json'));
const EXECUTE = process.argv.includes('--execute');
const ROLLBACK = process.argv.includes('--rollback');
const p = new PrismaClient();
(async () => {
  const ids = patch.map(r => r.questionId);
  const rows = await p.question.findMany({ where: { id: { in: ids } }, select: { id: true, solution: { select: { content: true } } } });
  const byId = Object.fromEntries(rows.map(r => [r.id, r]));
  const mismatches = [];
  for (const r of patch) {
    const cur = byId[r.questionId];
    if (!cur || !cur.solution) { mismatches.push(`${r.label}: row missing`); continue; }
    if (cur.solution.content !== (ROLLBACK ? r.newSolution : r.oldSolution)) mismatches.push(`${r.label}: solution differs from expected`);
  }
  console.log(`${ROLLBACK ? 'ROLLBACK' : 'APPLY'} — ${patch.length} solutions — ${EXECUTE ? 'EXECUTE' : 'DRY RUN'}`);
  if (mismatches.length) { console.log('ABORT: precondition failed, nothing written:\n  ' + mismatches.join('\n  ')); process.exit(2); }
  console.log('Precondition OK: every row matches the reviewed version.');
  if (!EXECUTE) { console.log('Dry run only. Re-run with --execute to write.'); await p.$disconnect(); return; }
  const ops = [];
  for (const r of patch) {
    ops.push(p.solution.update({ where: { questionId: r.questionId }, data: { content: ROLLBACK ? r.oldSolution : r.newSolution } }));
    ops.push(p.adminActionLog.create({ data: { action: 'QUESTION_UPDATE', targetType: 'Solution', targetId: r.questionId,
      summary: `${ROLLBACK ? 'ROLLBACK: ' : ''}Reasoning/working fix — ${r.label}`,
      metadata: { source: 'reasoningOrWorking axis, past-paper audit 2026-07-30; fixed + independently verified 2026-12-05', finalAnswerChanged: !!r.finalAnswerChanged } } }));
  }
  await p.$transaction(ops);
  const after = await p.question.findMany({ where: { id: { in: ids } }, select: { id: true, solution: { select: { content: true } } } });
  const a = Object.fromEntries(after.map(r => [r.id, r]));
  const bad = patch.filter(r => a[r.questionId].solution.content !== (ROLLBACK ? r.oldSolution : r.newSolution));
  console.log(`Written in one transaction (${ops.length} ops). Post-check: ${bad.length ? 'FAILED for ' + bad.map(b => b.label).join(', ') : 'all ' + patch.length + ' rows verified'}`);
  await p.$disconnect();
})().catch(async e => { console.error('ERROR (transaction rolled back, nothing written):', e.message); process.exit(1); });
