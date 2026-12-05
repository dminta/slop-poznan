// Pins re-derived on poznan 15f9359 plus the tram cut; see the tram-bed-surfaces observation.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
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
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

let fixture;
async function buildTreeFixture() {
  if (fixture) return fixture;
  const config = await import('../js/city-config.js');
  const { GEO } = await import('../js/geodata.js');
  const road = loadModule(source('road-network'), {
    imports: { './city-config.js': config, './geodata.js': { GEO } }, fastGlobals: true
  });
  const stub = inert();
  let crosswalkClearance;
  const movedSites = [];
  const captureTreeAudit = (check, moved) => {
    if (check) crosswalkClearance = check;
    if (moved) movedSites.push(moved);
  };
  const globals = { captureTreeAudit, document: stub, console: { info() {}, warn() {}, log() {} } };
  const rendering = { 'three/webgpu': stub, 'three/tsl': stub,
    'three/addons/utils/BufferGeometryUtils.js': stub, './tsl-materials.js': stub };
  const gridModule = loadModule(source('city-grid') +
    '\nexport function snapshot() { return { pavedPlazaRects, parkTreeSites, parkLampSites, sidewalkBlocks }; }', {
    imports: { ...rendering, './city-config.js': config, './geodata.js': { GEO } }, globals, fastGlobals: true
  });
  const grid = gridModule.buildCityGrid(stub);
  const liveGrid = { ...gridModule, ...gridModule.snapshot() };
  const bld = loadModule(source('buildings'), { imports: { ...rendering, './balconies.js': stub, './roofs.js': stub,
    './city-config.js': config, './geodata.js': { GEO }, './city-grid.js': liveGrid }, globals, fastGlobals: true }).buildCityBlocks(stub);
  const tram = loadModule(source('tram-infra'), { imports: { ...rendering, './city-config.js': config,
    './geodata.js': { GEO }, './road-network.js': road, './city-grid.js': liveGrid }, globals });
  let sites;
  const satellites = await import('../js/satellite-sites.js');
  const details = loadModule(source('street-details')
    .replace('const TREE_SP = 15;', 'captureTreeAudit(clearOfCrosswalks); const TREE_SP = 15;')
    .replace('treePlacement.moved++;', 'treePlacement.moved++; captureTreeAudit(null, { x, z });'), { imports: { ...rendering, './city-config.js': config,
    './road-network.js': road, './city-grid.js': liveGrid, './satellite-sites.js': satellites,
    './trees.js': { createTreeField: (_scene, trees) => { sites = trees; return { group: stub }; } } }, globals, fastGlobals: true
  }).buildStreetDetails(stub, { buildingColliders: bld.colliders, grid, layoutTramInfrastructure: tram.layoutTramInfrastructure });
  fixture = { config, gridModule, grid, details, road, tram, satellites, sites, crosswalkClearance, movedSites, stub, globals };
  return fixture;
}

test('seeded species assignment preserves the full built city tree sites and colliders', async () => {
  const { config, gridModule, grid, details, road, tram, satellites, sites, crosswalkClearance, movedSites, stub, globals } =
    await buildTreeFixture();
  const { auditStreetTrees } = await import('../tools/audit-street-tree-clearance.mjs');
  const routes = loadModule(source('pedestrian-routes'), { imports: { './road-network.js': road }, fastGlobals: true })
    .createPedestrianRoutes(details.roadNetwork, config.blockAt, gridModule.railClearance);
  const clearance = auditStreetTrees({ sites, network: details.roadNetwork, routes, config,
    clearOfCrosswalks: crosswalkClearance, grid, details, movedSites, tram, tramLayout: details.tramLayout });
  assert.deepEqual(clearance.counts, { landing: 0, zebra: 0, lane: 0, island: 0 });
  assert.equal(clearance.extraCounts.tramPoleOverlap, 0, 'no street tree overlaps a tram traction pole');
  assert.ok(clearance.minMovedTreeDistance >= 3.5, 'moved trees keep clear of every other street tree');
  // The west expansion adds a 0.331 m pair at a tight new-street corner; Etap 2 adds another at 0.325 m.
  assert.ok(clearance.minTreeDistance >= 0.325, 'no new pair closer than the west-extension minimum');
  const { treeSpecies } = loadModule(source('trees'), { imports: { 'three/webgpu': stub, './tsl-materials.js': stub, './city-config.js': config }, globals });
  const before = [0, 0, 0, 0], after = [0, 0, 0, 0];
  const siteHash = digest(sites);
  for (const site of sites) { before[site.species || 0]++; after[treeSpecies(site)]++; }
  assert.equal(digest(sites), siteHash, 'assignment must not mutate sites');
  const meshCount = (pick) => {
    const types = new Set();
    for (const t of sites) {
      const cell = `${Math.floor(t.x / 200)},${Math.floor(t.z / 200)}`;
      const hash = Math.sin(t.x * 127.1 + 5.9 * 311.7 + t.z * 74.7) * 43758.5453;
      const variant = hash - Math.floor(hash) < 0.5 ? 0 : 1;
      const species = pick(t);
      for (const lod of [0, 1, 2]) types.add(`${cell}/${species}/${lod}/${lod === 2 ? 0 : variant}`);
    }
    return types.size;
  };
  // Street placement and production crossing constants change these pins; park/grid colliders changed only when the
  // Chartowo corridor moved three block 1304 lamps off the new cut curb. The 2026-11-08 railway-island and park
  // facility carve-outs restored blocks and kept mapped sports centres on their OSM lots, and the block anchors
  // (2026-11-08) replaced 30 generic street-tree sites around the newly occupied mall/hall envelopes. The park-building
  // and estate density passes (2026-11-08) changed the building colliders and street-tree sites again. The same day's
  // real OSM positions add 38,588 surveyed trees and remove the procedural rows within 4 m of them; the mapped
  // species tags put 1,989 robinia sites into `before`, so the fourth model is no longer only the position hash's 4%.
  // See docs/observations/railway-building-islands-2026-11-08.md, park-sports-facilities-2026-11-08.md,
  // block-anchors-2026-11-08.md, building-density-investigation-2026-11-08.md, osm-street-trees-2026-11-08.md
  // and missing-objects-recovery-2026-11-08.md. The 2026-11-08 street-buildings fix (fallback lots kept in the world
  // frame and clear of roads and pedestrian streets) moved a few building colliders and planter/tree sites again.
  // The 2026-11-09 object reserve fix (oriented block objects take their own bounds), the fallback frontage check,
  // Zamek and Stadium landmark reserves, and the Królowej Jadwigi building restoration update tree pins. The same
  // day's central frontage pass (Stare Miasto object reserves as 4 m grid rows, no frontage gaps or piece thinning,
  // and the 0.5 m fallback property-line tolerance) moves the pins again. The 2026-11-09 street-alignment pass turns
  // fallback lots into their frontage frame (OSM angle), snaps object plans within 3° and tightens yards to the 4.6 m
  // pavement band, which moves the building colliders and a handful of street/park tree sites one last time.
  // The 2026-11-10 legacy layout gate (4d14df9 kamienice in the dense districts, clipped yards, trimmed legacy
  // buildings) moves the building colliders and therefore the street/park tree sites and their species counts.
  // The same day a mapped tree 3.4 m off a Wilda plaza planter yields to the planter's tree instead of emptying it.
  // The Teatr Polski forecourt reserve (2026-11-12) frees one surveyed lawn tree at (-617.3, 20.6) that a generic
  // frontage building had rejected; it adds one site (species 3) and moves the site/collider pins.
  // The Teatr Polski site (2026-11-12) adds nine surveyed garden crowns (source 'site') and lifts the block-raster
  // exclusion on the 27 Grudnia promenade: 13 of the 14 mapped plane-row candidates plant on that surveyed ribbon, and
  // three site crowns join the curb row. That moves the species, site and collider pins below; the tree-field mesh pins
  // do not depend on the site count. The site's car parks stay empty (no parked-car boxes in the prop colliders).
  // Piotrowo's reserves redistribute local generic parts; this reduced fixture omits the new landmark walls.
  // Round 2 removes campus housing: 177 sites return, updating species/field meshes and street collider pins.
  // Exact 0.5 m rail clearance in buildings.js removes/trims buildings on tracks in blocks 326, 849 and 1257,
  // updating siteHash (e.g. street-tree pitRot facing nearest walls) while counts and colliders stay unchanged.
  // Pole-overlap fix (2026-11-14): drops 43 overlapping OSM trees (42 street + 1 park) and moves 48 procedural street
  // trees clear of tram poles (+1 procedural gap filler where an OSM tree dropped), with all other trees unchanged.
  // Park-lamp/walk fix (2026-11-14): drops 6 OSM park trees overlapping parkLampSites (0.28 * scale + 0.20 + 0.15 m)
  // and 5 procedural park trees on walks/pond paths (29 in full-world build with building-split rings).
  // Mainline bed/crown fix (2026-11-14): this reduced fixture loses 942 overlapping trees (909 street including 4 mapped,
  // 33 grid park); species totals, site/collider hashes and occupied species/variant/cell mesh slots follow that
  // removal. The full-world audit loses 939; this fixture omits landmark/bridge walls and park building cutouts.
  // Underpass sidewalk AABB fix (2026-11-15): restores 197 edges (dropping 3 street trees on restored carriageways)
  // and matches 0.9 + r * Math.SQRT2 lane clearance (dropping 1 street + 1 park OSM tree).
  // SCC chord-cut guards & dual-edge zebra keepout fix (2026-11-15):
  // -92 trees inside the 0.8 m tilted-zebra margin, and walkable parks update park-block footprints.
  // Last pruned carriageways (2026-11-16): six signal poles move off turning curves and crosswalk landings; one street
  // tree and one park tree follow the restored lanes.
  // Shelter clearance (2026-11-17): street trees move clear of shelters, pits and machines; mapped trees stay.
  // Platform pole and lamp changes restore three trees in this reduced fixture.
  // Franowo/Selgros box-edge trim (2026-11-19): the satellite footprints remove 12 procedural edge trees (6 at M1
  // Poznań, 6 at IKEA Franowo; Selgros has none on its stretch); no mapped tree stands inside.
  // Collegium Novum landmark reserve on block 816 (2026-11-26) frees 5 surveyed OSM trees (2 birch/3 oak -> +2/+3).
  // Bazylika św. Józefa landmark reserve on block 404 (2026-11-26) frees 1 surveyed OSM park tree (+1 oak) and
  // excludes 7 procedural park trees inside its footprint (-7 birch).
  // Kościół Matki Boskiej Bolesnej churchyard (2026-11-30): 14 generic yard trees on the new lawn replace one plaza
  // planter tree (+13 sites in this reduced fixture: 9 lime, 3 maple and 2 robinia crowns minus the planter's); no
  // surveyed OSM tree changes.
  // Signal-sightline street-tree clearance (2026-12-01): procedural street trees move/drop clear of static S-1 sightlines.
  assert.deepEqual(before, [45619, 48593, 21921, 1981]);
  assert.deepEqual(after, [43752, 46574, 21009, 6779]);
  assert.equal(siteHash, '7826808078806fff40be1ca39215f219e2754eee4d76d634e866293497d8251d');
  // Excluding the Piaśnicka globe removes its grid prop collider; tree-site pins above remain unchanged.
  assert.equal(digest(grid.propColliders), '3b2bf0085a714a9596f6e2d00ba9b779165fdd461c1e72a98ef4840dd6af9040');
  // Street-details colliders also reflect relocated or dropped lamps and reduced-fixture tree placement.
  assert.equal(digest(details.colliders), 'dca3ce1c4599ad70f14a926405837f355b74f340ad681a31c3cde1547a6ad059');
  // The box-edge rows stop at the satellite malls (2026-11-19): no LED mast centre and no procedural street tree
  // stands inside a satellite footprint or within the same small keep. Mapped OSM trees are real data and are not
  // trimmed by this rule.
  const satelliteKeep = Number(/const SATELLITE_KEEP = ([\d.]+);/.exec(source('street-details'))[1]);
  const buriedLeds = details.footprints.filter((f) => f && f.kind === 'led' &&
    satellites.satelliteClearance((f.minX + f.maxX) / 2, (f.minZ + f.maxZ) / 2, satelliteKeep) < satelliteKeep);
  assert.equal(buriedLeds.length, 0, 'no LED mast stands in a satellite footprint');
  const buriedTrees = sites.filter((t) => t.source === undefined &&
    (t.tier === 2 || (t.tier === 1 && t.pitRot !== undefined)) &&
    satellites.satelliteClearance(t.x, t.z, satelliteKeep) < satelliteKeep);
  assert.equal(buriedTrees.length, 0, 'no procedural street tree stands in a satellite footprint');
  assert.equal(meshCount((t) => t.species || 0), 25309);
  assert.equal(meshCount(treeSpecies), 30133);
  // Every surveyed node the clearance rules accept reaches the field exactly at its OSM position. The rest are dropped
  // where a wall, lane, track, water or building doorway leaves no room, or within 4 m of a plaza planter whose own tree
  // stands for them, rather than moved off the surveyed point.
  const osm = sites.filter((t) => t.source === 'osm');
  // 33,073 before the 2026-11-10 legacy gate: its kamienice and oficyny stand where the mapped objects left room for
  // 331 surveyed trees (a dropped node is never moved, see above). The promenade acceptance adds 14 row trees, one of
  // which the wall/lane checks still reject; the nine garden crowns are source 'site' and stay out of this count:
  // 32,742 -> 32,755.
  // Restored SCC roads + 0.8 m tilted-zebra keepout margin drop 68 mapped trees (32,868 -> 32,800).
  // Shelter clearance (2026-11-17) preserves every previously accepted OSM tree.
  // Collegium Novum landmark reserve on block 816 (2026-11-26) frees 5 surveyed OSM trees -> 32,805;
  // Bazylika św. Józefa landmark reserve on block 404 (2026-11-26) frees 1 surveyed OSM park tree -> 32,806.
  assert.equal(osm.length, 32806);
  assert.ok(osm.some((t) => t.x === -647.4 && t.z === 45.6), 'Teatr Polski keeps the mapped curb-row tree and pit');
  assert.ok(sites.some((t) => t.source === 'site' && t.x === -658 && t.z === 45),
    'Teatr Polski keeps the mapped garden tree beside the shelter');
  // The garden, car-park and promenade sites the task restored are planted, not merely configured.
  const westLawnTrees = sites.filter((t) => t.source === 'site' && t.x > -740 && t.x < -711 && t.z > 12 && t.z < 42);
  assert.ok(westLawnTrees.length >= 6, `the west lawn keeps its surveyed trees: ${westLawnTrees.length}`);
  const promenadeTrees = sites.filter((t) => t.promenade);
  assert.ok(promenadeTrees.length >= 12, `the 27 Grudnia plane rows are planted: ${promenadeTrees.length}`);
  const carParkTree = sites.find((t) => t.source === 'osm' && Math.hypot(t.x + 617.3, t.z - 20.6) < 0.6);
  assert.ok(carParkTree, 'the surveyed tree in the east car park is planted');
  assert.ok(osm.every((t) => t.tier === 0 || (t.pitRot !== undefined && Number.isFinite(t.pitRot))));
  assert.ok(osm.every((t) => Number.isFinite(t.x) && Number.isFinite(t.z) && t.scale >= 0.55 && t.scale <= 1.3));
});

test('street trees carry player colliders, including Rybaki', async () => {
  const { sites, details } = await buildTreeFixture();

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

// Exercise the real field's transform, allocation and regrouping with cheap stand-ins for the generated geometries.
test('createTreeField preserves each site matrix across species', () => {
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { return this.set(v.x, v.y, v.z); }
    distanceToSquared(v) { return (this.x - v.x) ** 2 + (this.y - v.y) ** 2 + (this.z - v.z) ** 2; }
  }
  class Group {
    constructor() { this.children = []; this.userData = {}; }
    add(child) { this.children.push(child); }
    traverse(fn) { fn(this); for (const child of this.children) child.traverse(fn); }
  }
  class Attribute {
    constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; }
    clearUpdateRanges() {}
    addUpdateRange() {}
  }
  class Geometry {
    constructor() { this.attributes = {}; }
    setAttribute(name, attr) { this.attributes[name] = attr; }
    setIndex(index) { this.index = index; }
  }
  class Mesh extends Group {
    constructor(geometry, _material, capacity) {
      super(); this.geometry = geometry; this.instanceMatrix = new Attribute(new Float32Array(capacity * 16), 16);
    }
    computeBoundingSphere() { this.boundingSphere = { radius: 1 }; }
  }
  class Object3D {
    constructor() {
      this.position = new Vector3(); this.rotation = new Vector3(); this.scale = new Vector3();
      this.matrix = { toArray: (out, offset) => out.set(this.values, offset) };
    }
    updateMatrix() {
      this.values = [this.position.x, this.position.y, this.position.z, this.rotation.y,
        this.scale.x, this.scale.y, this.scale.z, 0, 0, 0, 0, 0, 0, 0, 0, 1];
    }
  }
  class Color { setHex() { this.r = this.g = this.b = 1; return this; } multiplyScalar() { return this; } }
  const geometry = () => ({ attributes: {}, index: null, boundingBox: { min: { y: 0 }, max: { y: 12 } },
    boundingSphere: { radius: 1 }, userData: { triangles: 0, cards: 0 } });
  const fakeGeometries = () => [geometry(), geometry(), geometry()];
  const code = source('trees').replace('const atlas = createLeafAtlas();', 'const atlas = { texture: {}, tileMeters: [] };')
    .replace('buildTreeGeometries(s, v, atlas.tileMeters)', 'fakeGeometries(s, v, atlas.tileMeters)');
  const { createTreeField, treeSpecies } = loadModule(code, {
    imports: { 'three/webgpu': { Vector3, Group, Object3D, Color, BufferGeometry: Geometry,
      InstancedBufferAttribute: Attribute, InstancedMesh: Mesh }, './tsl-materials.js': { createTreeMaterial: () => ({}) },
      './city-config.js': { SPECIES_CROWN_R: [4.53, 4.74, 6.07, 4.55] } },
    globals: { fakeGeometries }
  });
  const sites = [{ x: 10, y: 0.22, z: 130, scale: 0.8, sx: 0.7 },
    { x: 40, y: 1, z: 125, scale: 1.1, yaw: 0.6, sz: 0.8 }];
  const matrices = [];
  for (let species = 0; species < 4; species++) {
    const input = sites.map((site) => ({ ...site, species }));
    assert.deepEqual(input.map(treeSpecies), [species, species]);
    const field = createTreeField({ onBeforeRender() {} }, input);
    const active = Array.from(field.meshes).filter((mesh) => mesh.count);
    assert.equal(active.reduce((n, mesh) => n + mesh.count, 0), sites.length);
    const records = active.flatMap((mesh) => Array.from({ length: mesh.count }, (_, i) =>
      Array.from(mesh.instanceMatrix.array.slice(i * 16, i * 16 + 16))));
    records.sort((a, b) => a[0] - b[0]);
    matrices.push(records);
  }
  for (const actual of matrices.slice(1)) assert.deepEqual(actual, matrices[0]);
  assert.deepEqual(matrices[0].map((m) => [m[0], m[2]]), [[10, 130], [40, 125]]);
});
