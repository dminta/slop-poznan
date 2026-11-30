const assert = require('node:assert/strict');
const test = require('node:test');
const { auditBridgeParapets } = require('./helpers/bridge-parapets.cjs');

// docs/observations/bridge-parapets-2026-11-15.md: bridge parapets, overpass balustrade panels and lamp posts against the
// 3.6 m car lane envelopes of the painted network (tools/audit-bridge-parapets.mjs)
let result;
test.before(() => {
  result = auditBridgeParapets();
});

test('no bridge balustrade or lamp post stands on a Krzywoustego lane, and the balustrade is still there', () => {
  const k = result.rows.filter((r) => /Krzywoustego/.test(r.name || ''));
  assert.deepEqual(k, [], 'Krzywoustego members on a lane');
  // 2026-11-15: 528 panels and 40 lamps follow both curved carriageways in eight straight sections (521 / 40 on the old
  // straight chord, 166 / 13 of them on the lanes)
  const m = result.membersByBridge['Bolesława Krzywoustego'];
  assert.ok(m.panel >= 500 && m.lamp >= 38, `Krzywoustego keeps its balustrade (${JSON.stringify(m)})`);
  assert.equal(result.structures.filter((s) => s.name === 'Bolesława Krzywoustego').length, 10);
});

test('bridge parapets and lamps keep out of car lanes city-wide, except the Dworcowa slip road mouth', () => {
  // The residual is at junctions the network merges: off Most Uniwersytecki it moves the Dworcowa mouth 11 m west of
  // the slip road's own node, so a turning curve crosses its gore-side balustrade (1.94 m deep over 4.8 m) at (-1423.5,
  // 122.7); Most Dworcowy's turning curve grazes one rail by 0.07 m at (-1363.1, 614.5). Before the fix: 210 members
  // (15 lamps) and 32 colliders.
  const residual = result.rows.map((r) => `${r.name}:${r.type}`).sort();
  assert.deepEqual(residual, ['Dworcowa:panel', 'Dworcowa:panel', 'Dworcowa:parapet', 'Most Dworcowy:parapet']);
  assert.ok(result.rows.every((r) => r.curve), 'the residual is on junction turning curves only');
  assert.ok(result.rows.find((r) => r.name === 'Most Dworcowy').depth <= 0.07);
  assert.equal(result.rows.filter((r) => r.type === 'lamp').length, 0, 'no lamp post on a lane');
  assert.equal(result.colliderRows.length, 2, 'parapet colliders on a lane (the same two pieces)');
});

// docs/observations/stray-parapet-2026-11-30.md: the railway crosses Most Dworcowy on viaducts, and the 2.4 m cut round
// each track left stubs of balustrade between two beds, standing on the street under the deck (4.0-9.3 m, nine of them;
// the one at (-1525, 549) was seen from head 10). Pieces between two railway cuts shorter than 12 m are dropped.
test('no balustrade stub stands between two railway beds under a viaduct', () => {
  const { GEO } = require('../js/geodata.js');
  const rail = [];
  for (const t of GEO.rail) {
    if (t.kind === 'tram') continue;
    for (let i = 0; i + 3 < t.pts.length; i += 2) rail.push(t.pts.slice(i, i + 4));
  }
  const dist = (x, z) => {
    let best = Infinity;
    for (const [ax, az, bx, bz] of rail) {
      if (Math.min(ax, bx) - 9 > x || Math.max(ax, bx) + 9 < x ||
          Math.min(az, bz) - 9 > z || Math.max(az, bz) + 9 < z) continue;
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return best;
  };
  const dworcowy = result.standing.filter((m) => m.name === 'Most Dworcowy' && m.type !== 'lamp');
  assert.equal(dworcowy.filter((m) => Math.hypot(m.x + 1528.5, m.z - 548.5) < 8).length, 0, 'the arched stub is gone');
  // before: 956 panels + 526 parapet members city-wide (b2e49ea); the nine stubs took 28 panels and 9 parapet members
  assert.equal(result.counts.panel, 928);
  assert.equal(result.counts.parapet, 517);
  assert.equal(result.colliders, 203, 'parapet colliders (212 before)');
  // what remains of the line keeps clear of the beds themselves
  assert.ok(dworcowy.every((m) => dist(m.x, m.z) > 3.0), 'no Dworcowy member stands on a railway bed');
});
