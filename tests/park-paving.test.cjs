// tests/park-paving.test.cjs
// Regression tests for park paving, lawns, granite beds, ponds, and planter boxes in park blocks with buildings.

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { loadModule } = require('./helpers/module.cjs');
const { THREE } = require('./helpers/three-stub.cjs');
const baltykDiscoStub = require('./helpers/baltyk-disco-stub.cjs');

function inert() {
  const fn = function () {};
  const proxy = new Proxy(fn, {
    get(_t, key) {
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === 'then' || key === Symbol.iterator) return undefined;
      return proxy;
    },
    set: () => true, apply: () => proxy, construct: () => proxy
  });
  return proxy;
}

const source = (name) => readFileSync(join(__dirname, `../js/${name}.js`), 'utf8');

function setupTestWorld() {
  const config = require('../js/city-config.js');
  const { GEO } = require('../js/geodata.js');
  const stub = inert();
  const globals = {
    console: { info() {}, log() {}, warn() {} }, document: stub, Math, Map, Set, WeakMap, Object, Array, Number, JSON,
    Infinity, NaN, Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array
  };
  const rendering = {
    'three/webgpu': THREE, 'three/tsl': stub,
    'three/addons/utils/BufferGeometryUtils.js': stub, './tsl-materials.js': stub
  };

  // 1. Landmarks
  const kit = loadModule(source('landmark-kit'), { imports: { ...rendering, './city-config.js': config }, globals });
  const clock = loadModule(source('city-clock'), { imports: {}, globals });
  const lmMod = loadModule(source('landmarks'), {
    imports: {
      ...rendering, './city-config.js': config, './geodata.js': { GEO },
      './city-grid.js': { batchStaticGroupMeshes: () => {} },
      './landmark-kit.js': kit,
      './landmarks-rynek.js': loadModule(source('landmarks-rynek'), { imports: { ...rendering, './city-config.js': config, './landmark-kit.js': kit, './city-clock.js': clock }, globals }),
      './landmarks-heritage.js': loadModule(source('landmarks-heritage'), { imports: { ...rendering, './city-config.js': config, './landmark-kit.js': kit }, globals }),
      './landmarks-centrum.js': loadModule(source('landmarks-centrum'), { imports: { ...rendering, './city-config.js': config, './landmark-kit.js': kit }, globals }),
      './landmarks-dworzec.js': loadModule(source('landmarks-dworzec'), { imports: { ...rendering, './city-config.js': config, './landmark-kit.js': kit }, globals }),
      './landmarks-historic.js': loadModule(source('landmarks-historic'), { imports: { ...rendering, './city-config.js': config, './landmark-kit.js': kit }, globals }),
      './landmarks-towers.js': loadModule(source('landmarks-towers'), { imports: { ...rendering, './city-config.js': config, './landmark-kit.js': kit, './baltyk-disco.js': baltykDiscoStub }, globals }),
      './landmarks-piotrowo.js': loadModule(source('landmarks-piotrowo'), { imports: { ...rendering, './city-config.js': config, './geodata.js': { GEO }, './landmark-kit.js': kit }, globals }),
      './landmarks-stadium.js': loadModule(source('landmarks-stadium'), { imports: { ...rendering, './landmark-kit.js': kit }, globals })
    },
    globals
  });
  const landmarks = lmMod.buildLandmarks(new THREE.Group());

  // 2. City Blocks
  const bldMod = loadModule(source('buildings'), {
    imports: {
      ...rendering, './balconies.js': stub, './roofs.js': stub,
      './city-config.js': config, './geodata.js': { GEO },
      './city-grid.js': { pavedPlazaRects: [], parkTreeSites: [], railClearance: () => 100, sidewalkBlocks: [] }
    },
    globals, fastGlobals: true
  });
  const cityBlocks = bldMod.buildCityBlocks(new THREE.Group());

  // 3. City Grid with recorded extruded meshes and planter box counters
  const recordedMeshes = [];
  const emittedPlanterBoxes = [];
  const emittedPlanterHedges = [];

  let gridSrc = 'let __currentBlock = null;\n' + source('city-grid');
  gridSrc = gridSrc.replace(
    'for (const b of BLOCKS) {\n    if (!isParkBlock(b)) continue;',
    'for (const b of BLOCKS) {\n    __currentBlock = null;\n    if (!isParkBlock(b)) continue;\n    __currentBlock = b;'
  );
  gridSrc = gridSrc.replace(
    '// Parks inside blocks that are only partly park',
    '__currentBlock = null;\n  // Parks inside blocks that are only partly park'
  );
  gridSrc = gridSrc.replace(
    'function createExtrudedPolygonMesh(pts, bottomY, height, material, receiveShadow = true, castShadow = false, holes = []) {',
    'function createExtrudedPolygonMesh(pts, bottomY, height, material, receiveShadow = true, castShadow = false, holes = []) {\n    recordedMeshes.push({ pts, bottomY, height, material, holes, blockId: __currentBlock ? __currentBlock.id : null });'
  );
  gridSrc = gridSrc.replace(
    'function addPlanter(x, z, w, d, baseY = PLAZA_Y) {',
    'function addPlanter(x, z, w, d, baseY = PLAZA_Y) {\n    emittedPlanterBoxes.push({ x, z, w, d, baseY });\n    emittedPlanterHedges.push({ x, z, w: w - 0.35, d: d - 0.35, baseY: baseY + 0.55 });'
  );
  gridSrc += '\nexport function getGridHelpers() { return { ringInside, pointInPolygonXZ, polygonCentroidArea, offsetPolygonInward, armiiParkRoadCuts, parkBedOutline, parkBedInset, cutSlab, unionPolygons, offsetPolygon, getParkTreeSites: () => parkTreeSites }; }';

  const gridMod = loadModule(gridSrc, {
    imports: { ...rendering, './city-config.js': config, './geodata.js': { GEO } },
    globals: { ...globals, recordedMeshes, emittedPlanterBoxes, emittedPlanterHedges }, fastGlobals: true
  });

  const buildingColliders = [...landmarks.colliders, ...cityBlocks.colliders];
  const grid = gridMod.buildCityGrid(new THREE.Group(), {
    buildingFootprints: cityBlocks.footprintsByBlock,
    buildingColliders
  });

  cityBlocks.populateLeftoverSlabs?.();

  return {
    config, GEO, landmarks, cityBlocks, gridMod, grid, recordedMeshes,
    emittedPlanterBoxes, emittedPlanterHedges, helpers: gridMod.getGridHelpers()
  };
}

let cachedWorld = null;
function getWorld() {
  if (!cachedWorld) cachedWorld = setupTestWorld();
  return cachedWorld;
}

const isParkBlock = (b) => b.park > 0.6 && !b.median && b.area > 250;
const SURFACE_KIND = (m) => (
  m.bottomY === 0 && Math.abs(m.height - 0.21) < 1e-6 ? 'curb' :
  m.bottomY === 0 && Math.abs(m.height - 0.26) < 1e-6 ? 'paving' :
  m.bottomY === 0.2 && Math.abs(m.height - 0.2) < 1e-6 ? 'granite' :
  m.bottomY === 0.3 && Math.abs(m.height - 0.11) < 1e-6 ? 'lawn' : null
);
const KINDS = ['curb', 'paving', 'granite', 'lawn'];

// Real three triangulation of a recorded mesh, in world xz, cached: the coverage and triangulation tests share it
const triCache = new WeakMap();
function triangulate(m) {
  if (triCache.has(m)) return triCache.get(m);
  const mk = (x, y) => ({ x, y, equals(o) { return Math.abs(o.x - x) < 1e-4 && Math.abs(o.y - y) < 1e-4; } });
  const v = m.pts.map((p) => mk(p.x, -p.z));
  const verts = THREE.ShapeUtils.isClockWise(v) ? v : v.slice().reverse();
  const hs = m.holes.map((h) => {
    const hv = h.map((p) => mk(p.x, -p.z));
    return THREE.ShapeUtils.isClockWise(hv) ? hv.slice().reverse() : hv;
  });
  const all = verts.concat(...hs);
  const tris = THREE.ShapeUtils.triangulateShape(verts, hs).map((f) => f.map((i) => ({ x: all[i].x, z: -all[i].y })));
  triCache.set(m, tris);
  return tris;
}

// Scanline raster over a block's bounds (cell centres, row-major). `fillRing` writes `val` (1 to mark, 0 to clear) over
// every span inside a ring by even-odd; `fillWinding` writes the two reference flags of a cell straight from the span's
// winding number (bit 0: wound the outline's own way, bit 1: odd cover); `fillTriangle` counts triangle cover. Every
// fill also widens the touched column range of each row it visits (`lo`/`hi`), so the per-cell passes below walk the
// park outline and its meshes instead of the whole block box: only 43% of the 100.3 M cells measured on 2026-12-03 lie
// inside the outlines.
function sampleRaster(x0, z0, nx, nz, step) {
  return {
    x0, z0, nx, nz, step, rows: Array.from({ length: nz }, () => []),
    lo: new Int32Array(nz).fill(nx), hi: new Int32Array(nz).fill(-1)
  };
}
function makeRaster(b, step) {
  const x0 = b.minX - 1, z0 = b.minZ - 1;
  return sampleRaster(x0, z0, Math.ceil((b.maxX - b.minX + 2) / step), Math.ceil((b.maxZ - b.minZ + 2) / step), step);
}
function resetBounds(g) {
  g.lo.fill(g.nx);
  g.hi.fill(-1);
}
function touch(g, iz, s, e) {
  if (s > e) return;
  if (s < g.lo[iz]) g.lo[iz] = s;
  if (e > g.hi[iz]) g.hi[iz] = e;
}
function fillRing(g, mask, ring, val) {
  const { x0, z0, nx, nz, step, rows } = g;
  let r0 = nz, r1 = -1;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], c = ring[i];
    if (a.z === c.z) continue;
    const lo = Math.min(a.z, c.z), hi = Math.max(a.z, c.z);
    const s = Math.max(0, Math.ceil((lo - z0) / step - 0.5)), e = Math.min(nz - 1, Math.ceil((hi - z0) / step - 0.5) - 1);
    for (let iz = s; iz <= e; iz++) {
      const zc = z0 + (iz + 0.5) * step;
      rows[iz].push(a.x + ((zc - a.z) * (c.x - a.x)) / (c.z - a.z));
    }
    if (s < r0) r0 = s;
    if (e > r1) r1 = e;
  }
  for (let iz = r0; iz <= r1; iz++) {
    const xs = rows[iz];
    if (!xs.length) continue;
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const s = Math.max(0, Math.ceil((xs[k] - x0) / step - 0.5));
      const e = Math.min(nx - 1, Math.ceil((xs[k + 1] - x0) / step - 0.5) - 1);
      const row = iz * nx;
      for (let ix = s; ix <= e; ix++) mask[row + ix] = val;
      touch(g, iz, s, e);
    }
    xs.length = 0;
  }
}

// The winding fill writes the two reference flags directly instead of a winding raster plus a per-cell comparison pass
// (600 ms of the 3.6 s raster). A positive shoelace area winds its inside to -1 with these crossing directions.
function fillWinding(g, mask, ring, positive) {
  const { x0, z0, nx, nz, step } = g;
  const rows = new Map();
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], c = ring[i];
    if (a.z === c.z) continue;
    const s = Math.max(0, Math.ceil((Math.min(a.z, c.z) - z0) / step - 0.5));
    const e = Math.min(nz - 1, Math.ceil((Math.max(a.z, c.z) - z0) / step - 0.5) - 1);
    for (let iz = s; iz <= e; iz++) {
      const zc = z0 + (iz + 0.5) * step;
      if (!rows.has(iz)) rows.set(iz, []);
      rows.get(iz).push([a.x + ((zc - a.z) * (c.x - a.x)) / (c.z - a.z), c.z > a.z ? 1 : -1]);
    }
  }
  for (const [iz, xs] of rows) {
    xs.sort((p, q) => p[0] - q[0]);
    let w = 0;
    for (let k = 0; k + 1 < xs.length; k++) {
      w += xs[k][1];
      if (!w) continue;
      const s = Math.max(0, Math.ceil((xs[k][0] - x0) / step - 0.5));
      const e = Math.min(nx - 1, Math.ceil((xs[k + 1][0] - x0) / step - 0.5) - 1);
      const f = ((w > 0) === positive ? 0 : 1) | ((w & 1) << 1);
      for (let ix = s; ix <= e; ix++) mask[iz * nx + ix] = f;
      touch(g, iz, s, e);
    }
  }
}

// One real triangle into the cover mask, exactly as a fillRing span pass would do it (same edges start-to-end, same
// crossing x, same cell span, same 255 saturation) but without the per-row crossing list and sort, which cost 820 ms of
// the 3.6 s coverage raster. A row meets a closed boundary an even number of times, so a triangle yields 0 or 2
// crossings per row.
const _tx = new Float64Array(3), _tz = new Float64Array(3), _cx = new Float64Array(3), _cz = new Float64Array(3);
const _s = new Int32Array(3), _e = new Int32Array(3);
function fillTriangle(g, mask, tr) {
  const { x0, z0, nx, nz, step } = g;
  let r0 = nz, r1 = -1;
  for (let k = 0; k < 3; k++) {
    const a = tr[k], c = tr[k === 2 ? 0 : k + 1];
    _tx[k] = a.x; _tz[k] = a.z; _cx[k] = c.x; _cz[k] = c.z;
    _s[k] = 1; _e[k] = 0;
    if (a.z === c.z) continue;
    const lo = Math.min(a.z, c.z), hi = Math.max(a.z, c.z);
    const s = Math.max(0, Math.ceil((lo - z0) / step - 0.5)), e = Math.min(nz - 1, Math.ceil((hi - z0) / step - 0.5) - 1);
    _s[k] = s; _e[k] = e;
    if (s < r0) r0 = s;
    if (e > r1) r1 = e;
  }
  for (let iz = r0; iz <= r1; iz++) {
    const zc = z0 + (iz + 0.5) * step;
    let xa = 0, xb = 0, n = 0;
    for (let k = 0; k < 3; k++) {
      if (iz < _s[k] || iz > _e[k]) continue;
      const x = _tx[k] + ((zc - _tz[k]) * (_cx[k] - _tx[k])) / (_cz[k] - _tz[k]);
      if (n === 0) xa = x; else xb = x;
      n++;
    }
    if (n !== 2) continue;
    if (xb < xa) { const t = xa; xa = xb; xb = t; }
    const s = Math.max(0, Math.ceil((xa - x0) / step - 0.5));
    const e = Math.min(nx - 1, Math.ceil((xb - x0) / step - 0.5) - 1);
    const row = iz * nx;
    for (let ix = s; ix <= e; ix++) if (mask[row + ix] < 255) mask[row + ix]++;
    touch(g, iz, s, e);
  }
}

// Per-kind raster comparison of the emitted surfaces of the 42 park blocks with buildings (real triangles), at 0.5 m,
// computed once. The inset bed and lawn outlines fold across themselves at narrow walks, so there are two references
// (like the measurement scripts): `missing` counts cells wound the outline's own way (a retrograde fold loop is not
// meant to be lawn) and `extra` counts cover outside the outline by even-odd; both minus ponds or pond paths, road
// corridors and footprints.
let cachedCoverage = null;
function surfaceCoverage() {
  if (cachedCoverage) return cachedCoverage;
  const { config, cityBlocks, helpers, recordedMeshes } = getWorld();
  const STEP = 0.5, A = STEP * STEP;
  const tot = {};
  for (const k of KINDS) tot[k] = { underFp: 0, missing: 0, extra: 0, multi: 0 };
  const perBlock = [];
  let footprint = 0, blocks = 0;
  for (const b of config.BLOCKS) {
    if (!isParkBlock(b) || !b.buildings) continue;
    blocks++;
    const g = makeRaster(b, STEP);
    const { nx, nz } = g;
    const n = nx * nz;
    // The masks are reused by all four kinds and cleared in place: block 0 alone spans 17.2 M cells (5724 × 3007), so
    // fresh 17-34 MB allocations per kind cost more in page faults than the comparisons they hold.
    const fp = new Uint8Array(n), flags = new Uint8Array(n), cov = new Uint8Array(n);
    const bHoles = cityBlocks.footprintsByBlock.get(b.id) || [];
    for (const h of bHoles) fillRing(g, fp, h, 1);
    let fpCount = 0;
    for (let iz = 0, base = 0; iz < nz; iz++, base += nx) {
      for (let i = base + g.lo[iz], end = base + g.hi[iz]; i <= end; i++) fpCount += fp[i];
    }
    footprint += fpCount * A;
    resetBounds(g);
    // Open-air enclosed courtyards inside perimeter buildings are deliberately re-emitted by city-grid.js as curb
    // and paving slabs (not granite beds or park lawns), so exclude them from expected granite/lawn coverage.
    const courtyards = bHoles.length > 0 ? (helpers.unionPolygons(bHoles).courtyards || []) : [];

    const ponds = config.LAND_HOLES.map((h) => h.ring).filter((h) => helpers.ringInside(b.poly, h));
    const roadCuts = helpers.armiiParkRoadCuts(b) || b.roadCut;
    const bed = helpers.offsetPolygonInward(helpers.parkBedOutline(b), helpers.parkBedInset(b, roadCuts));
    const bedHoles = bed ? ponds.map((h) => {
      const path = helpers.offsetPolygon(h, -2.0);
      return path && helpers.ringInside(bed, path) ? path : h;
    }).filter((h) => helpers.ringInside(bed, h)) : [];
    const lawnTop = bed && helpers.offsetPolygonInward(bed, 0.3);
    const outlines = {
      curb: [b.poly, ponds],
      paving: [helpers.offsetPolygonInward(b.poly, 0.1) || b.poly, ponds],
      granite: [bed, [...bedHoles, ...courtyards]],
      lawn: [lawnTop, [...bedHoles, ...courtyards]]
    };
    const meshes = recordedMeshes.filter((m) => m.blockId === b.id);
    const row = { id: b.id };
    for (const k of KINDS) {
      const [outline, holes] = outlines[k];
      flags.fill(0, 0, n);
      cov.fill(0, 0, n);
      resetBounds(g);
      if (outline) {
        fillWinding(g, flags, outline, helpers.polygonCentroidArea(outline) > 0);
        for (const h of holes) fillRing(g, flags, h, 0);
      }
      // cutSlab removes each corridor quad: the segment lengthened and widened by its half width. Every cell it can
      // clear lies inside the quad's bounds, so each cut walks only those rows and columns.
      for (const [ax, az, bx, bz, half] of roadCuts || []) {
        const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
        const e0x = ax - ux * half, e0z = az - uz * half, e1x = bx + ux * half, e1z = bz + uz * half;
        const hx = uz * half, hz = -ux * half;
        const minX = Math.min(e0x - hx, e0x + hx, e1x - hx, e1x + hx);
        const maxX = Math.max(e0x - hx, e0x + hx, e1x - hx, e1x + hx);
        const minZ = Math.min(e0z - hz, e0z + hz, e1z - hz, e1z + hz);
        const maxZ = Math.max(e0z - hz, e0z + hz, e1z - hz, e1z + hz);
        const ix0 = Math.max(0, Math.floor((minX - g.x0) / STEP));
        const ix1 = Math.min(nx - 1, Math.ceil((maxX - g.x0) / STEP));
        const iz0 = Math.max(0, Math.floor((minZ - g.z0) / STEP));
        const iz1 = Math.min(nz - 1, Math.ceil((maxZ - g.z0) / STEP));
        for (let iz = iz0; iz <= iz1; iz++) {
          const z = g.z0 + (iz + 0.5) * STEP - az;
          for (let ix = ix0, i = iz * nx + ix0; ix <= ix1; ix++, i++) {
            if (!flags[i]) continue;
            const x = g.x0 + (ix + 0.5) * STEP - ax;
            const t = x * ux + z * uz;
            if (t > -half && t < len + half && Math.abs(x * uz - z * ux) < half) flags[i] = 0;
          }
        }
      }
      for (const m of meshes) if (SURFACE_KIND(m) === k) for (const tr of triangulate(m)) fillTriangle(g, cov, tr);
      // cells × A is exact (A = 0.25), so counting and scaling once matches adding A per cell
      let underFp = 0, missing = 0, extra = 0, multi = 0;
      for (let iz = 0, base = 0; iz < nz; iz++, base += nx) {
        for (let i = base + g.lo[iz], end = base + g.hi[iz]; i <= end; i++) {
          const c = cov[i], f = flags[i];
          if (c > 1) multi++;
          if (fp[i]) { if (c) underFp++; continue; }
          if (!c) { if (f & 1) missing++; continue; }
          if (!(f & 2)) extra++;
        }
      }
      const r = { underFp: underFp * A, missing: missing * A, extra: extra * A, multi: multi * A };
      for (const f of Object.keys(r)) tot[k][f] += r[f];
      row[k] = r;
    }
    perBlock.push(row);
  }
  cachedCoverage = { tot, perBlock, footprint, blocks };
  return cachedCoverage;
}

test('park blocks with buildings: no curb or paving under footprints, granite and lawn match the intended region', () => {
  const { tot, perBlock, footprint, blocks } = surfaceCoverage();
  assert.equal(blocks, 44, 'all 44 park blocks with buildings checked');
  // ground footprint union across the 44 blocks, 0.5 m raster (239,736 m² after the central density pass on
  // 2026-11-08; 243,502 m² after the park facility carve-out put Hala Arena, Enea Stadion and the other mapped
  // sports centres back on their OSM lots; 305,226 m² after the park-building pass restored the ordinary mapped
  // buildings of 873, 966, 1164, 1268, 884 and 403 as lots; 337,613 m² with the Etap 1 park block at Marcelin;
  // 366,371 m² with the two Etap 2 park blocks west of Ławica; 363,730 m² after the 2026-11-10 legacy gate, which
  // builds the park blocks of Wilda/Łazarz/Jeżyce with the 4d14df9 island-share budget and without their mapped
  // objects and fallback lots, except LEGACY_OBJECTS; 359,392.5 m² after suppressing the 17 generic footprints
  // inside Termy Maltańskie on park block 612 via commitLandmarkReserves on 2026-11-28)
  assert.ok(footprint > 358100 && footprint < 360600, `footprint union ~359.4k m² (got ${footprint})`);
  const fmt = (k) => JSON.stringify(tot[k]);
  for (const row of perBlock) {
    assert.equal(row.curb.underFp, 0, `block ${row.id} curb under footprints`);
    assert.equal(row.paving.underFp, 0, `block ${row.id} paving under footprints`);
  }
  // Tolerances sit ~12–14 % above the 2026-11-26 measurement (m²), with enclosed building courtyards (re-emitted as
  // curb + paving slabs by city-grid.js) excluded from expected granite/lawn coverage: granite under footprints 18.75,
  // missing 29.75; lawn under footprints 14.75, missing 15.75; curb missing 0.25, multi 0.5; paving 0; no cover outside
  // the even-odd outline. Before footprints were cut, granite and lawn under footprints were ~238,600 m² each.
  assert.ok(tot.granite.underFp < 30, `granite under footprints ${fmt('granite')}`);
  assert.ok(tot.lawn.underFp < 30, `lawn under footprints ${fmt('lawn')}`);
  assert.ok(tot.granite.missing < 34, `granite missing outside footprints ${fmt('granite')}`);
  assert.ok(tot.lawn.missing < 18, `lawn missing outside footprints ${fmt('lawn')}`);
  for (const k of KINDS) {
    if (k === 'curb' || k === 'paving') assert.ok(tot[k].missing < 5, `${k} missing outside footprints ${fmt(k)}`);
    assert.ok(tot[k].extra < 10, `${k} outside the intended region ${fmt(k)}`);
    assert.ok(tot[k].multi < 10, `${k} double cover ${fmt(k)}`);
  }
});

test('real triangulation: every park surface mesh of the 42 blocks triangulates to its area with no fill in holes', () => {
  const { config, recordedMeshes, helpers } = getWorld();
  const parkBlocks = new Set(config.BLOCKS.filter((b) => isParkBlock(b) && b.buildings > 0).map((b) => b.id));
  assert.equal(parkBlocks.size, 44, 'all 44 park blocks with buildings checked');

  const triArea = (a, b, c) => 0.5 * Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
  const polyArea = (pts) => {
    let a = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j].x * pts[i].z - pts[i].x * pts[j].z;
    return 0.5 * Math.abs(a);
  };

  let checked = 0, worst = 0;
  for (const m of recordedMeshes) {
    if (!parkBlocks.has(m.blockId) || !SURFACE_KIND(m)) continue;
    checked++;
    const id = m.blockId;
    // Hole boxes, also used by the sampling below: a vertex outside the other hole's box cannot be inside it, so the
    // pairwise ray tests only run for the few holes whose boxes meet
    const hb = m.holes.map((h) => [
      Math.min(...h.map((p) => p.x)), Math.max(...h.map((p) => p.x)),
      Math.min(...h.map((p) => p.z)), Math.max(...h.map((p) => p.z))
    ]);
    const inBox = (b, p) => p.x >= b[0] && p.x <= b[1] && p.z >= b[2] && p.z <= b[3];
    // 1. Disjoint holes: zero overlapping/touching hole pairs
    for (let i = 0; i < m.holes.length; i++) {
      for (let j = i + 1; j < m.holes.length; j++) {
        const a = m.holes[i], bH = m.holes[j];
        const overlap = a.some((p) => inBox(hb[j], p) && helpers.pointInPolygonXZ(bH, p.x, p.z)) ||
                        bH.some((p) => inBox(hb[i], p) && helpers.pointInPolygonXZ(a, p.x, p.z));
        assert.equal(overlap, false, `Block ${id} mesh holes must not overlap or touch`);
      }
    }

    // 2. Real three triangulation covers exactly the outline minus its holes: 0.00 m² error measured on 2026-11-05
    // for every mesh (block 966's lawn was 163.5 m² before holes cut by a concave outline stretch were clipped)
    const tris = triangulate(m);
    const actualArea = tris.reduce((sum, t) => sum + triArea(t[0], t[1], t[2]), 0);
    const expectedArea = polyArea(m.pts) - m.holes.reduce((sum, h) => sum + polyArea(h), 0);
    const areaErr = Math.abs(actualArea - expectedArea);
    worst = Math.max(worst, areaErr);
    assert.ok(areaErr < 1.0, `Block ${id} ${SURFACE_KIND(m)} triangulated area err ${areaErr.toFixed(2)} m² must be < 1 m²`);
    if (!m.holes.length) continue;

    // 3. No triangle inside a hole (1 m samples over each hole)
    const tb = tris.map((tr) => [
      Math.min(tr[0].x, tr[1].x, tr[2].x), Math.max(tr[0].x, tr[1].x, tr[2].x),
      Math.min(tr[0].z, tr[1].z, tr[2].z), Math.max(tr[0].z, tr[1].z, tr[2].z)
    ]);
    const TI = new Map();
    tb.forEach((bb, i) => {
      for (let gx = Math.floor(bb[0] / 8); gx <= Math.floor(bb[1] / 8); gx++) {
        for (let gz = Math.floor(bb[2] / 8); gz <= Math.floor(bb[3] / 8); gz++) {
          const k = gx * 1e6 + gz;
          if (!TI.has(k)) TI.set(k, []);
          TI.get(k).push(i);
        }
      }
    });
    const STEP = 1.0;
    let inHoles = 0;
    for (const [hi, h] of m.holes.entries()) {
      const [minX, maxX, minZ, maxZ] = hb[hi];
      // A hole's sample box can hold thousands of points and the ray test walks every edge of the hole; mark the
      // samples the scanline raster puts inside the hole and keep the exact test for those only (pointInPolygonXZ was
      // 1.5 s of the file's 8.9 s). A sample lying on the ring may be marked where the ray test rejects it, never the
      // other way round, so the cells counted below are unchanged.
      const g = sampleRaster(minX, minZ, Math.ceil((maxX - minX) / STEP), Math.ceil((maxZ - minZ) / STEP), STEP);
      const marked = new Uint8Array(g.nx * g.nz);
      fillRing(g, marked, h, 1);
      let ix = 0;
      for (let x = minX + STEP * 0.5; x < maxX; x += STEP, ix++) {
        let iz = 0;
        for (let z = minZ + STEP * 0.5; z < maxZ; z += STEP, iz++) {
          if (!marked[iz * g.nx + ix] || !helpers.pointInPolygonXZ(h, x, z)) continue;
          const ck = Math.floor(x / 8) * 1e6 + Math.floor(z / 8);
          for (const i of TI.get(ck) || []) {
            const bb = tb[i];
            if (x < bb[0] || x > bb[1] || z < bb[2] || z > bb[3]) continue;
            if (helpers.pointInPolygonXZ(tris[i], x, z)) { inHoles += STEP * STEP; break; }
          }
        }
      }
    }
    assert.equal(inHoles, 0, `Block ${id} ${SURFACE_KIND(m)} must have 0 m² of triangles inside holes (got ${inHoles})`);
  }
  // 252 curb, 252 paving, 266 granite and 262 lawn meshes on 2026-11-05; 894 after the park facility carve-out merged
  // the many small cell lots of block 342's sports centre into one envelope (the remaining blocks keep their meshes);
  // 720 after the 2026-11-10 legacy gate: without mapped objects and fallback lots the legacy park blocks have fewer
  // footprint holes, so fewer curb/paving pieces (the coverage test above still matches every intended region)
  assert.ok(checked > 700, `all park surface meshes checked (got ${checked}, worst error ${worst.toFixed(2)} m²)`);
});

test('pond coverage: Park Sołacki ponds have 0 m² park paving coverage', () => {
  const { config, helpers, recordedMeshes } = getWorld();
  const solacki = config.BLOCKS.find((b) => b.id === 262);
  assert.ok(solacki, 'Park Sołacki block 262 exists');

  const solackiPonds = config.LAND_HOLES.map((h) => h.ring).filter((h) => helpers.ringInside(solacki.poly, h));
  assert.equal(solackiPonds.length, 3, 'Park Sołacki has 3 ponds');

  // Verify that paving meshes intersecting Sołacki have all 3 ponds in their holes
  const solackiPaving = recordedMeshes.filter((m) =>
    m.bottomY === 0.0 && m.blockId === solacki.id
  );
  assert.ok(solackiPaving.length > 0, 'Solacki paving mesh exists');

  for (const m of solackiPaving) {
    for (const pond of solackiPonds) {
      const hasPond = m.holes.some((h) => h === pond || helpers.ringInside(h, pond));
      assert.ok(hasPond, 'Pond must be retained as hole in park paving mesh');
    }
  }

  // Raster verification: sample across the 3 ponds (0.5 m raster). The pond, the paving outline and its holes are
  // marked on each pond's own sample lattice first, so the ray tests run only on the samples that pass the marks (a
  // sample on a ring may be marked where the ray test rejects it, never the other way round, so the area is unchanged).
  const RASTER = 0.5;
  let pondPavingArea = 0;
  for (const pond of solackiPonds) {
    const minX = Math.min(...pond.map((p) => p.x)), maxX = Math.max(...pond.map((p) => p.x));
    const minZ = Math.min(...pond.map((p) => p.z)), maxZ = Math.max(...pond.map((p) => p.z));
    const g = sampleRaster(minX, minZ, Math.ceil((maxX - minX) / RASTER), Math.ceil((maxZ - minZ) / RASTER), RASTER);
    const inPond = new Uint8Array(g.nx * g.nz);
    fillRing(g, inPond, pond, 1);
    const covers = solackiPaving.map((m) => {
      const cover = new Uint8Array(g.nx * g.nz), cut = new Uint8Array(g.nx * g.nz);
      fillRing(g, cover, m.pts, 1);
      for (const h of m.holes) fillRing(g, cut, h, 1);
      return { m, cover, cut };
    });
    let ix = 0;
    for (let x = minX + RASTER * 0.5; x < maxX; x += RASTER, ix++) {
      let iz = 0;
      for (let z = minZ + RASTER * 0.5; z < maxZ; z += RASTER, iz++) {
        const i = iz * g.nx + ix;
        if (!inPond[i] || !helpers.pointInPolygonXZ(pond, x, z)) continue;
        for (const { m, cover, cut } of covers) {
          if (!cover[i] || cut[i] || !helpers.pointInPolygonXZ(m.pts, x, z)) continue;
          if (m.holes.some((h) => helpers.pointInPolygonXZ(h, x, z))) continue;
          pondPavingArea += RASTER * RASTER;
        }
      }
    }
  }
  assert.equal(pondPavingArea, 0, `Park Sołacki ponds must have 0 m² paving coverage (got ${pondPavingArea} m²)`);
});

test('critical gap locations covered by exactly one real triangle', () => {
  const { recordedMeshes, helpers } = getWorld();
  const mk = (x, y) => ({ x, y, equals(o) { return Math.abs(o.x - x) < 1e-4 && Math.abs(o.y - y) < 1e-4; } });

  const ptsToCheck = [
    { id: 612, k: 'lawn', bottomY: 0.3, x: 1556.8, z: 262.3 },
    { id: 613, k: 'granite', bottomY: 0.2, x: 4360.8, z: 1691.3 },
    { id: 613, k: 'lawn', bottomY: 0.3, x: 4192.8, z: 1595.8 },
    { id: 612, k: 'granite', bottomY: 0.2, x: 1464.8, z: 46.8 }
  ];

  for (const pt of ptsToCheck) {
    const meshes = recordedMeshes.filter((m) => m.blockId === pt.id && Math.abs(m.bottomY - pt.bottomY) < 1e-4);
    let triCount = 0;
    for (const m of meshes) {
      const v = m.pts.map((p) => mk(p.x, -p.z));
      const verts = THREE.ShapeUtils.isClockWise(v) ? v : v.slice().reverse();
      const hs = m.holes.map((h) => {
        const hv = h.map((p) => mk(p.x, -p.z));
        return THREE.ShapeUtils.isClockWise(hv) ? hv.slice().reverse() : hv;
      });
      const faces = THREE.ShapeUtils.triangulateShape(verts, hs);
      const all = verts.concat(...hs);
      const tris = faces.map((f) => f.map((idx) => ({ x: all[idx].x, z: -all[idx].y })));
      for (const tr of tris) {
        if (helpers.pointInPolygonXZ(tr, pt.x, pt.z)) triCount++;
      }
    }
    assert.equal(triCount, 1, `Point (${pt.x}, ${pt.z}) in block ${pt.id} ${pt.k} must be covered by exactly 1 real triangle (got ${triCount})`);
  }
});

test('west outskirts park curb and overlapping sidewalk have 1 cm of vertical clearance', () => {
  const { recordedMeshes, helpers } = getWorld();
  const x = -8125.8, z = 543.4;
  const covers = (mesh) => triangulate(mesh).some((triangle) => helpers.pointInPolygonXZ(triangle, x, z));
  const parkCurb = recordedMeshes.find((m) =>
    m.blockId === 1682 && m.bottomY === 0 && m.height < 0.24 && covers(m));
  const sidewalk = recordedMeshes.find((m) => m.blockId === null && m.bottomY === 0.03 && covers(m));

  assert.ok(parkCurb && sidewalk, 'both surfaces cover the surveyed overlap');
  const gap = sidewalk.bottomY + sidewalk.height - parkCurb.height;
  assert.ok(Math.abs(gap - 0.01) < 1e-6, `expected a 0.01 m gap, measured ${gap} m`);
});

test('plaza planters: 140 planters emitted and 0 empty planters across the city', () => {
  const { grid, helpers, emittedPlanterBoxes, emittedPlanterHedges } = getWorld();

  const planterColliders = grid.propColliders.filter(
    (c) => !c.obb && Math.abs(c.maxX - c.minX - 2.4) < 1e-4 && Math.abs(c.maxZ - c.minZ - 2.4) < 1e-4
  );

  // Check emitted meshes/instances: 140 city planters plus the two at the Teatr Polski portico walk (2026-11-12),
  // minus one Stary Rynek planter cleared by the central-block landmarks (2026-11-25) and one on the Kościół Matki
  // Boskiej Bolesnej churchyard lawn, whose yard trees replace it (2026-11-30).
  assert.equal(emittedPlanterBoxes.length, 140, 'exactly 140 granite planter boxes emitted');
  assert.equal(emittedPlanterHedges.length, 140, 'exactly 140 planter hedges emitted');

  // Check emitted colliders: exactly 140 colliders
  assert.equal(planterColliders.length, 140, 'exactly 140 plaza planters emitted');

  // Verify that every remaining planter box has an active tree site inside it (0 empty planters)
  const parkTreeSites = helpers.getParkTreeSites();
  let emptyPlanterCount = 0;
  for (const p of planterColliders) {
    const cx = (p.minX + p.maxX) * 0.5, cz = (p.minZ + p.maxZ) * 0.5;
    const hasTree = parkTreeSites.some((t) => Math.hypot(t.x - cx, t.z - cz) < 1.0);
    if (!hasTree) emptyPlanterCount++;
  }
  assert.equal(emptyPlanterCount, 0, 'every remaining planter box must have an active tree inside');

  // Verify specific dropped baseline locations did NOT emit planters:
  // 1. Domki Budnicze on Stary Rynek: (10.5, 28.1)
  // 2. Stary Browar on Półwiejska: (-689.1, 643.6)
  // 3. Katedra on Ostrów Tumski: (957.5, -330.8)
  const domkiPlanter = planterColliders.some((p) => Math.hypot((p.minX + p.maxX) * 0.5 - 10.5, (p.minZ + p.maxZ) * 0.5 - 28.1) < 2.0);
  const browarPlanter = planterColliders.some((p) => Math.hypot((p.minX + p.maxX) * 0.5 - (-689.1), (p.minZ + p.maxZ) * 0.5 - 643.6) < 2.0);
  const katedraPlanter = planterColliders.some((p) => Math.hypot((p.minX + p.maxX) * 0.5 - 957.5, (p.minZ + p.maxZ) * 0.5 - (-330.8)) < 2.0);
  assert.equal(domkiPlanter, false, 'Domki Budnicze planter dropped at source before emission');
  assert.equal(browarPlanter, false, 'Stary Browar planter dropped at source before emission');
  assert.equal(katedraPlanter, false, 'Katedra planter dropped at source before emission');
});

// Kościół Matki Boskiej Bolesnej's churchyard (2026-11-30): OSM maps the whole yard as the unnamed square PLAZAS[87] with
// the church outline as its hole. city-grid draws a flat lawn slab on it (north, east and south of the church) and plants
// generic yard trees, leaving the Głogowska forecourt and a path round the walls as the existing paving.
function churchyardWorld() {
  const world = getWorld();
  const { config, landmarks, cityBlocks, recordedMeshes } = world;
  const site = config.LANDMARK_SITES['Kościół Matki Boskiej Bolesnej'];
  const yard = config.MB_BOLESNA_CHURCHYARD;
  const inRing = (ring, x, z) => {
    let result = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) result = !result;
    }
    return result;
  };
  const ringDist = (ring, x, z) => {
    let best = Infinity;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      best = Math.min(best, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
    }
    return best;
  };
  const church = [];
  for (let i = 0; i + 1 < site.ring.length; i += 2) church.push({ x: site.ring[i], z: site.ring[i + 1] });
  const onLawn = (x, z) => inRing(yard.lawnOuter, x, z) && !yard.lawnHoles.some((h) => inRing(h, x, z));
  const colliders = [...landmarks.colliders, ...cityBlocks.colliders];
  return { ...world, site, yard, church, inRing, ringDist, onLawn, colliders, lawnMeshes: recordedMeshes.filter((m) => (
    Math.abs(m.bottomY - 0.2) < 1e-9 && Math.abs(m.height - 0.07) < 1e-9 && m.pts === yard.lawnOuter)) };
}

test('Kościół MB Bolesnej churchyard: one lawn slab on the plaza, north, east and south of the church, none inside it', () => {
  const { config, site, yard, church, inRing, ringDist, onLawn, lawnMeshes } = churchyardWorld();
  assert.equal(lawnMeshes.length, 1, 'the yard lawn is drawn once, as the 0.2 m + 0.07 m slab of the part-park lawns');
  assert.equal(lawnMeshes[0].holes.length, 1, 'with the Grota Maryjna plaza as its hole');
  // The square is the OSM plaza with the church outline as its hole; the lawn lies inside it, 0.6 m from its kerb.
  const plaza = config.PLAZAS[87];
  assert.ok(inRing(plaza.ring, site.x, site.z) && plaza.holes.some((h) => inRing(h, site.x, site.z)),
    'PLAZAS[87] surrounds the church and holds its outline as a hole');
  for (const p of yard.lawnOuter) assert.ok(inRing(plaza.ring, p.x, p.z) || ringDist(plaza.ring, p.x, p.z) < 0.7, `lawn vertex (${p.x}, ${p.z}) is on the square`);

  // No lawn inside the church outline, and none within the path round the walls
  const cs = Math.cos(site.ang), sn = Math.sin(site.ang);
  const axis = { x: cs, z: -sn };
  let inside = 0, tooClose = 0;
  for (let x = -2495; x <= -2430; x += 0.5) {
    for (let z = 1755; z <= 1810; z += 0.5) {
      if (!onLawn(x, z)) continue;
      if (inRing(church, x, z)) inside++;
      if (ringDist(church, x, z) < 2.0) tooClose++;
    }
  }
  assert.equal(inside, 0, 'no lawn sample inside the church outline');
  assert.equal(tooClose, 0, 'the path round the walls (2.2 m, 2.0 m after the outline simplification) stays paved');

  // Lawn within 14 m of the walls on the north, east and south sides (areas on a 1 m lattice)
  const side = (x, z) => (x - site.x) * -axis.z + (z - site.z) * axis.x;
  const along = (x, z) => (x - site.x) * axis.x + (z - site.z) * axis.z;
  let north = 0, east = 0, south = 0, west = 0;
  for (let x = -2500; x <= -2420; x += 1) {
    for (let z = 1750; z <= 1815; z += 1) {
      if (!onLawn(x, z) || ringDist(church, x, z) > 14) continue;
      if (along(x, z) < -20) west++;
      else if (along(x, z) > 22) east++;
      else if (side(x, z) < 0) north++;
      else south++;
    }
  }
  assert.ok(north >= 120, `lawn north of the church: ${north} m²`);
  assert.ok(east >= 300, `lawn east of the apse: ${east} m²`);
  assert.ok(south >= 20, `lawn south of the church: ${south} m²`);
  assert.equal(west, 0, 'no lawn on the Głogowska (west) forecourt');

  // Block 1137 (the church lot) takes part of it, and the lawn stays off every other block's road corridor: the nearest
  // road centreline is Głogowska, far beyond its carriageway and sidewalks.
  const block = config.BLOCKS.find((b) => b.id === 1137);
  let inBlock = 0;
  for (let x = block.minX; x <= block.maxX; x += 0.5) {
    for (let z = block.minZ; z <= block.maxZ; z += 0.5) {
      if (onLawn(x, z) && inRing(block.poly, x, z)) inBlock++;
    }
  }
  assert.ok(inBlock * 0.25 >= 40, `block 1137 carries ${(inBlock * 0.25).toFixed(0)} m² of the yard lawn`);
});

test('Kościół MB Bolesnej churchyard: forecourt stays paved and open from Głogowska to the west portal', () => {
  const { config, GEO, grid, landmarks, cityBlocks, site, yard, church, inRing, ringDist, onLawn } = churchyardWorld();
  const steps = landmarks.colliders.filter((c) => c.obb && Math.abs(c.obb.hz - 1.9) < 1e-6 && c.maxY < 0.5 &&
    Math.hypot(c.obb.cx - site.x, c.obb.cz - site.z) < 40);
  assert.equal(steps.length, 3, 'the three entrance steps of the west portal');
  const portal = { x: steps[0].obb.cx, z: steps[0].obb.cz };
  assert.ok(Math.hypot(portal.x + 2483.98, portal.z - 1772.76) < 0.05, 'portal at its pinned place');
  const out = { x: -Math.cos(site.ang), z: Math.sin(site.ang) }; // the facade normal, away from the church
  // The portal's walk: 3 m out (past the steps) to 11 m, where the square meets the Głogowska pavement
  const gate = { x: portal.x + out.x * 11, z: portal.z + out.z * 11 };
  const plaza = config.PLAZAS[87];
  const walk = [];
  for (let t = 0; t <= 1.0001; t += 0.02) {
    walk.push({ x: portal.x + out.x * 3 + (gate.x - portal.x - out.x * 3) * t, z: portal.z + out.z * 3 + (gate.z - portal.z - out.z * 3) * t });
  }
  for (const p of walk) {
    assert.ok(inRing(plaza.ring, p.x, p.z), `forecourt point (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) is on the paved square`);
    assert.equal(onLawn(p.x, p.z), false, 'and not on the lawn');
    assert.equal(inRing(church, p.x, p.z), false, 'and outside the church');
  }
  // Nothing solid across it: no prop, tree trunk, church or generic collider within a 0.4 m walker of the line
  const solids = [...grid.propColliders, ...landmarks.colliders, ...cityBlocks.colliders].filter((c) => (c.minY ?? 0) < 1.5 && c.maxY > 0.5);
  const hits = (c, x, z, r) => {
    if (c.obb) {
      const ox = x - c.obb.cx, oz = z - c.obb.cz;
      const lx = ox * c.obb.cs - oz * c.obb.sn, lz = ox * c.obb.sn + oz * c.obb.cs;
      return Math.hypot(Math.max(0, Math.abs(lx) - c.obb.hx), Math.max(0, Math.abs(lz) - c.obb.hz)) < r;
    }
    return Math.hypot(Math.max(0, c.minX - x, x - c.maxX), Math.max(0, c.minZ - z, z - c.maxZ)) < r;
  };
  for (const p of walk) {
    const blocker = solids.find((c) => hits(c, p.x, p.z, 0.4));
    assert.equal(blocker, undefined, `walkway point (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) is free of colliders`);
  }
  // Where the square meets the Głogowska pavement it is one 4.6 m sidewalk band (4.97 m measured) from the carriageway edge
  const glogowska = GEO.roads.filter((r) => r[0] === 'Głogowska');
  let edge = Infinity;
  for (const road of glogowska) {
    const pts = road[5];
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((gate.x - pts[i]) * dx + (gate.z - pts[i + 1]) * dz) / l2));
      edge = Math.min(edge, Math.hypot(gate.x - pts[i] - t * dx, gate.z - pts[i + 1] - t * dz) - road[1] * 0.5);
    }
  }
  assert.ok(edge > 3 && edge < 6.5, `the forecourt gate is ${edge.toFixed(1)} m from the Głogowska carriageway edge`);
  assert.ok(ringDist(yard.lawnOuter, gate.x, gate.z) > 12, 'the lawn stays well off the forecourt');
});

test('Kościół MB Bolesnej churchyard: every yard tree is planted, clear of the church and lots, and on the lawn', () => {
  const { config, GEO, grid, helpers, site, yard, church, inRing, ringDist, onLawn, colliders } = churchyardWorld();
  assert.equal(yard.trees.length, 14, 'fourteen generic yard crowns');
  const { isClearOfWalls } = config.createTreeWallChecker(colliders, config.SPECIES_CROWN_R);
  const sites = helpers.getParkTreeSites();
  const props = grid.propColliders;
  for (const t of yard.trees) {
    const label = `tree (${t.x}, ${t.z})`;
    assert.ok(onLawn(t.x, t.z), `${label} stands on the lawn`);
    assert.ok(ringDist(yard.lawnOuter, t.x, t.z) >= 1, `${label} is 1 m inside the lawn edge`);
    assert.ok(yard.lawnHoles.every((h) => ringDist(h, t.x, t.z) >= 3), `${label} is clear of the Grota Maryjna plaza`);
    assert.equal(inRing(church, t.x, t.z), false, `${label} is outside the church`);
    // the same predicate street-details.js applies to every park & plaza tree, with no exemption
    assert.equal(isClearOfWalls(t.x, t.z, t.scale, t.species, 1.0, 0.26, 1), true, `${label} clears the church and its neighbours`);
    assert.ok(ringDist(church, t.x, t.z) >= config.SPECIES_CROWN_R[t.species] * t.scale - 0.5, `${label} clears the walls by its crown`);
    const planted = sites.find((s) => s.x === t.x && s.z === t.z);
    assert.ok(planted && planted.species === t.species && planted.scale === t.scale && planted.collider, `${label} has its site and trunk collider`);
    assert.ok(props.includes(planted.collider) && planted.collider.isTrunk, `${label}'s collider is a registered trunk`);
  }
  // and no trunk stands within 1.5 m of a plaza lamp post (the one 0.6 m from the east lawn's lamp was dropped)
  for (const t of yard.trees) {
    for (const c of props) {
      if (c.obb || Math.abs(c.maxX - c.minX - 0.4) > 1e-6 || c.maxY < 4) continue;
      assert.ok(Math.hypot((c.minX + c.maxX) / 2 - t.x, (c.minZ + c.maxZ) / 2 - t.z) >= 1.5, `tree (${t.x}, ${t.z}) clear of lamps`);
    }
  }
  for (let i = 0; i < yard.trees.length; i++) {
    for (let j = i + 1; j < yard.trees.length; j++) {
      assert.ok(Math.hypot(yard.trees[i].x - yard.trees[j].x, yard.trees[i].z - yard.trees[j].z) >= 6, 'yard crowns keep 6 m apart');
    }
  }
  // The surveyed OSM trees around the church are untouched (they stand on the frontage and south of the square)
  assert.equal(config.OSM_TREES.filter((t) => Math.hypot(t.x - site.x, t.z - site.z) <= 50).length, 18);
  // Plaza furniture keeps off the lawn: no bench and no 2.4 m planter box on it
  const furniture = props.filter((c) => {
    const w = c.obb ? c.obb.hx * 2 : c.maxX - c.minX;
    const bench = c.obb && Math.abs(c.obb.hx - 0.95) < 1e-6 && Math.abs(c.obb.hz - 0.27) < 1e-6;
    const planter = !c.obb && Math.abs(w - 2.4) < 1e-4 && Math.abs(c.maxZ - c.minZ - 2.4) < 1e-4;
    return bench || planter;
  });
  for (const c of furniture) {
    const cx = c.obb ? c.obb.cx : (c.minX + c.maxX) * 0.5, cz = c.obb ? c.obb.cz : (c.minZ + c.maxZ) * 0.5;
    assert.equal(onLawn(cx, cz), false, `no bench or planter on the lawn at (${cx.toFixed(1)}, ${cz.toFixed(1)})`);
  }
  // The yard stays quiet for pedestrians: they walk the roadside sidewalk lines and the mapped ways, never the squares
  // or lawns, so no spawn or route sits on it: the lawn keeps clear of every carriageway by more than the 4.6 m sidewalk
  // band and of every mapped pedestrian street by 12 m.
  const near = (pts, w) => {
    let best = Infinity;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      for (const p of yard.lawnOuter) {
        const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((p.x - pts[i]) * dx + (p.z - pts[i + 1]) * dz) / l2));
        best = Math.min(best, Math.hypot(p.x - pts[i] - t * dx, p.z - pts[i + 1] - t * dz) - w);
      }
    }
    return best;
  };
  const roadGap = Math.min(...GEO.roads.map((r) => near(r[5], r[1] * 0.5)));
  const wayGap = Math.min(...GEO.pedestrianWays.map((w) => near(w.pts, w.w * 0.5)), Infinity);
  assert.ok(roadGap > 12, `nearest carriageway edge to the lawn: ${roadGap.toFixed(1)} m (the south-east lobe toward Floriana Stablewskiego is cut)`);
  assert.ok(wayGap > 12, `nearest mapped pedestrian street to the lawn: ${wayGap.toFixed(1)} m`);
});
