import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { runAudit } from '../tools/audit-tram-opposing-lanes.mjs';

// The CLI report and geometry checks read the same network. Build it only when a selected test needs it.
let auditData;
function getAudit() {
  if (!auditData) {
    let output = '';
    const network = runAudit(['--compare'], { log: (line) => { output += `${line}\n`; } });
    auditData = { network, report: JSON.parse(output) };
  }
  return auditData;
}

test('opposing-lane audit lists used street runs and counts off-street and unused track separately', () => {
  // Invalid flags exercise the actual entry point without building a second world for the CLI check.
  const cli = fileURLToPath(new URL('../tools/audit-tram-opposing-lanes.mjs', import.meta.url));
  const rejected = spawnSync(process.execPath, [cli, '--clearance', '3'], { encoding: 'utf8' });
  assert.ifError(rejected.error);
  assert.equal(rejected.status, 1, rejected.stderr);
  assert.match(rejected.stderr, /Invalid minimum length or clearance/);
  const { used, all } = getAudit().report;
  const { rows, summary: total } = used;
  assert.equal(total.all, false);
  assert.ok(rows.length > 0, 'the known remaining close runs stay visible');
  assert.ok(rows.every((row) => row.length >= 5 && row.minimum < 2.3));
  assert.ok(rows.every((row) => row.street && row.routes > 0),
    'only street-running tracks a route uses can collide with a car');
  assert.ok(!rows.some((row) => row.road === 7503 && row.track === 275), 'the corrected lane clears that track');
  for (const road of [3018, 3204, 305]) {
    assert.ok(!rows.some((row) => row.road === road), `edge ${road} now clears its opposing track`);
  }
  for (const road of [266, 8157, 8215, 8216]) {
    assert.ok(!rows.some((row) => row.road === road), `the short-stub pass moved edge ${road} clear`);
  }
  assert.ok(!rows.some((row) => [3392, 3393, 3394, 6773, 8801].includes(row.road)),
    'off-street tracks are not body-overlap rows');
  assert.ok(!rows.some((row) => Math.hypot(row.roadStart[0] + 1216.6, row.roadStart[1] + 591.4) < 1),
    'the crossing-track pass moves the Pułaskiego stub clear');
  assert.equal(total.segments, rows.length);
  assert.equal(total.lanes, new Set(rows.map((row) => `${row.road}:${row.lane}`)).size);
  assert.ok(total.segments <= 40 && total.lanes <= 38 && total.length <= 293,
    `${total.segments} runs / ${total.lanes} lanes / ${total.length} m remain: only used street tracks`);
  assert.ok(!rows.some((row) => row.road === 4584),
    'the station profile moves the Głogowska 4257 shared lane clear across the bend');
  for (const road of [5038, 8552]) {
    assert.ok(!rows.some((row) => row.road === road),
      `the strip pass moves edge ${road} onto its same-direction track, clear of the oncoming one`);
  }
  assert.deepEqual([total.skipped.segments, total.skipped.lanes, total.skipped.length], [15, 13, 205],
    'unused and off-street tracks are counted separately, not hidden');

  const { rows: allRows, summary: allTotal } = all;
  assert.equal(allTotal.all, true);
  assert.deepEqual(allTotal.skipped, total.skipped);
  assert.equal(allRows.length, total.segments + total.skipped.segments);
  assert.ok(allRows.some((row) => [3410, 3411, 3412, 6802, 8842].includes(row.road)), '--all restores off-street rows');
  assert.deepEqual([allTotal.segments, allTotal.lanes, allTotal.length], [55, 51, 498]);
});

test('a station profile shifts the Głogowska 4257 lane smoothly across the bend', () => {
  const { network } = getAudit();
  const edge = network.edges.find((e) => Math.hypot(e.sx + 2987, e.sz - 2474.8) < 2);
  assert.ok(edge && edge.laneShift, 'edge 4584 carries a station profile');
  const max = Math.max(...edge.laneShift.map((p) => Math.abs(p.d)));
  assert.ok(max > 2.3, `${max.toFixed(2)} m clears the opposing track`);
  const previous = network.edges.find((e) => Math.hypot(e.sx + 3022.1, e.sz - 2519.3) < 2);
  assert.ok(previous && previous.laneShift, 'the bend neighbour tapers the same shift');
  const join = Math.abs(previous.laneShift[previous.laneShift.length - 1].d - edge.laneShift[0].d);
  assert.ok(join < 0.05, `${join.toFixed(3)} m step at the bend station`);
  for (const e of network.edges) {
    if (!e.laneShift) continue;
    for (const point of e.laneShift) {
      assert.ok(Math.abs(point.d) <= 3, `${e.id} stays within the carriageway`);
    }
  }
});

test('the strip pass clears the two constant-shift lanes without losing a lane', () => {
  const { network } = getAudit();
  const strzelecka = network.edges.find((e) => Math.hypot(e.sx + 35.3, e.sz - 519.9) < 1);
  const wierzbiecice = network.edges.find((e) => Math.hypot(e.sx + 865, e.sz - 977.5) < 1);
  assert.ok(strzelecka, 'the Strzelecka stub stays in the graph');
  assert.ok(wierzbiecice, 'the Wierzbięcice stub stays in the graph');
  assert.ok(strzelecka.lanes[0] > 3.25 + 0.3, `${strzelecka.lanes[0].toFixed(2)} m clears track 4677`);
  assert.ok(wierzbiecice.lanes[0] > 5.5, `${wierzbiecice.lanes[0].toFixed(2)} m clears track 7930`);
  for (const e of [strzelecka, wierzbiecice]) {
    assert.equal(e.lanes.length, 1, `edge ${e.id} keeps its only lane`);
    assert.ok(Math.abs(e.lanes[0]) <= e.half - 0.6 + 1e-6, `edge ${e.id} stays inside the curb`);
  }
});
