// Pins re-derived on poznan 15f9359 plus the tram cut; see the tram-bed-surfaces observation.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { loadModule } = require('./helpers/module.cjs');

function inert() {
  const store = {};
  return new Proxy(function () {}, {
    get(_target, key) {
      if (key === Symbol.iterator) return function* () {};
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === 'then') return undefined;
      if (key === 'length') return 0;
      return key in store ? store[key] : (store[key] = inert());
    },
    set(_target, key, value) { store[key] = value; return true; },
    apply: () => inert(), construct: () => inert()
  });
}
const source = (name) => readFileSync(join(__dirname, '../js', `${name}.js`), 'utf8');

// Build the headless world like tests/tree-distribution.test.cjs, then check that every street tree has a player
// collider. The bug report names Rybaki, so we also assert a local example near those world coordinates.
test('street trees carry player colliders, including Rybaki', async () => {
  const config = await import('../js/city-config.js');
  const { GEO } = await import('../js/geodata.js');
  const road = loadModule(source('road-network'), {
    imports: { './city-config.js': config, './geodata.js': { GEO } }
  });
  const stub = inert();
  const globals = { document: stub, console: { info() {}, warn() {}, log() {} } };
  const rendering = { 'three/webgpu': stub, 'three/tsl': stub,
    'three/addons/utils/BufferGeometryUtils.js': stub, './tsl-materials.js': stub };
  const gridModule = loadModule(source('city-grid') +
    '\nexport function snapshot() { return { pavedPlazaRects, parkTreeSites, parkLampSites, sidewalkBlocks }; }', {
    imports: { ...rendering, './city-config.js': config, './geodata.js': { GEO } }, globals
  });
  const grid = gridModule.buildCityGrid(stub);
  const liveGrid = { ...gridModule, ...gridModule.snapshot() };
  const bld = loadModule(source('buildings'), { imports: { ...rendering, './balconies.js': stub, './roofs.js': stub,
    './city-config.js': config, './geodata.js': { GEO }, './city-grid.js': liveGrid }, globals }).buildCityBlocks(stub);
  const tram = loadModule(source('tram-infra'), { imports: { ...rendering, './city-config.js': config,
    './geodata.js': { GEO }, './road-network.js': road, './city-grid.js': liveGrid }, globals });
  let sites;
  const satellites = await import('../js/satellite-sites.js');
  const details = loadModule(source('street-details'), { imports: { ...rendering, './city-config.js': config,
    './road-network.js': road, './city-grid.js': liveGrid, './satellite-sites.js': satellites,
    './trees.js': { createTreeField: (_scene, trees) => { sites = trees; return { group: stub }; } } }, globals
  }).buildStreetDetails(stub, { buildingColliders: bld.colliders, grid, layoutTramInfrastructure: tram.layoutTramInfrastructure });

  // Street trees are the tree sites on the raised sidewalks. The colliders array now carries their trunk boxes.
  // Before 2026-11-04 all of these had no player collider; now every one does, including the 7,207 surveyed OSM
  // positions that stand in a curb row. This fixture omits landmark and bridge walls; the default clearance audit
  // uses the same scope.
  const streetTrees = sites.filter((t) => t.tier === 2 || t.tier === 1 && t.pitRot !== undefined);
  // Pole-overlap fix (2026-11-14): drops 42 overlapping OSM street trees (+1 procedural gap filler) -> 34,468.
  // Mainline bed/crown clearance removes 909 street trees in this reduced fixture; every survivor still collides.
  // Underpass sidewalk AABB fix (2026-11-15) restores 197 edges (dropping 3 street trees on restored carriageways)
  // and matches the 0.9 + r * Math.SQRT2 lane clearance audit (dropping 1 OSM tree at -1434.3, -586.6) -> 33,556.
  // SCC chord-cut guards & dual-edge zebra keepout fix (2026-11-15): -2/+7 street trees around chord-cut guards &
  // -92 trees inside the 0.8 m tilted-zebra margin -> 33,462.
  // Shelter clearance (2026-11-17) preserves mapped trunks and relocates procedural street trees -> 33,463.
  // The platform pole removal restores three street trees in this reduced fixture. The Franowo/Selgros satellite trim
  // (2026-11-19) drops 12 procedural edge trees (6 M1 Poznań, 6 IKEA Franowo) -> 33,452.
  // Signal-sightline street-tree clearance (2026-12-01) moves/drops trees blocking static S-1 heads -> 33,244.
  assert.equal(streetTrees.length, 33259, 'street trees in the headless build');
  // Surveyed OSM park trees have no city-grid site of their own, so street-details.js adds their trunk boxes to the
  // same player list as the street rows; count them separately rather than letting them hide a missing street trunk.
  const osmParkTrees = sites.filter((t) => t.source === 'osm' && t.tier === 0).length;
  // Pole-overlap fix (2026-11-14) drops 1 overlapping OSM park tree -> 25,630;
  // park-lamp overlap fix (2026-11-14) drops 6 more OSM park trees -> 25,624;
  // lane-clearance SQRT2 match (2026-11-15) drops 1 more -> 25,622;
  // SCC restored roads & 0.8 m tilted-zebra margin drop 11 more -> 25,611;
  // Collegium Novum landmark reserve on block 816 (2026-11-26) frees 5 surveyed OSM trees -> 25,616;
  // Bazylika św. Józefa landmark reserve on block 404 (2026-11-26) frees 1 surveyed OSM tree -> 25,617.
  assert.equal(osmParkTrees, 25617, 'surveyed OSM park trees');

  const siteParkTrees = sites.filter((t) => t.source === 'site' && t.tier === 0).length;
  const colliders = details.colliders;
  const trunkColliders = colliders.filter((c) => c.isTrunk);
  assert.equal(trunkColliders.length, streetTrees.length + osmParkTrees + siteParkTrees,
    `every street, mapped and site park tree should have a trunk collider (${streetTrees.length} street + ` +
    `${osmParkTrees} mapped + ${siteParkTrees} site park trees, ${trunkColliders.length} colliders)`);

  // Rybaki runs roughly (-193.5, 642.4) -> (-297, 893); its sidewalk trees stand within a few metres of the curb.
  const rybaki = streetTrees.filter((t) => t.x >= -310 && t.x <= -190 && t.z >= 630 && t.z <= 905);
  assert.ok(rybaki.length > 0, 'expected street trees along Rybaki');
  for (const t of rybaki) {
    const hit = trunkColliders.find((c) => c.minX <= t.x + 0.28 * t.scale && c.maxX >= t.x - 0.28 * t.scale &&
      c.minZ <= t.z + 0.28 * t.scale && c.maxZ >= t.z - 0.28 * t.scale && c.maxY >= 3.2);
    assert.ok(hit, `street tree at ${t.x.toFixed(1)}, ${t.z.toFixed(1)} should have a trunk collider`);
  }
});
