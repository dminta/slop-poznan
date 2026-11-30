import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import { runAudit } from '../tools/audit-tree-clearance.mjs';

const require = createRequire(import.meta.url);
const { loadModule } = require('./helpers/module.cjs');
const source = (name) => readFileSync(new URL('../js/' + name + '.js', import.meta.url), 'utf8');

// The signal-placement fixture has fewer colliders and does not place head 94
// (browser-checks-overhead-heads-2026-11-30.md), so this builds the full-collider world with the real tram and railway
// supports, the build main.js runs, and checks the lead driver's sightline to every overhead head: the eye is 1.2 m
// high, 1 m behind the stop line, on the lane line.
test('no overhead head hides behind a mast or a static signal pole from its lead driver', { timeout: 120000 },
  async () => {
  const marker = 'runtimeHeads: [], balconyClearance: null,';
  let streetSource = source('street-details');
  assert.ok(streetSource.includes(marker), 'street-details still returns runtimeHeads in the expected shape');
  streetSource = streetSource.replace(marker, 'armPoles: signalArmPoles, ' + marker);
  const savedLog = console.log;
  console.log = () => {};
  let world;
  try { world = await runAudit({ worldOnly: true, streetSource }); } finally { console.log = savedLog; }
  const { config, details: street, grid, gridModule, roadMod: road, tramMod: tramInfra } = world;
  const network = road.buildRoadNetwork(grid.sidewalks, [...grid.footprints, ...street.footprints,
    ...world.buildingColliders.filter((c) => !c.obb && (c.minY ?? 0) < 3.5)]);
  const { createPedestrianRoutes } = loadModule(source('pedestrian-routes'), {
    imports: { './road-network.js': road }, globals: { console: { info() {}, warn() {}, log() {} } } });
  const pedRoutes = createPedestrianRoutes(network, config.blockAt, gridModule.railClearance);
  const railLayout = tramInfra.layoutRailInfrastructure(network);
  const supports = [...tramInfra.layoutTramInfrastructure(network, grid).poles, ...railLayout.masts];
  const configure = source('traffic').match(/ {2}function configureSignals\([^]*?\n {2}\}/)[0];
  vm.runInNewContext(`(${configure})`, { nodes: network.nodes, pedRoutes, KERB: 1.6, signalNodes: [],
    configurePedestrianSignal: config.configurePedestrianSignal,
    configureSignalClearance: config.configureSignalClearance })();
  street.addRuntimeSignalHeads(network);
  street.addRuntimeSignalHeads(network, pedRoutes, supports, railLayout);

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
