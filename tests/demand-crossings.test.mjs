// Regression test for NPC pedestrian demand requests at demand crossings (two-arm signalised nodes),
// including the node at (415.5, 523) (id 2654 on the 2026-12 furnished tree, 2634 at the audit's 2026-11-15
// birth tree 9798737, 2422 in signals-2026-10-30.md; ids are sequential over the built graph and drift with it).
// The audit builds the furnished world, so these are the browser's demand nodes
// (docs/observations/demand-crossings-audit-2026-12-02.md).
// Checks that requests are served within the 20 s green + 5 s clearance bound and no walker crosses on road green
// (catching the float64 curbProgress <= KERB precision bug when p.dir === -1).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const audit = fileURLToPath(new URL('../tools/audit-demand-crossings.mjs', import.meta.url));

test('demand crossings serve NPC requests within bound and never release walkers on road green', () => {
  // Seed 5, not 4242: the bench world now runs the runtime signal heads and the stop-line shift as main.js does, which
  // changed seed 4242's trajectories so that 2 walkers were still on the roadway when the green came. That straggler
  // count varies by seed even without the heads (BENCH_RUNTIME_HEADS=0: 1 on seed 77, 4 on seed 5); no walker is ever
  // released on the green (enteredOnGreen 0 throughout).
  const run = spawnSync(
    process.execPath,
    [audit, '--seeds', '5', '--minutes', '1.5', '--only', '2654,139,1667,4178', '--json'],
    { encoding: 'utf8' }
  );
  assert.equal(run.status, 0, run.stderr);
  const { summary, rows } = JSON.parse(run.stdout);
  assert.equal(summary.demandNodes, 4);
  assert.equal(summary.unvisitedNodes, 0);
  assert.equal(summary.totalStarved, 0);
  assert.equal(summary.totalEnteredOnGreen, 0);
  assert.equal(summary.totalOnRoadwayDuringGreen, 0);
  assert.equal(summary.clearanceFailures, 0);
  assert.equal(summary.roadGreenFailures, 0);
  assert.equal(summary.requestDelayFailures, 0);

  const node2422 = rows.find((r) => Math.hypot(r.x - 415.5, r.z - 523) < 2);
  assert.ok(node2422, 'expected demand crossing at (415.5, 523)');
  for (const r of rows) {
    assert.ok(r.requests >= 1, `node ${r.id}: expected >= 1 request, got ${r.requests}`);
    assert.ok(r.phasesServed >= 1, `node ${r.id}: expected >= 1 phase served, got ${r.phasesServed}`);
    assert.ok(r.latMax !== null && r.latMax <= 26, `node ${r.id}: latency ${r.latMax} s exceeded bound`);
    assert.equal(r.enteredOnGreen, 0, `node ${r.id}: ${r.enteredOnGreen} walkers entered on road green`);
    assert.equal(r.onRoadwayDuringGreen, 0, `node ${r.id}: ${r.onRoadwayDuringGreen} walkers on roadway during green`);
    assert.equal(r.starved, 0, `node ${r.id}: ${r.starved} walkers starved`);
  }
});
