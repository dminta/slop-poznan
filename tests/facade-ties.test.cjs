const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { loadModule } = require('./helpers/module.cjs');

const source = readFileSync(join(__dirname, '../js/buildings.js'), 'utf8');

// A stand-in for everything the scene half of buildCityBlocks touches
function anything() {
  const fn = function () {};
  const proxy = new Proxy(fn, {
    get(_t, key) {
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === Symbol.iterator) return undefined;
      if (key === 'then') return undefined;
      return proxy;
    },
    set: () => true,
    apply: () => proxy,
    construct: () => proxy
  });
  return proxy;
}

// roofs.js stand-in that records every roof the generator stages (and forgets the ones a rewind drops)
function recordingRoofs(stub, list) {
  const own = {
    add(shape, mat, x, y, z, w, d, h, ry) {
      list.push({ shape, mat, x, y, z, w, d, h, ry });
      return true;
    },
    mark: () => list.length,
    rewind(from) { list.length = from; },
    transform() {}
  };
  return new Proxy(own, { get: (t, k) => (k in t ? t[k] : stub) });
}

// buildings.js run once with the roofs and facade boxes recorded (the lot layout is the real one)
let built = null;
async function buildCity() {
  if (built) return built;
  const config = await import('../js/city-config.js');
  const { GEO } = await import('../js/geodata.js');
  const stub = anything();
  const roofs = [];
  const boxes = [];
  const tsl = new Proxy({
    createFacadeBoxes(_mat, items) {
      boxes.push(...items);
      return stub;
    }
  }, { get: (t, k) => (k in t ? t[k] : stub) });
  const { buildCityBlocks } = loadModule(source, {
    imports: {
      'three/webgpu': stub,
      'three/addons/utils/BufferGeometryUtils.js': stub,
      'three/tsl': stub,
      './balconies.js': stub,
      './tsl-materials.js': tsl,
      './roofs.js': { createRoofs: () => recordingRoofs(stub, roofs), ROOF_MATERIALS: stub },
      './city-config.js': config,
      './geodata.js': { GEO },
      './city-grid.js': { pavedPlazaRects: [], parkTreeSites: [], railClearance: () => Infinity, sidewalkBlocks: [] }
    },
    globals: {
      console: { info() {}, log() {}, warn() {} }, document: stub, Math, Map, Set, WeakMap, Object, Array, Number, JSON,
      Infinity, NaN, Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array
    },
    filename: 'buildings.js'
  });
  built = { city: buildCityBlocks(stub), roofs, boxes };
  return built;
}

test('a gable roof end stands proud of the wall below it, so the two never share a plane', async () => {
  const { city, roofs } = await buildCity();
  const gables = roofs.filter((r) => r.shape === 'gable');
  assert.ok(gables.length > 1000, `${gables.length} gable roofs staged`);

  // The wall boxes under each gable share its centre (stacked tiers may share it too); along the ridge (ry 0: x, else z)
  // the roof is the wall plus 5 mm at each end where the gable ends are flush, or plus the 0.3 m eaves where the house
  // stands free. Equal to the wall is the exact tie.
  const walls = new Map();
  for (const blk of city.allBlocks) {
    for (const f of blk.footprints) {
      const key = `${((f.x0 + f.x1) / 2).toFixed(3)},${((f.z0 + f.z1) / 2).toFixed(3)}`;
      if (!walls.has(key)) walls.set(key, []);
      walls.get(key).push(f);
    }
  }
  let flush = 0;
  let free = 0;
  for (const r of gables) {
    const list = walls.get(`${r.x.toFixed(3)},${r.z.toFixed(3)}`) || [];
    const along = (f) => (Math.abs(r.ry) < 1e-9 ? f.x1 - f.x0 : f.z1 - f.z0);
    assert.ok(!list.some((f) => Math.abs(r.w - along(f)) < 1e-6), `gable ridge ${r.w} equals its wall at (${r.x}, ${r.z})`);
    if (list.some((f) => Math.abs(r.w - along(f) - 0.01) < 1e-6)) flush++;
    else if (list.some((f) => Math.abs(r.w - along(f) - 0.6) < 1e-6)) free++;
  }
  assert.ok(flush > 200, `${flush} flush gables found their wall box (${free} freestanding)`);
});

// The vertical faces of a set of boxes, by frame (the turn `ry` every box of a frontage frame shares): in the frame's own
// axes a wall is an offset along x or z with an extent along the other axis and a height range
function wallsByFrame(boxes) {
  const frames = new Map();
  for (const b of boxes) {
    const ry = b.ry || 0;
    const key = ry.toFixed(6);
    if (!frames.has(key)) frames.set(key, { cs: Math.cos(ry), sn: Math.sin(ry), walls: [] });
    const f = frames.get(key);
    const lx = f.cs * b.x - f.sn * b.z;
    const lz = f.sn * b.x + f.cs * b.z;
    const y0 = b.y - b.h / 2;
    const y1 = b.y + b.h / 2;
    for (const sign of [1, -1]) {
      f.walls.push({ axis: 'x', sign, at: lx + (sign * b.w) / 2, a0: lz - b.d / 2, a1: lz + b.d / 2, y0, y1, id: b });
      f.walls.push({ axis: 'z', sign, at: lz + (sign * b.d) / 2, a0: lx - b.w / 2, a1: lx + b.w / 2, y0, y1, id: b });
    }
  }
  return frames;
}

function tiedWalls(aBoxes, bBoxes) {
  const A = wallsByFrame(aBoxes);
  const B = wallsByFrame(bBoxes);
  const ties = [];
  for (const [key, fa] of A) {
    const fb = B.get(key);
    if (!fb) continue;
    for (const wa of fa.walls) {
      for (const wb of fb.walls) {
        if (wa.axis !== wb.axis || wa.sign !== wb.sign || wa.id === wb.id) continue;
        if (Math.abs(wa.at - wb.at) > 0.0099) continue;
        const along = Math.min(wa.a1, wb.a1) - Math.max(wa.a0, wb.a0);
        const high = Math.min(wa.y1, wb.y1) - Math.max(wa.y0, wb.y0);
        if (along > 0.05 && high > 0.05) ties.push({ key, a: wa.id, b: wb.id, gap: Math.abs(wa.at - wb.at) });
      }
    }
  }
  return ties;
}

test('no two facade boxes of the generic city share a wall plane over the same stretch', async () => {
  const { boxes } = await buildCity();
  assert.ok(boxes.length > 40000, `${boxes.length} facade boxes`);
  // each box against all the others: a self-compare skips the identical box, and a pair shows up twice (a, b) and (b, a)
  const ties = tiedWalls(boxes, boxes);
  assert.equal(ties.length, 0, `${ties.length / 2} tied box pairs, the first at (${ties[0]?.a.x}, ${ties[0]?.a.z}), gap ${ties[0]?.gap}`);
});

test('flat roofs with different finishes clear each other at the surveyed anchor overlaps', async () => {
  const { boxes } = await buildCity();
  const sites = [
    { larger: [-566.79, -2309.04], smaller: [-571.05, -2329.14] },
    { larger: [-4566.55, 1895.82], smaller: [-4544.81, 1901.57] }
  ];
  const at = ([x, z]) => boxes.find((b) => Math.hypot(b.x - x, b.z - z) < 0.02);
  for (const { larger, smaller } of sites) {
    const a = at(larger), b = at(smaller);
    assert.ok(a && b, `both roof boxes remain near (${smaller.join(', ')})`);
    const top = (box) => box.y + box.h / 2;
    assert.ok(Math.abs(top(a) - 7.6) < 1e-6, 'the larger roof keeps its original height');
    assert.ok(Math.abs(top(a) - top(b) - 0.01) < 1e-6,
      `overlapping tops at (${smaller.join(', ')}) have heights ${top(a)} and ${top(b)}`);
    assert.ok(Math.abs(b.y - b.h / 2) < 1e-6, 'the inset box still reaches the ground');
  }
});

test('a cornice never lies in the plane of a facade box wall it overlaps', async () => {
  const { city, boxes } = await buildCity();
  const cornices = [];
  for (const blk of city.allBlocks) {
    // the cornice box hangs from c.y - 0.6 c.h, c.h tall: the same {x, y, z, w, h, d, ry} record a box has, with its centre y
    for (const c of blk.cornices || []) cornices.push({ x: c.x, y: c.y - c.h * 0.6, z: c.z, w: c.w, h: c.h, d: c.d, ry: c.ry });
  }
  assert.ok(cornices.length > 5000, `${cornices.length} cornices`);
  const ties = tiedWalls(cornices, boxes);
  assert.equal(ties.length, 0, `${ties.length} cornice walls in a facade wall's plane, the first at (${ties[0]?.a.x}, ${ties[0]?.a.z}), gap ${ties[0]?.gap}`);
});
