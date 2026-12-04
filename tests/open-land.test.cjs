// Bare block land mask (js/open-land.js): synthetic grid for the exclusions, the real built city for the survey area.
// Real city measured 2026-12-04: 1,411 ha in about 150 ms (survey reference 1,432 ha, 1 m raster).
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { loadModule } = require('./helpers/module.cjs');

const source = (name) => readFileSync(join(__dirname, '../js', `${name}.js`), 'utf8');

const sq = (x0, x1, z0, z1) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
const flat = (x0, x1, z0, z1) => [x0, z0, x1, z0, x1, z1, x0, z1];

let rasterBlankLand;
test.before(async () => { ({ rasterBlankLand } = await import('../js/open-land.js')); });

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

test('real city: bare land matches the 1 m survey (1,432 ha) within 3 % in under 200 ms', async () => {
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
  assert.ok(Math.abs(r.areaHa - 1432) / 1432 < 0.03, `${r.areaHa} ha`);
  assert.ok(ms < 200, `${ms} ms`);
});
