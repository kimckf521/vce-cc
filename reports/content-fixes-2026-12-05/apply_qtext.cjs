// Apply the 5 reviewed question-text corrections (and, for 3 of them, the held solution).
// DRY RUN unless --execute. ROLLBACK with --rollback --execute. Aborts if any row differs
// from the reviewed "from" state.
const { PrismaClient } = require('/Volumes/Extreme/Claude/VCE-Claude/atar-hero/node_modules/@prisma/client');
const patch = require(require('path').join(__dirname, 'PATCH_qtext.json'));
const EXECUTE = process.argv.includes('--execute');
const ROLLBACK = process.argv.includes('--rollback');
const p = new PrismaClient();
(async () => {
  const rows = await p.question.findMany({ where: { id: { in: patch.map(r => r.questionId) } }, select: { id: true, content: true, solution: { select: { content: true } } } });
  const by = Object.fromEntries(rows.map(r => [r.id, r]));
  const bad = [];
  for (const r of patch) {
    const c = by[r.questionId];
    if (!c || !c.solution) { bad.push(`${r.label}: missing`); continue; }
    if (c.content !== (ROLLBACK ? r.newQuestion : r.oldQuestion)) bad.push(`${r.label}: question differs`);
    if (c.solution.content !== (ROLLBACK ? r.newSolution : r.oldSolution)) bad.push(`${r.label}: solution differs`);
  }
  console.log(`${ROLLBACK ? 'ROLLBACK' : 'APPLY'} — ${patch.length} questions — ${EXECUTE ? 'EXECUTE' : 'DRY RUN'}`);
  if (bad.length) { console.log('ABORT: precondition failed, nothing written:\n  ' + bad.join('\n  ')); process.exit(2); }
  console.log('Precondition OK.');
  if (!EXECUTE) { console.log('Dry run only.'); await p.$disconnect(); return; }
  const ops = [];
  for (const r of patch) {
    ops.push(p.question.update({ where: { id: r.questionId }, data: { content: ROLLBACK ? r.oldQuestion : r.newQuestion } }));
    if (r.oldSolution !== r.newSolution) ops.push(p.solution.update({ where: { questionId: r.questionId }, data: { content: ROLLBACK ? r.oldSolution : r.newSolution } }));
    ops.push(p.adminActionLog.create({ data: { action: 'QUESTION_UPDATE', targetType: r.oldSolution !== r.newSolution ? 'Question+Solution' : 'Question', targetId: r.questionId,
      summary: `${ROLLBACK ? 'ROLLBACK: ' : ''}Question text matched to official paper — ${r.label}`, metadata: { source: 'reasoning-fix follow-up 2026-12-05' } } }));
  }
  await p.$transaction(ops);
  const after = await p.question.findMany({ where: { id: { in: patch.map(r => r.questionId) } }, select: { id: true, content: true, solution: { select: { content: true } } } });
  const a = Object.fromEntries(after.map(r => [r.id, r]));
  const fail = patch.filter(r => a[r.questionId].content !== (ROLLBACK ? r.oldQuestion : r.newQuestion) || a[r.questionId].solution.content !== (ROLLBACK ? r.oldSolution : r.newSolution));
  console.log(`Written (${ops.length} ops). Post-check: ${fail.length ? 'FAILED ' + fail.map(f => f.label) : 'all ' + patch.length + ' verified'}`);
  await p.$disconnect();
})().catch(e => { console.error('ERROR (rolled back):', e.message); process.exit(1); });
