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

test('bridge parapets and lamps keep out of car lanes city-wide', () => {
  // Before the fix: 210 members (15 lamps) and 32 colliders. Most Dworcowy's one rail the turning curve grazed by 0.07 m
  // at (-1363.1, 614.5) was the end of an 8.4 m structure-start piece, dropped with the end-stub rule
  // (docs/observations/parapet-ends-2026-11-30.md). The Dworcowa slip road mouth's 4 members (2026-11-15 residual, a
  // 1.94 m deep gore-side piece between a street and a rail cut at (-1423.5, 122.7)) went with the sliver rule below.
  const residual = result.rows.map((r) => `${r.name}:${r.type}`).sort();
  assert.deepEqual(residual, []);
  assert.equal(result.rows.filter((r) => r.type === 'lamp').length, 0, 'no lamp post on a lane');
  assert.equal(result.colliderRows.length, 0, 'parapet colliders on a lane');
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
  // before: 956 panels + 526 parapet members city-wide (b2e49ea); the nine stubs took 28 panels and 9 parapet members.
  // The street-cut slivers of the parapet-roads pass took another 46 panels, 16 members and 16 colliders (928 / 517 / 203)
  // The end-stub rule of parapet-ends-2026-11-30 took another 17 pieces (39 panels, 17 members, 17 colliders)
  assert.equal(result.counts.panel, 843);
  assert.equal(result.counts.parapet, 484);
  assert.equal(result.colliders, 170, 'parapet colliders (212 at b2e49ea, 203 at b50eec6, 187 at 05f7e08)');
  // what remains of the line keeps clear of the beds themselves
  assert.ok(dworcowy.every((m) => dist(m.x, m.z) > 3.0), 'no Dworcowy member stands on a railway bed');
});

// docs/observations/parapet-roads-2026-11-30.md: every parapet member and balustrade panel whose centre stands inside a
// LANE_GUIDE roadway (roadClearance < 0), classified in the browser. 40 before the sliver rule (Dworcowa 4 went with it).
// None stands on a carriageway a vehicle drives through: Św. Wincentego's 32 are the railings of a 3 m deck over water
// (the guide takes the street's 7.5 m nominal width, the sidewalk-edge railings stand 0.47 m inside it), and the 2 + 2
// panels of Wiadukt Dolna Wilda and Wiadukt Ryszarda Ganowicza stand on the sidewalk edge of the overpass corridor where
// the guide's tram-strip or junction-chord roadway overhangs it.
test('the only parapet members inside a LANE_GUIDE roadway are the justified Wincentego and Wilda ones', () => {
  const { roadClearance } = require('../js/city-config.js');
  const inRoad = result.standing.filter((m) => m.type !== 'lamp' && roadClearance(m.x, m.z) < 0);
  const byBridge = {};
  for (const m of inRoad) byBridge[`${m.name}:${m.type}`] = (byBridge[`${m.name}:${m.type}`] || 0) + 1;
  assert.deepEqual(byBridge, {
    'Świętego Wincentego:parapet': 32,
    'Wiadukt Dolna Wilda:panel': 2
  });
  // Ganowicza's 2 corner-slab panels were the end of a 9.8 m structure-start piece, dropped by the end-stub rule
  assert.ok(Math.min(...inRoad.filter((m) => m.name === 'Świętego Wincentego').map((m) => roadClearance(m.x, m.z))) > -0.5);
});
