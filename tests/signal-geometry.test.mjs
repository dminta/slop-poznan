import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { auditSignalSpans, buildSignalAuditWorld } from '../tools/audit-signal-spans.mjs';
import { runAudit } from '../tools/audit-tree-clearance.mjs';
import { runRailTreeAudit } from '../tools/audit-rail-trees.mjs';
import { createParkAuditObserver } from '../tools/audit-park-lamps-trees.mjs';

let world, treeWorld, parkObserver;
function signalWorld() {
  return world ??= buildSignalAuditWorld(treeWorld ? { world: treeWorld } : { streetSource: visibilityStreetSource() });
}

function visibilityStreetSource() {
  const marker = 'runtimeHeads: [], balconyClearance: null,';
  const source = readFileSync(new URL('../js/street-details.js', import.meta.url), 'utf8');
  assert.ok(source.includes(marker), 'street-details still returns runtimeHeads in the expected shape');
  return source.replace(marker, 'armPoles: signalArmPoles, vehicleHeadSites, ' + marker);
}

// Audit trees before signal placement mutates the shared full-collider world.
test('tree clearance audit: zero trunks inside colliders and zero crown-wall overlaps', { timeout: 120000 }, async () => {
  parkObserver = createParkAuditObserver();
  const result = await runAudit({ includeWorld: true, streetSource: visibilityStreetSource(),
    gridSource: parkObserver.gridSource, capture: parkObserver.capture });
  assert.equal(result.citySummary.inside, 0, 'zero trunks inside building/landmark/bridge colliders');
  assert.equal(result.citySummary.crownIntersects, 0, 'zero crown-wall overlaps under clearance rule');
  treeWorld = result.world;
});

test('park lamps clear tree trunks, props, buildings, water, roads and rails; procedural park trees stay off walks', async () => {
  if (!treeWorld) {
    parkObserver = createParkAuditObserver();
    treeWorld = await runAudit({ worldOnly: true, gridSource: parkObserver.gridSource, capture: parkObserver.capture,
      streetSource: visibilityStreetSource() });
  }
  const res = parkObserver.audit(treeWorld);

  assert.equal(res.lampCounts.treeTrunkOverlap, 0, 'no park lamp overlaps a tree trunk');
  assert.equal(res.lampCounts.propOverlap, 0, 'no park lamp overlaps a bench or prop');
  assert.equal(res.lampCounts.buildingOverlap, 0, 'no park lamp overlaps a building');
  assert.equal(res.lampCounts.waterOverlap, 0, 'no park lamp stands in water or a pond');
  assert.equal(res.lampCounts.roadOverlap, 0, 'no park lamp stands in a road carriageway');
  assert.equal(res.lampCounts.railOverlap, 0, 'no park lamp stands within 2 m of rail tracks');
  assert.equal(res.lampPairs.length, 0, 'no two park/plaza lamps stand closer than 6 m');

  assert.equal(res.allProcOnWalk.length, 0, 'no procedural park tree stands on a park walk or pond path');
  assert.equal(res.treeParkAudit.fullParkBldBlocks.trunkInside, 0, 'no park tree trunk inside a building');
  assert.equal(res.treeParkAudit.fullParkBldBlocks.procCrownInWall, 0, 'no procedural park tree crown reaches a wall');
  assert.equal(res.treeParkAudit.avenida.trunkInside, 0, 'no tree trunk inside Avenida');
  assert.equal(res.treeParkAudit.avenida.crownInWall, 0, 'no tree crown reaches Avenida');
  assert.equal(res.treeParkAudit.antoninek876.trunkInside, 0, 'no tree trunk inside Antoninek block 876');
  assert.equal(res.treeParkAudit.antoninek876.crownInWall, 0, 'no tree crown reaches a wall in Antoninek block 876');
});

// Run before signal placement mutates the shared world; a focused run builds its own current world.
test('all tree placers keep trunks and instance-scaled canopy envelopes off mainline ballast', async () => {
  const after = await runRailTreeAudit({ world: treeWorld });
  assert.equal(after.halfBed, 2.5, 'use the renderer’s shared 5 m ballast foot');
  assert.ok(after.trees > 100000, 'audit the full furnished world');
  assert.ok(after.niskaTrees > 50, 'retain trees in the reported neighbourhood');
  assert.equal(after.count, 0, 'no trunk or crown envelope reaches a mainline corridor');
  assert.equal(after.renderedCount, 0, 'no trunk or crown envelope reaches rendered ballast');
  assert.equal(after.renderedTrunkCount, 0, 'no square trunk collider intersects a rendered bed');
  assert.equal(after.niskaCount, 0, 'Niska is clear');
});

// Regression checks for the 2026-12-01 L17.5 side-head and overhead-head visual fixes on the full-collider world:
// (1) no active ground approach has all its heads blocked by a tram pole or rail mast on lead/queue sightlines;
// (2) overhead span masts stay >= 10 m apart (fixing gallows-like spans such as edges 3226 and 8527);
// (3) procedural street trees stay clear of the lead-car sightline on shifted L17.5 side-head approaches.
test('ground approaches clear tram/rail poles, spans stay >= 10 m wide, and street trees clear lead sightlines',
  { timeout: 120000 }, async () => {
  const { config, street, network, supports, treeSites } = await signalWorld();

  const aliasRoot = (p) => { while (p && p.alias) p = p.alias; return p; };
  const headsFor = (node, edge) => {
    const nr = aliasRoot(node.signalTiming);
    return street.vehicleHeadSites.filter((h) => {
      if (aliasRoot(h.site.timing) !== nr) return false;
      const swap = Math.abs(h.site.timing.mainUx * node.signalTiming.mainUx +
        h.site.timing.mainUz * node.signalTiming.mainUz) <= 0.82;
      return (node.signalTiming.pedestrian || (h.group0 !== swap) === (edge.axisIndex === 0)) &&
        Math.hypot(h.p.x - node.x, h.p.z - node.z) < 45 &&
        h.a.ux * edge.inArm.ux + h.a.uz * edge.inArm.uz > 0.98;
    });
  };

  // (1) Every ground-head approach has at least one head clear of tram/rail supports from lead (1 m) and queue (20 m).
  const supportGrid = new Map();
  for (const s of supports) {
    const k = `${Math.floor(s.x / 24)},${Math.floor(s.z / 24)}`;
    let list = supportGrid.get(k);
    if (!list) supportGrid.set(k, list = []);
    list.push(s);
  }
  const hasSupportOnRay = (ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    const x0 = Math.floor((Math.min(ax, bx) - 1) / 24), x1 = Math.floor((Math.max(ax, bx) + 1) / 24);
    const z0 = Math.floor((Math.min(az, bz) - 1) / 24), z1 = Math.floor((Math.max(az, bz) + 1) / 24);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      for (const s of supportGrid.get(`${ix},${iz}`) || []) {
        const t = len2 ? ((s.x - ax) * dx + (s.z - az) * dz) / len2 : 0;
        if (t > 0.01 && t < 0.98 && Math.hypot(s.x - (ax + dx * t), s.z - (az + dz * t)) < 0.35) return true;
      }
    }
    return false;
  };
  for (const node of network.nodes) {
    if (!node.signal || !node.signalTiming || node.signalTiming.disabled) continue;
    for (const edge of node.in) {
      if (!edge.lanes.length) continue;
      const heads = headsFor(node, edge);
      if (!heads.length || heads.every((h) => h.overhead)) continue;
      const stopX = edge.sx + edge.dx * edge.len, stopZ = edge.sz + edge.dz * edge.len;
      for (let li = 0; li < edge.lanes.length; li++) {
        for (const back of [1, 20]) {
          const ex = stopX - edge.dx * back + edge.rx * edge.lanes[li];
          const ez = stopZ - edge.dz * back + edge.rz * edge.lanes[li];
          const clear = heads.some((h) => !hasSupportOnRay(ex, ez, h.p.x + h.a.ux * 0.18, h.p.z + h.a.uz * 0.18));
          assert.ok(clear, `edge ${edge.id} lane ${li} back ${back} m has no head clear of tram/rail supports`);
        }
      }
    }
  }

  // (2) Every overhead span uses masts at least 10 m apart (including edges 3226 and 8527).
  const spans = street.runtimeHeads.filter((h) => h.overhead && h.span);
  assert.ok(spans.length >= 25, 'expected runtime overhead spans');
  for (const h of spans) {
    const dist = Math.hypot(h.anchors[0].x - h.anchors[1].x, h.anchors[0].z - h.anchors[1].z);
    assert.ok(dist >= 10, `span on edge ${h.edge.id} has close masts (${dist.toFixed(2)} m)`);
  }

  // (3) No procedural street tree overlaps the lead-car sightline on any shifted L17.5 side-head approach.
  const treeGrid = new Map();
  for (const t of treeSites) {
    if (t.source === 'osm' || t.source === 'site') continue;
    const k = `${Math.floor(t.x / 24)},${Math.floor(t.z / 24)}`;
    let list = treeGrid.get(k);
    if (!list) treeGrid.set(k, list = []);
    list.push(t);
  }
  assert.equal(street.stopLines.shifted.length, 216, 'L17.5 shifted count unchanged');
  for (const row of street.stopLines.shifted) {
    const e = row.edge, stopX = e.sx + e.dx * e.len, stopZ = e.sz + e.dz * e.len;
    const hx = row.head.p.x + row.head.a.ux * 0.18, hz = row.head.p.z + row.head.a.uz * 0.18;
    for (let li = 0; li < e.lanes.length; li++) {
      const ex = stopX - e.dx * 1 + e.rx * e.lanes[li], ez = stopZ - e.dz * 1 + e.rz * e.lanes[li];
      const dx = hx - ex, dz = dzOf(hz, ez), len = Math.hypot(dx, dz), l2 = len * len;
      const x0 = Math.floor((Math.min(ex, hx) - 8) / 24), x1 = Math.floor((Math.max(ex, hx) + 8) / 24);
      const z0 = Math.floor((Math.min(ez, hz) - 8) / 24), z1 = Math.floor((Math.max(ez, hz) + 8) / 24);
      for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
        for (const t of treeGrid.get(`${ix},${iz}`) || []) {
          const u = l2 ? Math.max(0, Math.min(1, ((t.x - ex) * dx + (t.z - ez) * dz) / l2)) : 0;
          const ry = 1.2 + (3.55 - 1.2) * u;
          const sc = t.scale ?? 1;
          const bot = (t.y ?? 0.22) + 2.2 * sc, top = (t.y ?? 0.22) + 11.5 * sc;
          if (ry < bot || ry > top) continue;
          const r = config.SPECIES_CROWN_R[t.species ?? 0] * sc * Math.min(t.sx ?? 1, t.sz ?? 1) * 0.72;
          const dist = Math.hypot(t.x - (ex + dx * u), t.z - (ez + dz * u));
          assert.ok(dist >= r,
            `procedural tree at ${t.x.toFixed(1)}, ${t.z.toFixed(1)} blocks lead sightline on edge ${e.id} L${li} (d=${dist.toFixed(2)} < ${r.toFixed(2)})`);
        }
      }
    }
  }
});

function dzOf(a, b) { return a - b; }

// The signal-placement fixture has fewer colliders and does not place head 94
// (browser-checks-overhead-heads-2026-11-30.md), so this builds the full-collider world with the real tram and railway
// supports, the build main.js runs, and checks the lead driver's sightline to every overhead head: the eye is 1.2 m
// high, 1 m behind the stop line, on the lane line.
test('no overhead head hides behind a mast or a static signal pole from its lead driver', { timeout: 120000 }, async () => {
  const { street } = await signalWorld();
  const statics = [...street.armPoles.values()].flatMap((record) => record.poles.map((item) => item.p));
  let checked = 0;
  for (const h of street.runtimeHeads.filter((r) => r.overhead && !r.bridge)) {
    const e = h.edge, x = e.sx + e.dx * e.len, z = e.sz + e.dz * e.len;
    const dHead = (h.p.x - x) * e.dx + (h.p.z - z) * e.dz + 1, headLat = (h.p.x - x) * e.rx + (h.p.z - z) * e.rz;
    const where = `${h.p.x.toFixed(1)}, ${h.p.z.toFixed(1)}`;
    // Its own mast(s) on the lane line anywhere between the queue and the head.
    for (const m of h.span ? h.anchors : [h.pole]) {
      const along = (m.x - x) * e.dx + (m.z - z) * e.dz, lat = (m.x - x) * e.rx + (m.z - z) * e.rz;
      assert.ok(!(along > -30 && along < dHead - 1.5 && Math.abs(lat - headLat) < 0.45),
        `the mast at ${m.x.toFixed(1)}, ${m.z.toFixed(1)} stands on the sightline to the head at ${where}`);
    }
    // Static 4.3 m signal poles within 0.3 m of the line whose top projects above the 4.85 m housing bottom.
    for (const q of statics) {
      const own = (m) => m.x === q.x && m.z === q.z;
      if ((h.pole && own(h.pole)) || (h.anchors || []).some(own)) continue;
      const d = (q.x - x) * e.dx + (q.z - z) * e.dz + 1;
      if (d <= 0 || d >= dHead - 0.5 || Math.abs((q.x - x) * e.rx + (q.z - z) * e.rz - headLat) > 0.3) continue;
      const top = 1.2 + (4.3 - 1.2) * dHead / d;
      assert.ok(top <= 4.85, `the pole at ${q.x.toFixed(1)}, ${q.z.toFixed(1)} covers the head at ${where} ` +
        `(its top projects to ${top.toFixed(2)} m, housing bottom 4.85 m)`);
    }
    checked++;
  }
  assert.ok(checked > 100, 'the overhead heads are checked');
});

test('full-scene span stays clear viaducts and facades with separated anchors', { timeout: 180000 }, async () => {
  const { summary, rows } = auditSignalSpans(await signalWorld());
  assert.ok(rows.length > 0);
  assert.equal(summary.railEnvelopeStays, 0);
  assert.equal(summary.nearCollinear, 0);
  assert.equal(summary.facadeHits, 0);
  assert.deepEqual(summary.unplaced, []);
});
