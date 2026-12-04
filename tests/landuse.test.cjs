// OSM landuse furniture (js/landuse.js, GEO.landuse from tools/poz-landuse.mjs), measured 2026-11-30 on 953ca15 + this
// change: docs/observations/landuse-2026-11-30.md.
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
const pointInFlat = (r, x, z) => {
  let inside = false;
  for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2) {
    if ((r[a + 1] > z) !== (r[b + 1] > z) && x < ((r[b] - r[a]) * (z - r[a + 1])) / (r[b + 1] - r[a + 1]) + r[a]) inside = !inside;
  }
  return inside;
};
const source = (name) => readFileSync(join(__dirname, '../js', `${name}.js`), 'utf8');

// Distance to the nearest rail segment (64 m buckets), as tests/buildings-density.test.cjs
function railDistanceIndex(GEO) {
  const CELL = 64;
  const grid = new Map();
  for (const chain of GEO.rail || []) {
    const pts = chain.pts || [];
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const seg = [pts[i], pts[i + 1], pts[i + 2], pts[i + 3]];
      for (let ix = Math.floor(Math.min(seg[0], seg[2]) / CELL); ix <= Math.floor(Math.max(seg[0], seg[2]) / CELL); ix++) {
        for (let iz = Math.floor(Math.min(seg[1], seg[3]) / CELL); iz <= Math.floor(Math.max(seg[1], seg[3]) / CELL); iz++) {
          const k = ix * 100000 + iz;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(seg);
        }
      }
    }
  }
  return (x, z) => {
    let best = Infinity;
    for (let ix = Math.floor((x - 8) / CELL); ix <= Math.floor((x + 8) / CELL); ix++) {
      for (let iz = Math.floor((z - 8) / CELL); iz <= Math.floor((z + 8) / CELL); iz++) {
        for (const [ax, az, bx, bz] of grid.get(ix * 100000 + iz) || []) {
          const dx = bx - ax, dz = bz - az;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9)));
          best = Math.min(best, Math.hypot(ax + t * dx - x, az + t * dz - z));
        }
      }
    }
    return best;
  };
}

// Oriented box against an AABB (separating axes), true when they overlap
function obbHitsAabb(c, a) {
  const { cx, cz, hx, hz, cs, sn } = c.obb;
  const ex = Math.abs(cs) * hx + Math.abs(sn) * hz, ez = Math.abs(sn) * hx + Math.abs(cs) * hz;
  if (cx + ex < a.minX || cx - ex > a.maxX || cz + ez < a.minZ || cz - ez > a.maxZ) return false;
  const bx = (a.minX + a.maxX) / 2 - cx, bz = (a.minZ + a.maxZ) / 2 - cz;
  const ax = (a.maxX - a.minX) / 2, az = (a.maxZ - a.minZ) / 2;
  const lx = bx * cs - bz * sn, lz = bx * sn + bz * cs;
  return Math.abs(lx) <= hx + Math.abs(cs) * ax + Math.abs(sn) * az && Math.abs(lz) <= hz + Math.abs(sn) * ax + Math.abs(cs) * az;
}

let world;
async function build() {
  if (world) return world;
  const config = await import('../js/city-config.js');
  const { GEO } = await import('../js/geodata.js');
  const stub = inert();
  const globals = { document: stub, console: { info() {}, warn() {}, log() {} }, Math, Map, Set, WeakMap, Object, Array, Number,
    JSON, Infinity, NaN, Symbol, Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, Int8Array, Int16Array,
    Float64Array, Uint8ClampedArray, Promise, String, Error, Boolean, Date, RegExp, TypeError, isFinite, parseFloat,
    parseInt, Reflect, Proxy };
  const rendering = { 'three/webgpu': stub, 'three/tsl': stub, 'three/addons/utils/BufferGeometryUtils.js': stub };
  const railDist = railDistanceIndex(GEO);
  const blocks = loadModule(source('buildings'), { imports: { ...rendering, './balconies.js': stub, './roofs.js': stub,
    './tsl-materials.js': stub, './city-config.js': config, './geodata.js': { GEO },
    './city-grid.js': { pavedPlazaRects: [], parkTreeSites: [], railClearance: railDist, sidewalkBlocks: [] } }, globals,
  filename: 'buildings.js' }).buildCityBlocks(stub);
  // The real city grid (as main.js runs it before landuse): its park trees, trunk colliders and props are what landuse must keep clear of
  const gridMod = loadModule(source('city-grid') + '\nexport function snapshot() { return { parkTreeSites }; }', {
    imports: { ...rendering, './tsl-materials.js': stub, './city-config.js': config, './geodata.js': { GEO },
      './trees.js': { SPECIES_CROWN_R: config.SPECIES_CROWN_R } }, globals, filename: 'city-grid.js' });
  const grid = gridMod.buildCityGrid(stub, { buildingFootprints: blocks.footprintsByBlock, buildingColliders: blocks.colliders });
  const gridTrees = gridMod.snapshot().parkTreeSites;
  const gridProps = grid.propColliders;
  const landuse = loadModule(source('landuse'), { imports: { ...rendering, './geodata.js': { GEO }, './city-config.js': config,
    './tsl-materials.js': stub }, globals, filename: 'landuse.js' });
  const { isClearOfWalls } = config.createTreeWallChecker(blocks.colliders, config.SPECIES_CROWN_R);
  const run = () => {
    const treeSites = gridTrees.map((t) => ({ ...t })), propColliders = gridProps.slice();
    const result = landuse.buildLandUse({ footprints: blocks.footprintsByBlock, colliders: blocks.colliders, treeSites, propColliders,
      clearOfRails: gridMod.clearOfRails, railRectClear: gridMod.railRectClear, isClearOfWalls });
    return { treeSites, propColliders, stats: result.stats };
  };
  world = { config, GEO, blocks, gridMod, landuse, railDist, isClearOfWalls, gridTrees, gridProps, run, first: run() };
  return world;
}

test('GEO.landuse carries the furnished classes as flat rings with a plot angle', async () => {
  const { GEO } = await build();
  assert.deepEqual(Object.keys(GEO.landuse), [
    'allotments', 'garages', 'construction', 'meadow', 'farmland',
    'brownfield', 'quarry', 'plant_nursery', 'village_green', 'orchard', 'farmyard'
  ]);
  const counts = Object.fromEntries(Object.entries(GEO.landuse).map(([k, v]) => [k, v.length]));
  assert.deepEqual(counts, {
    allotments: 114, garages: 22, construction: 83, meadow: 165, farmland: 9,
    brownfield: 13, quarry: 2, plant_nursery: 2, village_green: 8, orchard: 1, farmyard: 2
  });
  for (const patches of Object.values(GEO.landuse)) {
    for (const [ang, ring, ...holes] of patches) {
      assert.ok(Math.abs(ang) <= Math.PI / 4 + 1e-6, 'the plot angle is folded into a quarter turn');
      assert.ok(ring.length >= 6 && ring.length % 2 === 0);
      for (const h of holes) assert.ok(h.length >= 6 && h.length % 2 === 0);
    }
  }
});

test('patch outlines stay on curb islands at least 4 m inside the kerb (the 4.6 m property line less raster and outline slack)', async () => {
  const { GEO, config } = await build();
  let checked = 0;
  const bad = [];
  for (const [cls, patches] of Object.entries(GEO.landuse)) {
    for (const [, ring] of patches) {
      for (let i = 0; i < ring.length; i += 8) { // every fourth vertex keeps the test quick
        const x = ring[i], z = ring[i + 1];
        const block = config.blocksInRect(x - 1, x + 1, z - 1, z + 1).find((b) => !b.median && config.pointInBlockPoly(b, x, z));
        checked++;
        if (!block) { bad.push(`${cls} ${x},${z}: no island`); continue; }
        let d = Infinity;
        for (let a = 0, p = block.poly.length - 1; a < block.poly.length; p = a++) {
          const A = block.poly[p], B = block.poly[a], dx = B.x - A.x, dz = B.z - A.z;
          const t = Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1e-9)));
          d = Math.min(d, Math.hypot(A.x + t * dx - x, A.z + t * dz - z));
        }
        if (d < 4.0) bad.push(`${cls} ${x},${z}: ${d.toFixed(2)} m from the kerb`);
      }
    }
  }
  // Parks: a 4 m sample grid over every patch, as pointInPark reads the outer rings (a mapped hole such as an allotment
  // inside a park relation counts as park); only the boundary cells of the 2 m raster may touch a ring
  let sampled = 0, inPark = 0;
  const inRing = (r, x, z) => {
    let inside = false;
    for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2) {
      if ((r[a + 1] > z) !== (r[b + 1] > z) && x < ((r[b] - r[a]) * (z - r[a + 1])) / (r[b + 1] - r[a + 1]) + r[a]) inside = !inside;
    }
    return inside;
  };
  const plazas = config.PLAZAS.map((p) => {
    const r = p.ring.flatMap((q) => [q.x, q.z]);
    const xs = r.filter((_, i) => i % 2 === 0), zs = r.filter((_, i) => i % 2 === 1);
    return { r, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });
  for (const patches of Object.values(GEO.landuse)) {
    for (const [, ring, ...holes] of patches) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); }
      for (let x = x0; x < x1; x += 4) {
        for (let z = z0; z < z1; z += 4) {
          if (!inRing(ring, x, z) || holes.some((h) => inRing(h, x, z))) continue;
          sampled++;
          if (config.pointInPark(x, z)) inPark++;
          assert.ok(!plazas.some((p) => x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1 && inRing(p.r, x, z)), `plaza under a patch at ${x},${z}`);
        }
      }
    }
  }
  // Landmark sites (+3 m reserve): no patch vertex inside a site grown by 1 m (the 2 m raster may stand 2 m of the margin in)
  const siteBoxes = [];
  for (const t of Object.values(config.LANDMARK_SITES)) {
    if (t.ring && t.ring.length >= 6) {
      const xs = t.ring.filter((_, i) => i % 2 === 0), zs = t.ring.filter((_, i) => i % 2 === 1);
      siteBoxes.push([Math.min(...xs) - 1, Math.max(...xs) + 1, Math.min(...zs) - 1, Math.max(...zs) + 1]);
    } else if (t.w > 0 && t.d > 0) {
      const r = Math.hypot(t.w, t.d) / 2;
      siteBoxes.push([t.x - r - 1, t.x + r + 1, t.z - r - 1, t.z + r + 1]);
    }
  }
  const inSites = [];
  for (const patches of Object.values(GEO.landuse)) {
    for (const [, ring] of patches) {
      for (let i = 0; i < ring.length; i += 2) {
        if (siteBoxes.some((b) => ring[i] > b[0] && ring[i] < b[1] && ring[i + 1] > b[2] && ring[i + 1] < b[3])) inSites.push(`${ring[i]},${ring[i + 1]}`);
      }
    }
  }
  assert.deepEqual(inSites, [], 'no patch outline inside a landmark site');
  assert.ok(sampled * 16 > 6.5e6, `sampled ${sampled * 16 / 1e4} ha`);
  assert.ok(inPark * 16 < 1e4, `${inPark * 16 / 1e4} ha of patches inside parks`);
  assert.ok(checked > 2000, `checked ${checked} vertices`);
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} vertices inside the 4 m kerb band`);
});

test('furniture avoids footprints, colliders, landmark sites and rails and is counted', async () => {
  const { config, GEO, blocks, railDist, isClearOfWalls, gridTrees, gridProps, first } = await build();
  const { stats, propColliders } = first;
  const treeSites = first.treeSites.slice(gridTrees.length); // what landuse planted; the grid's own come first
  assert.deepEqual(JSON.parse(JSON.stringify(stats)), {
    patches: 421, haGround: 745.6, plots: 4604, sheds: 4604, garages: 980, containers: 138,
    fencePanels: 3142, hedges: 10135, slabs: 39, scrub: 22, spoil: 62, polytunnels: 5, nurseryRows: 144, farmProps: 6,
    boxes: 24866, trees: 2641, colliders: 8092
  });
  assert.equal(propColliders.length, gridProps.length + stats.colliders + stats.trees);
  assert.equal(stats.boxes, stats.sheds * 2 + stats.garages * 2 + stats.containers + stats.fencePanels + stats.hedges +
    stats.slabs + stats.scrub + stats.spoil + stats.polytunnels * 2 + stats.nurseryRows + stats.farmProps);
  // the merged box mesh (12 triangles per box) must stay under scene-culling's
  // PROP_PROXY_MAX_TRIS, or it stops baking into the prop shadow cells and becomes a direct caster on high
  const cap = Number(/PROP_PROXY_MAX_TRIS = (\d+)/.exec(source('scene-culling'))[1]);
  const boxTris = stats.boxes * 12;
  assert.ok(boxTris < cap, `${boxTris} landuse box triangles vs the ${cap} proxy cap`);
  const boxes = propColliders.slice(gridProps.length).filter((c) => c.obb);
  const aabbs = [];
  for (const list of blocks.footprintsByBlock.values()) {
    for (const pts of list) {
      aabbs.push({ minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)),
        minZ: Math.min(...pts.map((p) => p.z)), maxZ: Math.max(...pts.map((p) => p.z)) });
    }
  }
  for (const c of blocks.colliders) if (!(c.minY > 3.5)) aabbs.push(c);
  for (const t of Object.values(config.LANDMARK_SITES)) {
    if (t.ring && t.ring.length >= 6) {
      const xs = t.ring.filter((_, i) => i % 2 === 0), zs = t.ring.filter((_, i) => i % 2 === 1);
      aabbs.push({ minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) });
    } else if (t.w > 0 && t.d > 0) {
      const r = Math.hypot(t.w, t.d) / 2;
      aabbs.push({ minX: t.x - r, maxX: t.x + r, minZ: t.z - r, maxZ: t.z + r });
    }
  }
  // What city-grid placed before landuse (props, trunks) clears every box by 0.3 m, and the footprints' neighbours too:
  // canopy roofs and industry boxes as the blocked index reads them
  const pre = gridProps.map((c) => ({ minX: c.minX - 0.3, maxX: c.maxX + 0.3, minZ: c.minZ - 0.3, maxZ: c.maxZ + 0.3 }));
  assert.ok(pre.length > 5000, `${pre.length} grid prop colliders`);
  aabbs.push(...pre);
  assert.ok(GEO.canopies.length > 0 && GEO.industry.length > 0);
  for (const c of GEO.canopies) aabbs.push({ minX: c.x0, maxX: c.x1, minZ: c.z0, maxZ: c.z1 });
  for (const t of GEO.industry) {
    const r = Math.hypot(t.w, t.d) / 2;
    aabbs.push({ minX: t.x - r, maxX: t.x + r, minZ: t.z - r, maxZ: t.z + r });
  }
  // bucket the AABBs so 8.6 k boxes do not scan 160 k rects each
  const B = 64, grid = new Map();
  aabbs.forEach((a, i) => {
    for (let ix = Math.floor(a.minX / B); ix <= Math.floor(a.maxX / B); ix++) {
      for (let iz = Math.floor(a.minZ / B); iz <= Math.floor(a.maxZ / B); iz++) {
        const k = ix * 100000 + iz;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(i);
      }
    }
  });
  const hits = [], onRail = [];
  for (const c of boxes) {
    const { cx, cz, hx, hz, cs, sn } = c.obb;
    const seen = new Set();
    for (let ix = Math.floor(c.minX / B); ix <= Math.floor(c.maxX / B); ix++) {
      for (let iz = Math.floor(c.minZ / B); iz <= Math.floor(c.maxZ / B); iz++) {
        for (const i of grid.get(ix * 100000 + iz) || []) {
          if (seen.has(i)) continue;
          seen.add(i);
          if (obbHitsAabb(c, aabbs[i])) hits.push(`${cx.toFixed(1)},${cz.toFixed(1)} vs ${aabbs[i].minX.toFixed(1)},${aabbs[i].minZ.toFixed(1)}`);
        }
      }
    }
    for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      if (railDist(cx + u * hx * cs + v * hz * sn, cz - u * hx * sn + v * hz * cs) < 1) onRail.push(`${cx.toFixed(1)},${cz.toFixed(1)}`);
    }
  }
  assert.deepEqual(hits.slice(0, 5), [], `${hits.length} props overlap a footprint, collider, landmark site, canopy, industry box or grid prop`);
  assert.deepEqual(onRail.slice(0, 5), [], `${onRail.length} prop samples within 1 m of a rail`);
  // Trees: production wall clearance, clear of the rails, off the mapped OSM trees, with a trunk collider each
  const osm = [];
  for (let i = 0; i + 3 < GEO.trees.length; i += 4) osm.push([GEO.trees[i], GEO.trees[i + 1]]);
  const T = 16, tg = new Map();
  for (const p of osm) {
    const k = Math.floor(p[0] / T) * 100000 + Math.floor(p[1] / T);
    if (!tg.has(k)) tg.set(k, []);
    tg.get(k).push(p);
  }
  let near = 0, walls = 0, rails = 0, trunk = 0, tiers = 0, dense = 0, fruit = 0;
  for (const s of treeSites) {
    if (!isClearOfWalls(s.x, s.z, s.scale, s.species)) walls++;
    if (railDist(s.x, s.z) < 1.5) rails++;
    if (!s.collider || !s.collider.isTrunk || propColliders.indexOf(s.collider) < 0) trunk++;
    for (let ix = Math.floor((s.x - 2.5) / T); ix <= Math.floor((s.x + 2.5) / T); ix++) {
      for (let iz = Math.floor((s.z - 2.5) / T); iz <= Math.floor((s.z + 2.5) / T); iz++) {
        for (const p of tg.get(ix * 100000 + iz) || []) if (Math.hypot(p[0] - s.x, p[1] - s.z) < 2.5) near++;
      }
    }
    for (const g of gridTrees) if (Math.hypot(g.x - s.x, g.z - s.z) < 2.5) near++; // city-grid's own trees too
    if (!(s.tier === 1 || s.tier === 2)) tiers++;
    // allotment fruit trees: one species, 3-5 m crowns (scale 0.42-0.56), whole-crown shell at every distance; the
    // meadow trees (tier 1) are ordinary twig-level trees
    if (s.tier === 2) {
      fruit++;
      if (s.species !== 1 || !(s.scale >= 0.42 && s.scale <= 0.56) || s.denseNear !== true) dense++;
    } else if (s.denseNear) dense++;
  }
  assert.ok(fruit > 400);
  assert.equal(dense, 0);
  assert.equal(treeSites.length, 2641);
  assert.deepEqual({ near, walls, rails, trunk, tiers }, { near: 0, walls: 0, rails: 0, trunk: 0, tiers: 0 });
});

test('new landuse classes (brownfield, quarry, plant_nursery, orchard, farmyard, village_green) emit props and ground cleanly', async () => {
  const { GEO, first } = await build();
  const { stats, propColliders, treeSites } = first;
  assert.ok(stats.slabs > 0 && stats.scrub > 0, 'brownfield slabs and scrub placed');
  assert.ok(stats.spoil > 0, 'quarry spoil mounds and boulders placed');
  assert.ok(stats.polytunnels > 0 && stats.nurseryRows > 0, 'plant_nursery polytunnels and greenery rows placed');
  assert.ok(stats.farmProps > 0, 'farmyard barn and hay props placed');
  // Every new class patch has valid non-degenerate coordinates and every collider placed there has a finite bounding box
  for (const key of ['brownfield', 'quarry', 'plant_nursery', 'village_green', 'orchard', 'farmyard']) {
    for (const [ang, ring] of GEO.landuse[key]) {
      assert.ok(Number.isFinite(ang) && ring.length >= 6);
    }
  }
  assert.ok(propColliders.every((c) => Number.isFinite(c.minX) && Number.isFinite(c.maxX) && Number.isFinite(c.minZ) && Number.isFinite(c.maxZ)));
  assert.ok(treeSites.every((t) => Number.isFinite(t.x) && Number.isFinite(t.z) && t.scale > 0));
});

test('no patch lies on mapped water (ponds inside a block are not on the block raster)', async () => {
  const { GEO, config } = await build();
  let sampled = 0;
  const wet = [];
  for (const [cls, patches] of Object.entries(GEO.landuse)) {
    for (const [, ring, ...holes] of patches) {
      const xs = ring.filter((_, i) => i % 2 === 0), zs = ring.filter((_, i) => i % 2 === 1);
      for (let x = Math.min(...xs); x < Math.max(...xs); x += 4) {
        for (let z = Math.min(...zs); z < Math.max(...zs); z += 4) {
          if (!pointInFlat(ring, x, z) || holes.some((h) => pointInFlat(h, x, z))) continue;
          sampled++;
          if (config.isWater(x, z)) wet.push(`${cls} ${x},${z}`);
        }
      }
    }
  }
  assert.ok(sampled > 400000, `sampled ${sampled} cells`);
  assert.deepEqual(wet.slice(0, 5), [], `${wet.length} patch samples on water`);
});

test('furnishing is deterministic and leaves the generated footprints and colliders byte-identical', async () => {
  const { blocks, run, first } = await build();
  const again = run();
  assert.deepEqual(JSON.parse(JSON.stringify(again.stats)), JSON.parse(JSON.stringify(first.stats)));
  assert.equal(JSON.stringify(again.treeSites.map((t) => [t.x, t.z, t.scale, t.species])),
    JSON.stringify(first.treeSites.map((t) => [t.x, t.z, t.scale, t.species])));
  // The generated footprint list as 953ca15 (the commit before landuse) builds it; buildLandUse only reads it
  const footprints = [...blocks.footprintsByBlock].map(([id, list]) => [id, list.map((pts) => pts.map((p) => [p.x, p.z]))]);
  const digest = createHash('sha256').update(JSON.stringify(footprints)).digest('hex');
  assert.equal(digest, 'e3c89d38c1c8b04a73a53c5039b5d1b2671a92cf4b2c25f0dd3822208c1272cf');
  assert.equal(footprints.length, 1248);
  assert.equal(blocks.colliders.length, 51609);
});

test('only denseNear sites change the tree field: every other site keeps its twig-level geometry types', () => {
  const trees = source('trees');
  const start = trees.indexOf('const treeTypes = t.denseNear');
  assert.ok(start > 0);
  const block = trees.slice(start, trees.indexOf('for (let l = 0; l < 3; l++)', start));
  assert.equal(block.replace(/\s+/g, ' ').trim(),
    'const treeTypes = t.denseNear ? [mi.l2, mi.l2, mi.l2] : [mi.l0[variant], mi.l1[variant === 1 && profile.lod1Variants === 1 ? 0 : variant], mi.l2];');
});

test('placeOpenTrees on the real city: 0.5-1 trees per ha of open ground, all clear of walls, rails, OSM trees and each other', async () => {
  const { config, GEO, blocks, gridMod, landuse, isClearOfWalls, gridTrees, gridProps } = await build();
  const { rasterBlankLand, tracePatches } = await import('../js/open-land.js');
  const raster = rasterBlankLand({ bounds: config.CITY_BOUNDS, blocks: config.BLOCKS, landRings: config.LAND_RINGS,
    landHoles: config.LAND_HOLES, buildings: blocks.allBlocks, parks: GEO.parks, plazas: GEO.plazas,
    landmarkSites: config.LANDMARK_SITES, landuse: GEO.landuse, kerbBand: 7 });
  const patches = tracePatches(raster, 100);
  let patchHa = 0;
  for (const [, ...rings] of patches) {
    rings.forEach((ring, k) => {
      let a = 0;
      for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) a += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
      patchHa += (k ? -1 : 1) * Math.abs(a) / 2e4;
    });
  }
  const run = () => {
    const treeSites = gridTrees.map((t) => ({ ...t })), propColliders = gridProps.slice();
    const sites = landuse.placeOpenTrees(patches, { footprints: blocks.footprintsByBlock, colliders: blocks.colliders, treeSites,
      propColliders, clearOfRails: gridMod.clearOfRails, isClearOfWalls });
    return { sites, treeSites, propColliders };
  };
  run(); // warm up
  const t0 = performance.now();
  const { sites, treeSites, propColliders } = run();
  const ms = performance.now() - t0;
  const existing = treeSites.slice(0, gridTrees.length).map((t) => [t.x, t.z]);
  for (let i = 0; i + 3 < GEO.trees.length; i += 4) existing.push([GEO.trees[i], GEO.trees[i + 1]]);
  const cellOf = (x, z) => Math.floor(x / 16) * 100000 + Math.floor(z / 16);
  const near = new Map();
  for (const [x, z] of existing) (near.get(cellOf(x, z)) || near.set(cellOf(x, z), []).get(cellOf(x, z))).push([x, z]);
  let minExisting = Infinity, minNew = Infinity, bad = 0;
  for (const t of sites) {
    for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 1; iz++) {
      for (const [x, z] of near.get(cellOf(t.x + ix * 16, t.z + iz * 16)) || []) minExisting = Math.min(minExisting, Math.hypot(t.x - x, t.z - z));
    }
    for (const o of sites) if (o !== t && Math.abs(o.x - t.x) < 8 && Math.abs(o.z - t.z) < 8) minNew = Math.min(minNew, Math.hypot(t.x - o.x, t.z - o.z));
    if (t.tier !== 1 || !isClearOfWalls(t.x, t.z, t.scale, t.species, 1.0, 0.262, 1) ||
      !gridMod.clearOfRails(t.x, t.z, 0.4 * t.scale, { scale: t.scale, species: t.species })) bad++;
  }
  console.log(`open trees: ${sites.length} on ${patchHa.toFixed(1)} ha (${(sites.length / patchHa).toFixed(2)} per ha), ${ms.toFixed(0)} ms, ` +
    `nearest existing tree ${minExisting.toFixed(2)} m, nearest new tree ${minNew.toFixed(2)} m, failing ${bad}`);
  assert.equal(bad, 0);
  assert.ok(minExisting >= 2.5 && minNew >= 2.5);
  assert.equal(propColliders.length, gridProps.length + sites.length);
  assert.ok(sites.length / patchHa >= 0.5 && sites.length / patchHa <= 1, `${sites.length} trees on ${patchHa} ha`);
  assert.ok(ms < 100, `${ms} ms`);
});
