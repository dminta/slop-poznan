const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const { loadModule } = require('./helpers/module.cjs');

function inert() {
  const values = {};
  return new Proxy(function () {}, {
    get(_target, key) {
      if (key === Symbol.iterator) return function* () {};
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === 'then') return undefined;
      if (key === 'length') return 0;
      return key in values ? values[key] : (values[key] = inert());
    },
    set(_target, key, value) { values[key] = value; return true; },
    apply: () => inert(), construct: () => inert()
  });
}

function inside(poly, x, z) {
  let result = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) result = !result;
  }
  return result;
}

const cross = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);

const ROAD_CASES = [
  ['the Przepadek park surfaces leave the carriageway clear', [-766.5, -556, -1221], ['Przepadek']],
  ['the Roosevelt park surfaces leave the carriageway clear', [-1347.5, -1271.5, -526], ['Franklina Roosevelta']],
  ['the long Witosa park island leaves the carriageway clear', [-2359, -1917, -2830], ['Wincentego Witosa', 'Niestachowska']],
  ['the opposite Witosa park surfaces leave the carriageway clear', [-2342, -2214.5, -2325], ['Wincentego Witosa', 'Niestachowska']]
];
const NAMED_CASES = [
  ['Park Moniuszki emits simple lawn and coping inside its block beside Chopina',
    'Park Stanisława Moniuszki', 0.8, 17000, -1044.5, -634.5],
  ['Skwer Sybiraków emits simple lawn and coping clear of Armii Poznań',
    'Skwer Sybiraków', 1, 80000, -695.33, -1373.68]
];
const WITOSA = [-2384, -2242, -2323.5];
const PULASKI_ARMII = [-1003.5, -727.5, -2060, -1224];
const PULASKI_CICHA = [-892, -503, -1206];
const SURVEYED_BLOCKS = new Set([77, 262, 1111, 1301, 1306, 1358, 1372]);

let world;
function parkWorld() {
  // The park checks read different outputs of the same furnished grid build.
  return world ??= buildParkWorld();
}

async function buildParkWorld() {
  const config = await import('../js/city-config.js');
  const { GEO } = await import('../js/geodata.js');
  const source = readFileSync(join(__dirname, '../js/city-grid.js'), 'utf8');
  const marker = 'const shape = createWorldXZShape(pts, holes);';
  const parkLoop = 'if (!isParkBlock(b)) continue;\n    const ponds';
  const lawnTop = 'const lawnTop = offsetPolygonInward(bed, 0.3);';
  const emitPieces = 'for (const piece of pieces) parkLawnGeos.push(createExtrudedPolygonMesh(piece, SW_TOP - 0.02, SIDEWALK_LAWN_H, lawnMat).geometry);';
  for (const hook of [marker, parkLoop, lawnTop, emitPieces]) assert.ok(source.includes(hook), hook);
  const islands = new Map([...ROAD_CASES.map(([, bounds]) => bounds), WITOSA, PULASKI_ARMII, PULASKI_CICHA]
    .map(([minX, maxX]) => [`${minX},${maxX}`, []]));
  const named = [];
  const surveyed = [];
  const lawns = [];
  const clipped = new Map();
  let wierzbakiem, milczanska;
  const namedLengths = new Set(config.BLOCKS.filter((b) => NAMED_CASES.some(([, name]) => b.parkName === name))
    .map((b) => b.poly.length));
  const modified = source.replaceAll('for (const b of BLOCKS) {', 'for (const b of BLOCKS) { selectBlock(b);')
    .replace(marker, 'recordPolygon(pts, bottomY, height, holes);\n  ' + marker)
    .replace(parkLoop, 'if (!isParkBlock(b)) continue;\n    setOwner(b);\n    const ponds')
    .replace(lawnTop, lawnTop + '\n    if (b.id === 312) recordPark(b, bed, lawnTop);')
    .replace(emitPieces, 'recordPieces(b, lawn, pieces);\n          ' + emitPieces);
  const stub = inert();
  let block, records, owner;
  const grid = loadModule(modified, {
    imports: { 'three/webgpu': stub, 'three/tsl': stub, 'three/addons/utils/BufferGeometryUtils.js': stub,
      './tsl-materials.js': stub, './city-config.js': config, './geodata.js': { GEO } },
    globals: {
      console: { info() {}, warn() {}, log() {} },
      selectBlock: (b) => { block = b; records = islands.get(`${b.minX},${b.maxX}`); },
      setOwner: (b) => { owner = b; },
      recordPark: (block, bed, lawn) => { wierzbakiem = { block, bed, lawn }; },
      recordPieces: (block, lawn, pieces) => {
        if (block.minX === 1350 && lawn.length === 72) milczanska = { block, lawn, pieces };
        if ((block.id === 200 && inside(lawn, 2705.93, -1895.8)) ||
            (block.id === 1276 && inside(lawn, -856.19, 2443))) {
          clipped.set(block.id, { lawn, pieces });
        }
      },
      recordPolygon: (pts, bottom, height, holes) => {
        if (records && bottom <= 0.3) records.push({ block, pts, bottom, holes });
        if ((bottom === 0.2 || bottom === 0.3) && namedLengths.has(pts.length)) named.push({ pts, bottom });
        if (Math.abs(bottom - 0.2) < 1e-9 && Math.abs(height - 0.07) < 1e-9) lawns.push(pts);
        if (owner && SURVEYED_BLOCKS.has(owner.id)) {
          const lawn = bottom === 0.3 && Math.abs(height - 0.11) < 1e-6;
          const bed = bottom === 0.2 && Math.abs(height - 0.2) < 1e-6;
          const cut = (owner.id === 1111 || owner.id === 1358) && bottom === 0 &&
            (Math.abs(height - 0.21) < 1e-6 || Math.abs(height - 0.26) < 1e-6);
          if (lawn || bed || cut) surveyed.push({ poly: pts, holes, owner: owner.id, lawn });
        }
      }
    }
  }).buildCityGrid(stub);
  const offset = source.slice(source.indexOf('function offsetPolygonInward'), source.indexOf('function polygonCentroidArea'));
  const point = source.slice(source.indexOf('function pointInPolygonXZ'), source.indexOf('/** Polygon offset'));
  const start = source.indexOf('function polygonCentroidArea');
  const area = source.slice(start, source.indexOf('function ', start + 10));
  const clipping = source.slice(source.indexOf('function cross2'), source.indexOf('function armiiParkRoadCuts'));
  const f = vm.runInNewContext(`${offset}\n${point}\n${area}\n${clipping}\n` +
    '({ offsetPolygonInward, pointInPolygonXZ, parkBedOutline, triangulateRing, polygonCentroidArea })');
  return {
    config, GEO, f, named, surveyed, lawns, clipped, wierzbakiem, milczanska,
    sidewalks: grid.sidewalks, footprints: grid.footprints,
    island: ([minX, maxX]) => islands.get(`${minX},${maxX}`),
    findBlock: ([minX, maxX, minZ, maxZ]) => config.BLOCKS.find((b) =>
      b.minX === minX && b.maxX === maxX && b.minZ === minZ && (maxZ === undefined || b.maxZ === maxZ))
  };
}

for (const [title, bounds, roads] of ROAD_CASES) {
  test(title, async () => {
    const { GEO, f, island, findBlock } = await parkWorld();
    const recorded = island(bounds);
    assert.ok(recorded.length > 2, 'the actual park surfaces are observed');
    const block = findBlock(bounds);
    assert.ok(block, 'the park island exists');
    const segments = [];
    for (const road of GEO.roads.filter((r) => roads.includes(r[0]))) {
      for (let i = 0; i + 3 < road[5].length; i += 2) {
        const [ax, az, bx, bz] = road[5].slice(i, i + 4);
        if (Math.max(ax, bx) < block.minX - 15 || Math.min(ax, bx) > block.maxX + 15 ||
          Math.max(az, bz) < block.minZ - 15 || Math.min(az, bz) > block.maxZ + 15) continue;
        segments.push([ax, az, bx, bz, road[1] / 2]);
      }
    }
    assert.ok(segments.length, 'nearby road corridors exist');
    let lawnArea = 0;
    for (const { pts, bottom } of recorded) {
      const triangles = f.triangulateRing(pts);
      const sum = triangles.reduce((a, t) => a + f.polygonCentroidArea(t), 0);
      assert.ok(Math.abs(sum - Math.abs(f.polygonCentroidArea(pts))) < 0.001, 'emitted surface triangulates without overlapping');
      if (bottom === 0.3) lawnArea += sum;
    }
    assert.ok(lawnArea > block.area * 0.7, 'most of the lawn remains');
    for (const [ax, az, bx, bz, half] of segments) {
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      for (let s = 0; s <= len; s += 0.5) {
        for (const side of [-0.98 * half, 0, 0.98 * half]) {
          const x = ax + dx * s / len - dz * side / len, z = az + dz * s / len + dx * side / len;
          assert.ok(!recorded.some(({ pts, holes }) => inside(pts, x, z) && !holes.some((h) => inside(h, x, z))),
            `park surface covers a roadway at ${x.toFixed(2)}, ${z.toFixed(2)}`);
        }
      }
    }
  });
}

for (const [title, name, inset, minArea, x, z] of NAMED_CASES) {
  test(title, async () => {
    const { config, f, named: recorded } = await parkWorld();
    const b = config.BLOCKS.find((b) => b.parkName === name);
    assert.ok(b);
    const oldBed = f.offsetPolygonInward(b.poly, 5);
    assert.ok(oldBed.some((p) => !f.pointInPolygonXZ(b.poly, p.x, p.z)), 'the old inset escapes the park');
    const bed = f.offsetPolygonInward(b.poly, inset);
    const lawn = f.offsetPolygonInward(bed, 0.3);
    const same = (a, c) => a.length === c.length && a.every((p, i) => Math.hypot(p.x - c[i].x, p.z - c[i].z) < 1e-6);
    for (const [ring, bottom] of [[bed, 0.2], [lawn, 0.3]]) {
      assert.ok(recorded.some((p) => p.bottom === bottom && same(p.pts, ring)), 'the actual builder emits the corrected ring');
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], c = ring[(i + 1) % ring.length];
        for (let t = 0; t < 1; t += 0.02) {
          assert.ok(f.pointInPolygonXZ(b.poly, a.x + (c.x - a.x) * t, a.z + (c.z - a.z) * t), 'edge stays inside park');
        }
        for (let j = i + 2; j < ring.length; j++) {
          if (i === 0 && j === ring.length - 1) continue;
          const p = ring[j], q = ring[(j + 1) % ring.length];
          assert.ok(!(cross(a, c, p) * cross(a, c, q) < 0 && cross(p, q, a) * cross(p, q, c) < 0),
            'non-adjacent edges do not cross');
        }
      }
      const triangles = f.triangulateRing(ring);
      const triangleArea = triangles.reduce((sum, p) => sum + f.polygonCentroidArea(p), 0);
      assert.ok(Math.abs(triangleArea - Math.abs(f.polygonCentroidArea(ring))) < 0.001, 'ring triangulates without overlap');
      assert.ok(triangleArea > minArea, 'most of the park remains green');
      assert.ok(!triangles.some((t) => f.pointInPolygonXZ(t, x, z)), 'road point is outside every triangle');
    }
    assert.equal(config.blockAt(x, z), null, 'the affected road point remains roadway');
  });
}

test('the Witosa park surfaces leave the carriageway clear', async () => {
  const { config, f, island, findBlock } = await parkWorld();
  const recorded = island(WITOSA);
  const block = findBlock(WITOSA);
  assert.ok(recorded.length > 2, 'the actual park surfaces are observed');
  assert.ok(block && block.roadCut && block.roadCut.length, 'both road corridors are attached to the island');
  let lawnArea = 0;
  for (const { pts, bottom } of recorded) {
    const triangles = f.triangulateRing(pts);
    const sum = triangles.reduce((a, t) => a + f.polygonCentroidArea(t), 0);
    assert.ok(Math.abs(sum - Math.abs(f.polygonCentroidArea(pts))) < 0.001, 'emitted surface triangulates without overlapping');
    if (bottom === 0.3) lawnArea += sum;
  }
  assert.ok(lawnArea > block.area * 0.7, 'most of the lawn remains');
  for (const [ax, az, bx, bz, half] of block.roadCut) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    for (let s = 0; s <= len; s += 0.5) {
      for (const side of [-0.98 * half, 0, 0.98 * half]) {
        const x = ax + dx * s / len - dz * side / len, z = az + dz * s / len + dx * side / len;
        assert.ok(!recorded.some(({ pts, holes }) => inside(pts, x, z) && !holes.some((h) => inside(h, x, z))),
          `park surface covers a roadway at ${x.toFixed(2)}, ${z.toFixed(2)}`);
      }
    }
  }
  for (const [x, z] of [[-2261.56, -2309.31], [-2262.33, -2308.67], [-2263.10, -2308.03]]) {
    assert.ok(!recorded.some(({ pts, holes }) => inside(pts, x, z) && !holes.some((h) => inside(h, x, z))),
      `park surface covers Witosa at ${x}, ${z}`);
    assert.equal(config.blockAt(x, z), null, 'the roadway is not raised ground');
  }
});

test('park island between Armii Poznań and Pułaskiego leaves the roadway clear', async () => {
  const { config, GEO, f, island, findBlock } = await parkWorld();
  const block = findBlock(PULASKI_ARMII);
  assert.ok(block);
  const recorded = island(PULASKI_ARMII).filter((record) => record.block === block);
  assert.ok(recorded.some(({ bottom }) => bottom === 0), 'the builder emits the actual curb and paving');
  assert.ok(recorded.some(({ bottom }) => bottom === 0.3), 'the builder emits the actual lawn');
  for (const [x, z] of [[-782.24, -1227.25], [-782.11, -1227.45]]) {
    assert.ok(!recorded.some(({ pts, holes }) => inside(pts, x, z) && !holes.some((h) => inside(h, x, z))),
      `park surface covers the Pułaskiego carriageway at ${x}, ${z}`);
    assert.equal(config.blockAt(x, z), null, 'roadway is not raised ground');
  }
  let samples = 0;
  for (const road of GEO.roads.filter((r) => r[0] === 'Kazimierza Pułaskiego')) {
    const p = road[5];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [ax, az, bx, bz] = p.slice(i, i + 4);
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      if (len < 1e-6) continue;
      for (let s = 0; s <= len; s += 0.5) {
        for (const side of [-0.4 * road[1], 0, 0.4 * road[1]]) {
          const x = ax + dx * s / len - dz * side / len, z = az + dz * s / len + dx * side / len;
          if (!inside(block.poly, x, z)) continue;
          samples++;
          assert.ok(!recorded.some(({ pts, holes }) => inside(pts, x, z) && !holes.some((h) => inside(h, x, z))),
            `park covers a sample of Pułaskiego at ${x.toFixed(2)}, ${z.toFixed(2)}`);
        }
      }
    }
  }
  assert.ok(samples > 5, 'the sampled carriageway actually enters the original island');
  const slab = f.offsetPolygonInward(block.poly, 0.1);
  const bed = f.offsetPolygonInward(block.poly, 0.8);
  for (const ring of [block.poly, slab, bed, f.offsetPolygonInward(bed, 0.3)]) {
    const triangles = f.triangulateRing(ring);
    const sum = triangles.reduce((n, t) => n + f.polygonCentroidArea(t), 0);
    assert.ok(Math.abs(sum - Math.abs(f.polygonCentroidArea(ring))) < 0.001, 'source ring triangulates without overlapping');
  }
  const lawnArea = recorded.filter(({ bottom }) => bottom === 0.3).reduce((sum, { pts }) => sum + f.polygonCentroidArea(pts), 0);
  assert.ok(lawnArea > block.area * 0.8, 'most of the island remains lawn');
  assert.ok(recorded.every(({ holes }) => holes.length === 0), 'this island has no pond holes to split when clipping');
});

test('the Pułaskiego / Cicha park surfaces leave both roads clear', async () => {
  const { config, f, island, findBlock } = await parkWorld();
  const recorded = island(PULASKI_CICHA);
  const block = findBlock(PULASKI_CICHA);
  assert.ok(block);
  assert.ok(recorded.length > 2, 'the real curb, paving, coping and lawn are observed');
  assert.ok(block.roadCut && block.roadCut.length, 'the actual road corridors are attached to the park');
  const bed = f.offsetPolygonInward(f.parkBedOutline(block), 1);
  const lawn = f.offsetPolygonInward(bed, 0.3);
  for (const ring of [block.poly, f.offsetPolygonInward(block.poly, 0.1), bed, lawn]) {
    assert.ok(ring && ring.length >= 3);
    const triangles = f.triangulateRing(ring);
    const sum = triangles.reduce((n, t) => n + f.polygonCentroidArea(t), 0);
    assert.ok(Math.abs(sum - Math.abs(f.polygonCentroidArea(ring))) < 0.001, 'input ring triangulates without overlap');
  }
  for (const ring of [bed, lawn]) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length];
      for (let t = 0; t < 1; t += 0.05) {
        assert.ok(inside(block.poly, a.x + (c.x - a.x) * t, a.z + (c.z - a.z) * t), 'bed stays inside the park');
      }
      for (let j = i + 2; j < ring.length; j++) {
        if (i === 0 && j === ring.length - 1) continue;
        const p = ring[j], q = ring[(j + 1) % ring.length];
        assert.ok(!(cross(a, c, p) * cross(a, c, q) < 0 && cross(p, q, a) * cross(p, q, c) < 0), 'bed does not fold');
      }
    }
  }
  assert.ok(Math.abs(f.polygonCentroidArea(lawn)) > block.area * 0.85, 'the park keeps most of its lawn');
  for (const [ax, az, bx, bz, half] of block.roadCut) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    for (let s = 0; s <= len; s += 0.5) {
      for (const side of [-0.8 * half, 0, 0.8 * half]) {
        const x = ax + dx * s / len - dz * side / len, z = az + dz * s / len + dx * side / len;
        assert.ok(!recorded.some(({ pts, holes }) => inside(pts, x, z) && !holes.some((h) => inside(h, x, z))),
          `park surface covers a road corridor at ${x.toFixed(2)}, ${z.toFixed(2)}`);
      }
    }
  }
  for (const [x, z] of [[-889.18, -1006.82], [-887.16, -1006.5]]) {
    assert.ok(!recorded.some(({ pts, holes }) => inside(pts, x, z) && !holes.some((h) => inside(h, x, z))),
      `a raised park surface covers the roadway at ${x}, ${z}`);
    assert.equal(config.blockAt(x, z), null, 'the roadway is not treated as raised ground');
  }
});

test('the park bed and lawn beside Nad Wierzbakiem remain simple and clear of the carriageway', async () => {
  const { GEO, wierzbakiem: shapes } = await parkWorld();
  assert.ok(shapes && shapes.bed && shapes.lawn);
  const { block, bed, lawn } = shapes;
  for (const ring of [bed, lawn]) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      for (let j = i + 2; j < ring.length; j++) {
        if (i === 0 && j === ring.length - 1) continue;
        const c = ring[j], d = ring[(j + 1) % ring.length];
        assert.ok(!(cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0), 'ring does not cross itself');
      }
      for (let t = 0; t < 1; t += 0.05) {
        assert.ok(inside(block.poly, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t), 'edge stays within the island');
      }
    }
    for (const r of GEO.roads.filter((road) => road[0] === 'Nad Wierzbakiem')) {
      const p = r[5];
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], len = Math.hypot(dx, dz);
        if (!len) continue;
        for (let t = 0; t <= 1; t += 1 / Math.ceil(len)) {
          for (const offset of [-0.4, 0, 0.4]) {
            const x = p[i] + dx * t - dz / len * r[1] * offset;
            const z = p[i + 1] + dz * t + dx / len * r[1] * offset;
            assert.ok(!inside(ring, x, z), `carriageway covered at ${x.toFixed(2)}, ${z.toFixed(2)}`);
          }
        }
      }
    }
  }
});

test('the Milczańska park strip remains clear of the carriageway', async () => {
  const { GEO, milczanska: strip } = await parkWorld();
  assert.ok(strip, 'the real mapped strip is emitted');
  const { block, lawn, pieces } = strip;
  const area = (p) => Math.abs(p.reduce((sum, a, i) => {
    const b = p[(i + 1) % p.length];
    return sum + a.x * b.z - b.x * a.z;
  }, 0)) / 2;
  for (const ring of [lawn, block.poly]) {
    for (let i = 0; i < ring.length; i++) for (let j = i + 2; j < ring.length; j++) {
      if (i === 0 && j === ring.length - 1) continue;
      const a = ring[i], b = ring[(i + 1) % ring.length], c = ring[j], d = ring[(j + 1) % ring.length];
      assert.ok(!(cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0),
        'both clipping inputs are simple');
    }
  }
  const remaining = pieces.reduce((sum, p) => sum + area(p), 0);
  assert.ok(remaining > area(lawn) * 0.5 && remaining <= area(lawn) + 0.01, 'clipping retains the strip without overlap');
  const onBoundary = (x, z) => block.poly.some((a, i) => {
    const b = block.poly[(i + 1) % block.poly.length], dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - a.x - t * dx, z - a.z - t * dz) < 1e-5;
  });
  for (const piece of pieces) for (let i = 0; i < piece.length; i++) {
    const a = piece[i], b = piece[(i + 1) % piece.length];
    for (const [x, z] of [[a.x, a.z], [(a.x + b.x) / 2, (a.z + b.z) / 2]]) {
      assert.ok(inside(block.poly, x, z) || onBoundary(x, z), 'the clipped lawn stays within its block');
    }
  }
  let samples = 0;
  for (const road of GEO.roads.filter((r) => r[0] === 'Milczańska')) {
    const p = road[5];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], len = Math.hypot(dx, dz);
      if (!len) continue;
      for (let s = 0; s <= len; s += 0.5) for (const side of [-0.45, 0, 0.45]) {
        const x = p[i] + dx * s / len - dz / len * road[1] * side;
        const z = p[i + 1] + dz * s / len + dx / len * road[1] * side;
        if (x < 2100 || x > 2370 || z < 1600 || z > 1950) continue;
        samples++;
        assert.ok(!pieces.some((ring) => inside(ring, x, z)), `lawn covers Milczańska at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
  }
  assert.ok(samples > 100, 'the roadway was sampled throughout the affected strip');
});

test('partial park lawns leave Skromna and Zmartwychwstańców clear', async () => {
  const { GEO, lawns, clipped } = await parkWorld();
  assert.ok(lawns.length > 100, 'the real partially parked block surfaces were built');
  assert.equal(clipped.size, 2, 'both affected original lawns were found');
  const area = (ring) => Math.abs(ring.reduce((sum, p, i) => {
    const q = ring[(i + 1) % ring.length];
    return sum + p.x * q.z - q.x * p.z;
  }, 0)) / 2;
  for (const { lawn, pieces } of clipped.values()) {
    for (let i = 0; i < lawn.length; i++) for (let j = i + 2; j < lawn.length; j++) {
      if (i === 0 && j === lawn.length - 1) continue;
      const a = lawn[i], b = lawn[(i + 1) % lawn.length], c = lawn[j], d = lawn[(j + 1) % lawn.length];
      assert.ok(!(cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0), 'original lawn is simple');
    }
    const remaining = pieces.reduce((sum, piece) => sum + area(piece), 0);
    assert.ok(remaining > area(lawn) * 0.9 && remaining <= area(lawn) + 0.01, 'the cut preserves most of the lawn without overlap');
  }
  for (const [name, region] of [['Skromna', [2690, 2720, -1910, -1880]],
    ['Zmartwychwstańców', [-875, -845, 2435, 2475]]]) {
    let samples = 0;
    for (const r of GEO.roads.filter((road) => road[0] === name)) {
      const p = r[5];
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], len = Math.hypot(dx, dz);
        if (!len) continue;
        for (let s = 0; s <= len; s += 0.5) for (const side of [-0.45, 0, 0.45]) {
          const x = p[i] + dx * s / len - dz / len * r[1] * side;
          const z = p[i + 1] + dz * s / len + dx / len * r[1] * side;
          if (x < region[0] || x > region[1] || z < region[2] || z > region[3]) continue;
          samples++;
          assert.ok(!lawns.some((ring) => inside(ring, x, z)), `${name} lawn covers ${x.toFixed(1)}, ${z.toFixed(1)}`);
        }
      }
    }
    assert.ok(samples > 30, `sampled ${name}`);
  }
});

test('surveyed park lawns leave nearby traffic lanes clear', async () => {
  const { config, GEO, surveyed: records, sidewalks, footprints } = await parkWorld();
  const source = readFileSync(join(__dirname, '../js/road-network.js'), 'utf8');
  const road = loadModule(source, {
    imports: { './city-config.js': config, './geodata.js': { GEO } },
    globals: { console: { info() {}, log() {}, warn() {} } }
  });
  const network = road.buildRoadNetwork(sidewalks, footprints);
  for (const id of SURVEYED_BLOCKS) assert.ok(records.some((r) => r.owner === id && r.lawn), `park ${id} retains lawn`);
  // The surveyed OSM Grudzieniec corridor reaches the Park Sołacki outline, but the modelled traffic lanes stay
  // clear; cutting it on that overlap alone would lose these three pond holes, so the lawn keeps them instead.
  const solacki = records.filter((r) => r.owner === 262 && r.lawn);
  assert.equal(solacki.length, 1, 'Park Sołacki emits one lawn ring');
  assert.equal(solacki[0].holes.length, 3, 'Park Sołacki keeps its three pond holes');
  for (const { poly, lawn, owner: id } of records) {
    // Park Sołacki's historical 126-vertex bed predates this review and is left untouched; only its pond holes and
    // lane clearance are pinned here. The other surveyed lawns are simple.
    if (!lawn || id === 262) continue;
    for (let i = 0; i < poly.length; i++) for (let j = i + 2; j < poly.length; j++) {
      if (i === 0 && j === poly.length - 1) continue;
      const a = poly[i], b = poly[(i + 1) % poly.length], c = poly[j], d = poly[(j + 1) % poly.length];
      assert.ok(!(cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0),
        `park ${id} emits a self-intersecting lawn`);
    }
  }
  let samples = 0;
  for (const e of network.edges) for (const lane of e.lanes) for (let t = 0; t <= e.span; t += 1) {
    const x = e.x0 + e.dx * t + e.rx * lane, z = e.z0 + e.dz * t + e.rz * lane;
    for (const { poly, holes, owner: id } of records) {
      const b = config.BLOCKS[id];
      if (x < b.minX - 10 || x > b.maxX + 10 || z < b.minZ - 10 || z > b.maxZ + 10) continue;
      samples++;
      assert.ok(!inside(poly, x, z) || holes.some((h) => inside(h, x, z)), `park ${id} covers lane at ${x}, ${z}`);
    }
  }
  assert.ok(samples > 100, 'checks live traffic lanes around the surveyed parks');
  for (const [x, z] of [[1617.5, 1695.4], [-771.677, 2738.746]]) {
    assert.equal(config.blockAt(x, z), null, `roadway height at ${x}, ${z}`);
  }
});
