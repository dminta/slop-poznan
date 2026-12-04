const test = require('node:test');
const assert = require('node:assert/strict');

test('historical rail-tree audit catches the Niska overlaps and all tree sources', async () => {
  const { runRailTreeAudit } = await import('../tools/audit-rail-trees.mjs');
  const before = await runRailTreeAudit({ before: true });
  assert.ok(before.niskaCount >= 20, 'the same audit catches the reported Niska row before the fix');
  assert.ok(before.renderedNiskaCount >= 15, 'Niska overlaps include actual rendered beds');
  assert.ok(before.bySource.osm.canopy > 0, 'mapped trees are audited too');
  assert.ok(before.bySource['park sites'].canopy > 0, 'park trees are audited too');
  assert.ok(before.bySource['street trees wide'].trunk > 0, 'catch the pre-fix conservative trunk envelope case');
});
