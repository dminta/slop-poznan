import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import { runAudit } from '../tools/audit-tree-clearance.mjs';

const require = createRequire(import.meta.url);
const { loadModule } = require('./helpers/module.cjs');
const source = (name) => readFileSync(new URL('../js/' + name + '.js', import.meta.url), 'utf8');

// Regression checks for the 2026-12-01 L17.5 side-head and overhead-head visual fixes on the full-collider world:
// (1) no active ground approach has all its heads blocked by a tram pole or rail mast on lead/queue sightlines;
// (2) overhead span masts stay >= 10 m apart (fixing gallows-like spans such as edges 3226 and 8527);
// (3) procedural street trees stay clear of the lead-car sightline on shifted L17.5 side-head approaches.
test('ground approaches clear tram/rail poles, spans stay >= 10 m wide, and street trees clear lead sightlines',
  { timeout: 120000 }, async () => {
  const config = await import('../js/city-config.js');
  const marker = 'runtimeHeads: [], balconyClearance: null,';
  let streetSource = source('street-details');
  assert.ok(streetSource.includes(marker), 'street-details still returns runtimeHeads in the expected shape');
  streetSource = streetSource.replace(marker, 'vehicleHeadSites, ' + marker);
  const savedLog = console.log;
  console.log = () => {};
  let world;
  try { world = await runAudit({ worldOnly: true, streetSource }); } finally { console.log = savedLog; }

  const { details: street, grid, gridModule, roadMod: road, tramMod: tramInfra, sites: treeSites, buildingColliders } = world;
  const network = road.buildRoadNetwork(grid.sidewalks, [...grid.footprints, ...street.footprints,
    ...buildingColliders.filter((c) => !c.obb && (c.minY ?? 0) < 3.5)]);
  const { createPedestrianRoutes } = loadModule(source('pedestrian-routes'), {
    imports: { './road-network.js': road }, globals: { console: { info() {}, warn() {}, log() {} } }
  });
  const pedRoutes = createPedestrianRoutes(network, config.blockAt, gridModule.railClearance);
  const railLayout = tramInfra.layoutRailInfrastructure(network);
  const supports = [...tramInfra.layoutTramInfrastructure(network, grid).poles, ...railLayout.masts];
  const configure = source('traffic').match(/ {2}function configureSignals\([^]*?\n {2}\}/)[0];
  vm.runInNewContext(`(${configure})`, {
    nodes: network.nodes, pedRoutes, KERB: 1.6, signalNodes: [],
    configurePedestrianSignal: config.configurePedestrianSignal,
    configureSignalClearance: config.configureSignalClearance
  })();
  street.addRuntimeSignalHeads(network);
  street.addRuntimeSignalHeads(network, pedRoutes, supports, railLayout);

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
