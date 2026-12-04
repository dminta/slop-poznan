// Bare block land mask (js/open-land.js): synthetic grid for the exclusions, the real built city for the survey area.
// Real city measured 2026-12-04: 1,411 ha in about 150 ms (survey reference 1,432 ha, 1 m raster); 1,391 patches of 100+
// cells (1,039 ha) traced in about 100 ms.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { loadModule } = require('./helpers/module.cjs');

const source = (name) => readFileSync(join(__dirname, '../js', `${name}.js`), 'utf8');

const sq = (x0, x1, z0, z1) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
const flat = (x0, x1, z0, z1) => [x0, z0, x1, z0, x1, z1, x0, z1];

let rasterBlankLand, tracePatches;
test.before(async () => { ({ rasterBlankLand, tracePatches } = await import('../js/open-land.js')); });

test('footprint, yard, park, plaza, landmark, landuse and kerb cells are excluded; open cells stay', () => {
  // One 100 x 100 m block at the origin of a 100 m square world, 4 m cells
  const at = (r, x, z) => r.mask[Math.floor((z - r.z0) / r.res) * r.w + Math.floor((x - r.x0) / r.res)];
  const r = rasterBlankLand({
    bounds: { minX: 0, maxX: 100, minZ: 0, maxZ: 100 },
    blocks: [{ poly: sq(0, 100, 0, 100) }, { poly: sq(0, 4, 0, 4), median: true }],
    landRings: [sq(0, 100, 0, 100)],
    landHoles: [{ ring: sq(90, 100, 90, 100) }],
    buildings: [{ footprints: [{ x0: 10, x1: 20, z0: 10, z1: 20 }, { pts: sq(30, 40, 10, 20) }, { x0: 0, x1: 100, z0: 0, z1: 100, y0: 5 }],
      yards: [{ x0: 10, x1: 20, z0: 30, z1: 40 }] }],
    parks: [{ rings: [flat(30, 40, 30, 40)] }],
    plazas: [{ ring: flat(50, 60, 30, 40) }],
    landmarkSites: { a: { x: 75, z: 25, w: 6, d: 6, ang: 0 } },
    landuse: { meadow: [[0, flat(10, 30, 50, 70), flat(16, 24, 56, 64)]] }
  });
  assert.equal(r.w, 25);
  assert.equal(at(r, 14, 14), 0, 'footprint rect');
  assert.equal(at(r, 34, 14), 0, 'footprint polygon');
  assert.equal(at(r, 14, 34), 0, 'yard');
  assert.equal(at(r, 34, 34), 0, 'park');
  assert.equal(at(r, 54, 34), 0, 'plaza');
  assert.equal(at(r, 75, 25), 0, 'landmark site');
  assert.equal(at(r, 14, 54), 0, 'landuse patch');
  assert.equal(at(r, 20, 60), 1, 'a hole of a landuse patch stays open');
  assert.equal(at(r, 2, 50), 0, 'kerb band');
  assert.equal(at(r, 50, 2), 0, 'kerb band, other side');
  assert.equal(at(r, 95, 95), 0, 'water hole');
  assert.equal(at(r, 2, 2), 0, 'median block is not an island');
  assert.equal(at(r, 50, 70), 1, 'open land');
  assert.equal(at(r, 80, 80), 1, 'upper-tier footprint does not take ground cells');
  assert.equal(r.cells, r.mask.reduce((t, v) => t + v, 0));
  assert.equal(r.areaHa, r.cells * 16 / 1e4);
});

test('turned yards cover their rotated footprint', () => {
  const r = rasterBlankLand({
    bounds: { minX: 0, maxX: 100, minZ: 0, maxZ: 100 }, blocks: [{ poly: sq(0, 100, 0, 100) }],
    landRings: [sq(0, 100, 0, 100)], landHoles: [],
    buildings: [{ footprints: [], yards: [{ x0: 40, x1: 80, z0: 48, z1: 52, ry: Math.PI / 2 }] }], parks: [], plazas: []
  });
  const at = (x, z) => r.mask[Math.floor(z / 4) * r.w + Math.floor(x / 4)];
  assert.equal(at(60, 30), 0, 'a 40 x 4 m yard turned a quarter turn runs along z');
  assert.equal(at(60, 66), 0);
  assert.equal(at(30, 50), 1, 'its unturned extent is free');
});

const area = (r) => {
  let a = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1];
  return a / 2;
};

test('tracePatches: a ring with a hole gives one GEO.landuse-shaped patch; tiny components drop; deterministic', () => {
  const g = { x0: 0, z0: 0, res: 4, w: 40, h: 40 };
  const mask = new Uint8Array(g.w * g.h);
  const fill = (i0, i1, j0, j1, v) => { for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) mask[j * g.w + i] = v; };
  fill(5, 30, 5, 30, 1); // 25 x 25 cells
  fill(14, 20, 14, 20, 0); // 6 x 6 cell hole
  fill(34, 36, 34, 36, 1); // 2 x 2 component: 4 cells, below minCells
  fill(33, 34, 5, 15, 1); // 1 x 10 cell sliver: below minCells
  const raster = { mask, ...g, cells: 0, areaHa: 0 };
  const patches = tracePatches(raster, 20);
  assert.equal(patches.length, 1);
  const [ang, ring, ...holes] = patches[0];
  assert.equal(typeof ang, 'number');
  assert.ok(ang >= -Math.PI / 4 && ang <= Math.PI / 4);
  assert.ok(Array.isArray(ring) && ring.length >= 6 && ring.length % 2 === 0 && ring.every(Number.isFinite));
  assert.equal(holes.length, 1);
  assert.ok(holes[0].length >= 6 && holes[0].length % 2 === 0);
  assert.ok(area(ring) > 0, 'outer ring in raster winding');
  assert.equal(Math.abs(area(ring)), 100 * 100, 'a 100 m square outline');
  assert.equal(Math.abs(area(holes[0])), 24 * 24);
  assert.ok(ring.every((v) => Math.round(v * 10) === v * 10), 'rounded to 0.1 m');
  assert.deepEqual(tracePatches(raster, 20), patches, 'deterministic');
  fill(33, 34, 5, 35, 1); // a 1 x 30 cell sliver is a patch of its own, until the opening removes it
  assert.equal(tracePatches(raster, 20).length, 2);
  assert.equal(tracePatches(raster, 20, 4, 1).length, 1, 'opening drops the sliver');
  assert.equal(tracePatches(raster, 5000).length, 0, 'a minimum above every component drops all');
  assert.equal(tracePatches({ ...raster, mask: new Uint8Array(g.w * g.h) }, 1).length, 0);
});

test('real city: bare land matches the 1 m survey (1,432 ha) within 3 %; raster and trace stay within a 3x margin of their measured ~150 ms and ~110 ms', async () => {
  const config = await import('../js/city-config.js');
  const { GEO } = await import('../js/geodata.js');
  const stub = (() => {
    const fn = function () {};
    const proxy = new Proxy(fn, {
      get(_t, key) {
        if (key === Symbol.toPrimitive) return () => 0;
        if (key === Symbol.iterator) return undefined;
        if (key === 'then') return undefined;
        return proxy;
      },
      set: () => true, apply: () => proxy, construct: () => proxy
    });
    return proxy;
  })();
  const city = loadModule(source('buildings'), {
    imports: { 'three/webgpu': stub, 'three/addons/utils/BufferGeometryUtils.js': stub, 'three/tsl': stub, './balconies.js': stub,
      './tsl-materials.js': stub, './roofs.js': stub, './city-config.js': config, './geodata.js': { GEO },
      './city-grid.js': { pavedPlazaRects: [], parkTreeSites: [], railClearance: () => Infinity, sidewalkBlocks: [] } },
    globals: { console: { info() {}, log() {}, warn() {} }, document: stub, Math, Map, Set, WeakMap, Object, Array, Number, JSON,
      Infinity, NaN, Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array },
    filename: 'buildings.js'
  }).buildCityBlocks(stub);
  const opts = { bounds: config.CITY_BOUNDS, blocks: config.BLOCKS, landRings: config.LAND_RINGS, landHoles: config.LAND_HOLES,
    buildings: city.allBlocks, parks: GEO.parks, plazas: GEO.plazas, landmarkSites: config.LANDMARK_SITES, landuse: GEO.landuse };
  rasterBlankLand(opts); // warm up
  const t0 = performance.now();
  const r = rasterBlankLand(opts);
  const ms = performance.now() - t0;
  console.log(`open land: ${r.areaHa.toFixed(1)} ha, ${ms.toFixed(0)} ms`);
  if (process.env.HIST) {
    const { mask, w, h } = r, seen = new Uint8Array(mask.length), hist = {};
    for (let s0 = 0; s0 < mask.length; s0++) {
      if (!mask[s0] || seen[s0]) continue;
      const st = [s0]; seen[s0] = 1; let n = 0;
      while (st.length) { const p = st.pop(); n++; const i = p % w;
        for (const q of [i > 0 ? p - 1 : -1, i < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p + w < w * h ? p + w : -1]) if (q >= 0 && mask[q] && !seen[q]) { seen[q] = 1; st.push(q); } }
      const k = n < 10 ? '<10' : n < 25 ? '<25' : n < 100 ? '<100' : n < 625 ? '<625' : '>=625';
      hist[k] = hist[k] || [0, 0]; hist[k][0]++; hist[k][1] += n * 16 / 1e4;
    }
    console.log('HIST', JSON.stringify(hist));
    return;
  }
  const MIN_CELLS = 100; // 0.16 ha
  tracePatches(r, MIN_CELLS); // warm up
  const t1 = performance.now();
  const patches = tracePatches(r, MIN_CELLS);
  const traceMs = performance.now() - t1;
  // Mask cells in 4-connected components of at least MIN_CELLS: what the patches should add up to
  const keptHa = (() => {
    const { mask, w, h } = r, seen = new Uint8Array(mask.length);
    let kept = 0;
    for (let s0 = 0; s0 < mask.length; s0++) {
      if (!mask[s0] || seen[s0]) continue;
      const st = [s0];
      seen[s0] = 1;
      let n = 0;
      while (st.length) {
        const p = st.pop(), i = p % w;
        n++;
        for (const q of [i > 0 ? p - 1 : -1, i < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p + w < w * h ? p + w : -1]) {
          if (q >= 0 && mask[q] && !seen[q]) { seen[q] = 1; st.push(q); }
        }
      }
      if (n >= MIN_CELLS) kept += n;
    }
    return (kept * r.res * r.res) / 1e4;
  })();
  // Nearest patch vertex to a block outline (the kerb), through a 64 m hash of the outline edges
  const edgeGrid = new Map();
  for (const blk of config.BLOCKS) {
    if (blk.median || !blk.poly || blk.poly.length < 3) continue;
    for (let i = 0, j = blk.poly.length - 1; i < blk.poly.length; j = i++) {
      const a = blk.poly[j], b = blk.poly[i];
      for (let gx = Math.floor((Math.min(a.x, b.x) - 8) / 64); gx <= Math.floor((Math.max(a.x, b.x) + 8) / 64); gx++) {
        for (let gz = Math.floor((Math.min(a.z, b.z) - 8) / 64); gz <= Math.floor((Math.max(a.z, b.z) + 8) / 64); gz++) {
          const key = gx * 100000 + gz;
          (edgeGrid.get(key) || edgeGrid.set(key, []).get(key)).push([a, b]);
        }
      }
    }
  }
  let patchHa = 0, minKerb = Infinity;
  for (const [, ...rings] of patches) {
    rings.forEach((ring, k) => { patchHa += (k ? -1 : 1) * Math.abs(area(ring)) / 1e4; });
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i += 2) {
        const x = ring[i], z = ring[i + 1];
        for (const [a, b] of edgeGrid.get(Math.floor(x / 64) * 100000 + Math.floor(z / 64)) || []) {
          const dx = b.x - a.x, dz = b.z - a.z;
          const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
          minKerb = Math.min(minKerb, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
        }
      }
    }
  }
  // Measured 2026-12-04: the 4 m mask is fragmented (51 k components under 10 cells hold 151 ha, 4,100 under 100 cells another
  // 222 ha), so the 100-cell minimum keeps 1,037 ha of the 1,411 and the traced patches match that within 0.2 %. Patch
  // outlines keep every cell corner; cell centres sit 4.6 m off the kerb, so the nearest vertex is about 1.7 m from it
  // (logged, not asserted: the 4 m clearance holds for cell centres only).
  console.log(`open land patches: ${patches.length}, ${patchHa.toFixed(1)} ha (mask ${r.areaHa.toFixed(1)} ha, ` +
    `components of ${MIN_CELLS}+ cells ${keptHa.toFixed(1)} ha), ${traceMs.toFixed(0)} ms, nearest vertex to a kerb outline ${minKerb.toFixed(2)} m`);
  assert.ok(Math.abs(patchHa - keptHa) / keptHa < 0.02, `${patchHa} ha vs kept components ${keptHa}`);
  assert.ok(traceMs < 450, `${traceMs} ms`);
  assert.ok(Math.abs(r.areaHa - 1432) / 1432 < 0.03, `${r.areaHa} ha`);
  assert.ok(ms < 600, `${ms} ms`);
  // Task 3 numbers: the maintainer's settings (7 m kerb band, 100-cell minimum) through buildOpenGround, stub three
  const wide = rasterBlankLand({ ...opts, kerbBand: 7 });
  const widePatches = tracePatches(wide, 100);
  const { buildOpenGround } = openGroundWorld();
  buildOpenGround(widePatches); // warm up
  const t2 = performance.now();
  const ground = buildOpenGround(widePatches);
  const buildMs = performance.now() - t2;
  console.log(`open ground (kerb band 7 m): ${widePatches.length} patches, ${ground.stats.ha} ha, ${ground.stats.tris} tris, ` +
    `${ground.stats.cells} cells, ${buildMs.toFixed(0)} ms (stub three: triangulation not timed)`);
  assert.equal(ground.stats.patches, widePatches.length);
  assert.ok(ground.stats.tris < 300000, `${ground.stats.tris} tris`);
});

// ---- buildOpenGround (js/landuse.js): the traced patches as lawn ground meshes ------------------------------------------
// Stub three: ShapeGeometry reports earcut's triangle count (outer + hole vertices + 2 per hole - 2), merge keeps the sums.
function openGroundWorld() {
  const mats = [];
  class Group { constructor() { this.children = []; } add(c) { this.children.push(c); } }
  class Path { constructor() { this.pts = []; } moveTo(x, y) { this.pts.push([x, y]); } lineTo(x, y) { this.pts.push([x, y]); } closePath() {} }
  class Shape extends Path { constructor() { super(); this.holes = []; } }
  class Color { constructor(h) { this.r = this.g = this.b = h; } }
  const geo = (verts, tris, y) => ({
    verts, tris, y, attributes: { position: { count: verts } }, index: { count: tris * 3 },
    rotateX() {}, translate(_x, ty) { this.y = ty; }, setAttribute(k) { this.attributes[k] = {}; }, dispose() {}
  });
  const THREE = {
    Group, Shape, Path, Color,
    BufferAttribute: class {},
    ShapeGeometry: class { constructor(s) {
      const n = s.pts.length + s.holes.reduce((a, h) => a + h.pts.length, 0);
      return geo(n, n + 2 * s.holes.length - 2, 0);
    } },
    Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } }
  };
  const merge = (list) => {
    const m = geo(list.reduce((a, g) => a + g.verts, 0), list.reduce((a, g) => a + g.tris, 0), list[0].y);
    m.ys = new Set(list.map((g) => g.y));
    return m;
  };
  const m = loadModule(source('landuse'), {
    imports: { 'three/webgpu': THREE, 'three/addons/utils/BufferGeometryUtils.js': { mergeGeometries: merge },
      './geodata.js': { GEO: {} }, './city-config.js': { LANDMARK_SITES: {}, distToWater: () => Infinity },
      './tsl-materials.js': { createParkLawnMaterial: () => { const mat = {}; mats.push(mat); return mat; } } },
    globals: { Math, Map, Set, Object, Array, Number, Float32Array },
    filename: 'landuse.js'
  });
  return { buildOpenGround: m.buildOpenGround, placeOpenTrees: m.placeOpenTrees, mats };
}

test('buildOpenGround merges patches per 512 m cell at y 0.262 on one lawn material', () => {
  const { buildOpenGround, mats } = openGroundWorld();
  const box = (x0, x1, z0, z1) => [x0, z0, x1, z0, x1, z1, x0, z1];
  const patches = [
    [0, box(10, 110, 10, 60)], // 5,000 m2, cell 0,0
    [0, box(200, 300, 100, 200), box(230, 270, 130, 170)], // 10,000 - 1,600 m2 with a hole, cell 0,0
    [0, box(600, 700, 100, 150)], // 5,000 m2, cell 1,0
    [0, box(-80, -20, -90, -30)] // 3,600 m2, cell -1,-1
  ];
  const r = buildOpenGround(patches);
  assert.deepEqual([...r.cells.keys()].sort(), ['-1,-1', '0,0', '1,0']);
  assert.equal(r.group.children.length, 3);
  for (const mesh of r.cells.values()) assert.equal(mesh.geometry.ys.size === 1 && [...mesh.geometry.ys][0], 0.262);
  // Two tris per quad, the holed patch 8 + 2 * 1 - 2 = 8
  assert.equal(r.cells.get('0,0').geometry.tris, 2 + 8);
  assert.equal(r.stats.tris, 2 + 8 + 2 + 2);
  assert.equal(r.stats.patches, 4);
  assert.equal(r.stats.cells, 3);
  assert.equal(r.stats.ha, 2.2); // 0.5 + 0.84 + 0.5 + 0.36
  assert.equal(mats.length, 1, 'one lawn material instance for every cell');
  assert.ok(new Set([...r.cells.values()].map((mesh) => mesh.material)).size === 1);
  assert.equal(JSON.stringify(buildOpenGround([]).stats), JSON.stringify({ patches: 0, cells: 0, tris: 0, ha: 0 }));
});

test('placeOpenTrees: sparse deterministic tier-1 trees keep out of holes, blockers and other trees', () => {
  const { placeOpenTrees } = openGroundWorld();
  const box = (x0, x1, z0, z1) => [x0, z0, x1, z0, x1, z1, x0, z1];
  const patches = [[0, box(0, 600, 0, 600), box(200, 400, 200, 400)]]; // 36 ha - 4 ha = 32 ha
  const fp = [[{ x: 100, z: 100 }, { x: 110, z: 100 }, { x: 110, z: 110 }, { x: 100, z: 110 }]];
  const run = (extra = {}) => {
    const treeSites = [{ x: 50, y: 0.2, z: 50, scale: 1, species: 0, tier: 1 }], propColliders = [];
    const sites = placeOpenTrees(patches, { footprints: new Map([[0, fp]]), colliders: [{ minX: 300, maxX: 310, minZ: 50, maxZ: 60 }],
      treeSites, propColliders, ...extra });
    return { sites, treeSites, propColliders };
  };
  const a = run(), b = run();
  assert.deepEqual(a.sites, b.sites, 'deterministic');
  const perHa = a.sites.length / 32;
  // A synthetic patch loses nothing to the city's clearances (the real city keeps about half: 0.8 per ha), so 25 % of a 36 m grid
  assert.ok(perHa >= 0.5 && perHa <= 2, `${a.sites.length} trees, ${perHa.toFixed(2)} per ha`);
  assert.equal(a.treeSites.length, 1 + a.sites.length, 'sites are appended to treeSites');
  assert.equal(a.propColliders.length, a.sites.length, 'one trunk collider each');
  const all = [{ x: 50, z: 50 }, ...a.sites];
  for (const t of a.sites) {
    assert.equal(t.tier, 1);
    assert.ok(t.collider && t.collider.isTrunk && a.propColliders.includes(t.collider));
    assert.ok(!(t.x > 200 && t.x < 400 && t.z > 200 && t.z < 400), 'not in the hole');
    assert.ok(t.x > 4 && t.x < 596 && t.z > 4 && t.z < 596, 'inset from the outline');
    assert.ok(Math.hypot(t.x - 50, t.z - 50) >= 2.5, 'clear of the OSM-like tree');
    assert.ok(!(t.x > 99 && t.x < 111 && t.z > 99 && t.z < 111), 'clear of the footprint');
    assert.ok(!(t.x > 299 && t.x < 311 && t.z > 49 && t.z < 61), 'clear of the collider');
    for (const o of all) if (o !== t) assert.ok(Math.hypot(t.x - o.x, t.z - o.z) >= 2.5);
  }
  const none = run({ isClearOfWalls: () => false }), norail = run({ clearOfRails: () => false });
  assert.equal(none.sites.length, 0);
  assert.equal(norail.sites.length, 0);
  assert.equal(placeOpenTrees([], {}).length, 0);
});
