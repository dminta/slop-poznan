// tools/audit-landuse.mjs — how much blank land (no generated footprint, park, plaza, landmark or water) carries each OSM
// landuse class. Builds the city headlessly (as tools/audit-interior-osm.mjs), rasters the footprints, parks, plazas,
// water and lot rects on a 1 m grid, rasters poz_landuse.json by class and counts, per class and per block, the island
// cells (curb outline minus the 4.6 m sidewalk band) that are blank. "Unlotted" cells are also outside every lot rect.
//
// Usage: node --max-old-space-size=8192 tools/audit-landuse.mjs [--top 20] [--json out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { load, toWorld } from './poz-base.mjs';
import { elemRings, pointInRing, ringArea, scanRings } from './geo-util.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { loadModule } = require('../tests/helpers/module.cjs');
const source = readFileSync(join(root, 'js/buildings.js'), 'utf8');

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

// Distance to the nearest rail segment, as tests/buildings-density.test.cjs railDistanceIndex (city-grid's railClearance)
function railDistanceIndex(geo) {
  const CELL = 64;
  const grid = new Map();
  for (const chain of geo.rail || []) {
    const pts = chain.pts || [];
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const a = { x: pts[i], z: pts[i + 1] }, b = { x: pts[i + 2], z: pts[i + 3] };
      const seg = [a.x, a.z, b.x, b.z];
      for (let ix = Math.floor(Math.min(a.x, b.x) / CELL); ix <= Math.floor(Math.max(a.x, b.x) / CELL); ix++) {
        for (let iz = Math.floor(Math.min(a.z, b.z) / CELL); iz <= Math.floor(Math.max(a.z, b.z) / CELL); iz++) {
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

const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const TOP = Number(arg('--top', 20));
const JSON_OUT = arg('--json', null);
const PROPERTY_SETBACK = 4.6;

const config = await import(pathToFileURL(join(root, 'js/city-config.js')).href);
const { GEO } = await import(pathToFileURL(join(root, 'js/geodata.js')).href);
const stub = anything();
const { buildCityBlocks } = loadModule(source, {
  imports: {
    'three/webgpu': stub,
    'three/addons/utils/BufferGeometryUtils.js': stub,
    'three/tsl': stub,
    './balconies.js': stub,
    './tsl-materials.js': stub,
    './roofs.js': stub,
    './city-config.js': config,
    './geodata.js': { GEO },
    './city-grid.js': { pavedPlazaRects: [], parkTreeSites: [], railClearance: railDistanceIndex(GEO), sidewalkBlocks: [] }
  },
  globals: {
    console: { info() {}, log() {}, warn() {} }, document: stub, Math, Map, Set, WeakMap, Object, Array, Number, JSON,
    Infinity, NaN, Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array
  },
  filename: 'buildings.js'
});
const city = buildCityBlocks(stub);
const B = config.CITY_BOUNDS;
const G = { x0: B.minX, z0: B.minZ, res: 1, w: Math.ceil(B.maxX - B.minX), h: Math.ceil(B.maxZ - B.minZ) };
const mk = () => new Uint8Array(G.w * G.h);
const fill = (m, rings, v = 1) => scanRings(rings, G, (i, j) => { m[j * G.w + i] = v; });
const flatRing = (r) => { const o = []; for (let i = 0; i + 1 < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };

const built = mk(), reserved = mk(), park = mk(), plaza = mk(), lot = mk(), cls = mk();
const quadRing = (f) => (f.pts ? f.pts.map((p) => [p.x, p.z]) : [[f.x0, f.z0], [f.x1, f.z0], [f.x1, f.z1], [f.x0, f.z1]]);
for (const blk of city.allBlocks) for (const f of blk.footprints) if (!(f.y0 > 0.01)) fill(built, [quadRing(f)]);
for (const t of Object.values(config.LANDMARK_SITES)) {
  let ring;
  if (t.ring && t.ring.length >= 6) ring = flatRing(t.ring);
  else if (t.w > 0 && t.d > 0) {
    const c = Math.cos(t.ang || 0), sn = Math.sin(t.ang || 0);
    ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [t.x + (u * t.w / 2) * c + (v * t.d / 2) * sn, t.z - (u * t.w / 2) * sn + (v * t.d / 2) * c]);
  } else continue;
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]), m = 3;
  fill(reserved, [[[Math.min(...xs) - m, Math.min(...zs) - m], [Math.max(...xs) + m, Math.min(...zs) - m],
    [Math.max(...xs) + m, Math.max(...zs) + m], [Math.min(...xs) - m, Math.max(...zs) + m]]]);
}
for (const p of GEO.parks) for (const r of p.rings || []) fill(park, [flatRing(r)]);
for (const p of GEO.plazas) fill(plaza, [flatRing(p.ring)]);
// Lot rects: world-frame rects and turned frame rects
for (const b of config.BLOCKS) {
  for (const r of b.rects || []) fill(lot, [[[r[0], r[2]], [r[1], r[2]], [r[1], r[3]], [r[0], r[3]]]]);
  for (const [th, px, pz, rects] of b.frames || []) {
    const c = Math.cos(th), s = Math.sin(th);
    const w = (x, z) => [px + (x - px) * c + (z - pz) * s, pz - (x - px) * s + (z - pz) * c];
    for (const r of rects) fill(lot, [[w(r[0], r[2]), w(r[1], r[2]), w(r[1], r[3]), w(r[0], r[3])]]);
  }
}

// Landuse classes by priority (later wins): the frequent furnishable ones last
const CLASSES = ['flowerbed', 'village_green', 'greenfield', 'meadow', 'farmland', 'farmyard', 'orchard', 'plant_nursery',
  'vineyard', 'depot', 'landfill', 'quarry', 'brownfield', 'construction', 'allotments', 'garages'];
const poly = [];
const lu = load('poz_landuse.json');
const classAreaAll = new Map();
for (const c of CLASSES) {
  for (const e of lu.elements) {
    if (e.tags.landuse !== c) continue;
    const outer = elemRings(e, toWorld).filter((r) => r.length > 3);
    if (!outer.length) continue;
    const inner = elemRings(e, toWorld, 'inner').filter((r) => r.length > 3);
    const k = CLASSES.indexOf(c) + 1;
    if (e.type === 'way') fill(cls, [outer[0]], k);
    else for (const o of outer) {
      const holes = inner.filter((h) => pointInRing(h[0][0], h[0][1], o));
      scanRings([o, ...holes], G, (i, j) => { cls[j * G.w + i] = k; });
    }
    classAreaAll.set(c, (classAreaAll.get(c) || 0) + Math.abs(outer.reduce((t, r) => t + ringArea(r), 0)) - Math.abs(inner.reduce((t, r) => t + ringArea(r), 0)));
  }
}

// Island cells: walk every non-median block; a cell must be inside the curb outline and > setback from its edges
const landMask = mk();
for (const r of config.LAND_RINGS) fill(landMask, [r.map((p) => [p.x, p.z])]);
for (const h of config.LAND_HOLES) fill(landMask, [h.ring.map((p) => [p.x, p.z])], 0);
const distEdge = (b, x, z) => {
  let best = Infinity;
  const p = b.poly;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const ax = p[j].x, az = p[j].z, bx = p[i].x, bz = p[i].z, dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9)));
    best = Math.min(best, Math.hypot(ax + t * dx - x, az + t * dz - z));
  }
  return best;
};
const rows = new Map();
const perClass = new Map();
const noLanduse = { open: 0, unlotted: 0, island: 0 };
const classOf = (k) => (k ? CLASSES[k - 1] : '(brak landuse)');
let islandTotal = 0, openTotal = 0, unlottedTotal = 0;
const cellsOut = []; // for the placement tool
for (const b of config.BLOCKS) {
  if (b.median) continue;
  const ring = b.poly.map((p) => [p.x, p.z]);
  const m = mk();
  scanRings([ring], G, (i, j) => { m[j * G.w + i] = 1; });
  const i0 = Math.max(0, Math.floor(b.minX - G.x0)), i1 = Math.min(G.w - 1, Math.ceil(b.maxX - G.x0));
  const j0 = Math.max(0, Math.floor(b.minZ - G.z0)), j1 = Math.min(G.h - 1, Math.ceil(b.maxZ - G.z0));
  let isl = 0, open = 0, unl = 0;
  const bc = new Map();
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const idx = j * G.w + i;
      if (!m[idx] || !landMask[idx]) continue;
      isl++;
      if (built[idx] || reserved[idx] || park[idx] || plaza[idx]) continue;
      const x = G.x0 + i + 0.5, z = G.z0 + j + 0.5;
      const k = cls[idx];
      const needEdge = !lot[idx] || k; // only unlotted or landuse cells need the setback test
      if (needEdge && distEdge(b, x, z) < PROPERTY_SETBACK) continue;
      open++;
      const key = classOf(k);
      const e = bc.get(key) || { open: 0, unlotted: 0 };
      e.open++;
      if (!lot[idx]) { unl++; e.unlotted++; }
      bc.set(key, e);
    }
  }
  islandTotal += isl; openTotal += open; unlottedTotal += unl;
  for (const [key, e] of bc) {
    const pc = perClass.get(key) || { open: 0, unlotted: 0 };
    pc.open += e.open; pc.unlotted += e.unlotted;
    perClass.set(key, pc);
  }
  rows.set(b.id, { id: b.id, district: b.district || '', areaHa: b.area / 1e4, island: isl, open, unlotted: unl, byClass: Object.fromEntries(bc), legacy: config.LEGACY_LAYOUT_DISTRICTS ? config.LEGACY_LAYOUT_DISTRICTS.has(b.district) : false });
}
const ha = (v) => (v / 1e4).toFixed(1);
console.log(`island cells (non-median, on land): ${ha(islandTotal)} ha; blank (no footprint/landmark/park/plaza, past the ${PROPERTY_SETBACK} m band): ${ha(openTotal)} ha; of which outside every lot rect: ${ha(unlottedTotal)} ha`);
console.log('\n| landuse class | OSM area ha | blank ha | blank & unlotted ha |\n| --- | ---: | ---: | ---: |');
for (const key of [...CLASSES.slice().reverse(), '(brak landuse)']) {
  const pc = perClass.get(key) || { open: 0, unlotted: 0 };
  console.log(`| ${key} | ${key[0] === '(' ? '' : ha(classAreaAll.get(key) || 0)} | ${ha(pc.open)} | ${ha(pc.unlotted)} |`);
}
const list = [...rows.values()];
const top = (label, sel) => {
  console.log(`\n## Top ${TOP} blocks by ${label}\n\n| block | district | block ha | blank ha | unlotted ha | by class (ha) |\n| ---: | --- | ---: | ---: | ---: | --- |`);
  for (const r of list.sort((a, b) => sel(b) - sel(a)).slice(0, TOP)) {
    const bc = Object.entries(r.byClass).filter(([k]) => k[0] !== '(').map(([k, e]) => `${k} ${ha(e.open)}`).join(', ');
    console.log(`| ${r.id} | ${r.district}${r.legacy ? ' (legacy)' : ''} | ${r.areaHa.toFixed(1)} | ${ha(r.open)} | ${ha(r.unlotted)} | ${bc} |`);
  }
};
top('blank land with a landuse class', (r) => Object.entries(r.byClass).filter(([k]) => k[0] !== '(').reduce((t, [, e]) => t + e.open, 0));
top('all blank land', (r) => r.open);
if (JSON_OUT) writeFileSync(join(root, JSON_OUT), JSON.stringify({ perClass: Object.fromEntries(perClass), rows: list }));
