// tools/audit-interior-osm.mjs — how much real OSM building footprint stands where the generator drew nothing.
// Builds the city headlessly (as tools/density-report.mjs), rasters every generated ground footprint on a 1 m grid,
// then walks poz_buildings.json: each OSM building's cells are counted as covered (a generated footprint, a landmark
// reserve or a landmark site stands over the cell) or blank. Blank area is summed per block and per district; the
// blank buildings (>= BLANK_MIN of their cells uncovered) are listed so the placement pass can be compared with them.
//
// Usage: node --max-old-space-size=8192 tools/audit-interior-osm.mjs [--top 20] [--json out.json] [--min 12]
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { load, toWorld } from './poz-base.mjs';
import { elemRings, ringArea, scanRings } from './geo-util.mjs';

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
const MIN_AREA = Number(arg('--min', 12));
const JSON_OUT = arg('--json', null);
const BLANK_MIN = 0.7;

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

const t0 = Date.now();
const city = buildCityBlocks(stub);
const B = config.CITY_BOUNDS;
const G = { x0: B.minX, z0: B.minZ, res: 1, w: Math.ceil(B.maxX - B.minX), h: Math.ceil(B.maxZ - B.minZ) };
const mask = new Uint8Array(G.w * G.h);
const genByBlock = new Map(); // ground footprint area (rect sum, as the generator budgets it) per source block id

// Generated ground footprints (every block detail, as the density raster does)
const quadRing = (f) => (f.pts ? f.pts.map((p) => [p.x, p.z]) : [[f.x0, f.z0], [f.x1, f.z0], [f.x1, f.z1], [f.x0, f.z1]]);
for (const blk of city.allBlocks) {
  for (const f of blk.footprints) {
    if (f.y0 !== undefined && f.y0 > 0.01) continue;
    scanRings([quadRing(f)], G, (i, j) => { mask[j * G.w + i] = 1; });
    genByBlock.set(blk.srcBlockId, (genByBlock.get(blk.srcBlockId) || 0) + Math.abs((f.x1 - f.x0) * (f.z1 - f.z0)));
  }
}
// Landmark sites (their own models stand there): every site's outline grown by 3 m, marked covered
for (const t of Object.values(config.LANDMARK_SITES)) {
  let ring;
  if (t.ring && t.ring.length >= 6) {
    ring = [];
    for (let i = 0; i + 1 < t.ring.length; i += 2) ring.push([t.ring[i], t.ring[i + 1]]);
  } else if (t.w > 0 && t.d > 0) {
    const c = Math.cos(t.ang || 0), sn = Math.sin(t.ang || 0);
    ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
      const lx = (u * t.w) / 2, lz = (v * t.d) / 2;
      return [t.x + lx * c + lz * sn, t.z - lx * sn + lz * c];
    });
  } else continue;
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
  const m = 3;
  scanRings([[[Math.min(...xs) - m, Math.min(...zs) - m], [Math.max(...xs) + m, Math.min(...zs) - m],
    [Math.max(...xs) + m, Math.max(...zs) + m], [Math.min(...xs) - m, Math.max(...zs) + m]]], G,
  (i, j) => { mask[j * G.w + i] = 1; });
}

// Block under a point: the smallest curb island containing it
const TILE = 64;
const tileBlocks = new Map();
const pointInPoly = (poly, x, z) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], c = poly[j];
    if ((a.z > z) !== (c.z > z) && x < ((c.x - a.x) * (z - a.z)) / (c.z - a.z) + a.x) inside = !inside;
  }
  return inside;
};
function smallestBlockAt(x, z) {
  const key = Math.floor(x / TILE) * 100000 + Math.floor(z / TILE);
  let list = tileBlocks.get(key);
  if (!list) {
    const x0 = Math.floor(x / TILE) * TILE, z0 = Math.floor(z / TILE) * TILE;
    list = config.blocksInRect(x0, x0 + TILE, z0, z0 + TILE);
    tileBlocks.set(key, list);
  }
  let best = null;
  for (const b of list) {
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
    if (!b.rect && !pointInPoly(b.poly, x, z)) continue;
    if (!best || b.area < best.area) best = b;
  }
  return best;
}

// Generated ground area inside a block outline, counted on the 2 m sub-grid of the mask (what the density raster sees)
function maskedArea(blk) {
  let n = 0;
  for (let z = Math.floor(blk.minZ) + 0.5; z < blk.maxZ; z += 2) {
    for (let x = Math.floor(blk.minX) + 0.5; x < blk.maxX; x += 2) {
      const i = Math.floor(x - G.x0), j = Math.floor(z - G.z0);
      if (i < 0 || j < 0 || i >= G.w || j >= G.h || !mask[j * G.w + i]) continue;
      if (blk.rect || pointInPoly(blk.poly, x, z)) n += 4;
    }
  }
  return n;
}
const osm = load('poz_buildings.json');
const SKIP = new Set(['roof', 'no']);
const relOuter = new Set();
for (const e of osm.elements) {
  if (e.type !== 'relation') continue;
  for (const m of e.members || []) if (m.type === 'way' && m.role === 'outer') relOuter.add(m.ref);
}

const legacy = (b) => config.LEGACY_LAYOUT_DISTRICTS ? config.LEGACY_LAYOUT_DISTRICTS.has(b.district)
  : ['Stare Miasto', 'Jeżyce', 'Łazarz', 'Wilda', 'Stare Winogrady'].includes(b.district);
const perBlock = new Map();
const blank = [];
let totalArea = 0, totalBlank = 0, counted = 0;
for (const e of osm.elements) {
  const kind = e.tags && e.tags.building;
  if (!kind || SKIP.has(kind)) continue;
  if (e.type === 'way' && relOuter.has(e.id)) continue;
  const outer = elemRings(e, toWorld).filter((r) => r.length > 3);
  if (!outer.length) continue;
  const inner = elemRings(e, toWorld, 'inner').filter((r) => r.length > 3);
  const area = Math.abs(outer.reduce((t, r) => t + ringArea(r), 0)) - Math.abs(inner.reduce((t, r) => t + ringArea(r), 0));
  if (!(area >= MIN_AREA)) continue;
  let cx = 0, cz = 0, n = 0;
  for (const p of outer[0]) { cx += p[0]; cz += p[1]; n++; }
  cx /= n; cz /= n;
  const blk = smallestBlockAt(cx, cz);
  if (!blk || blk.median) continue;
  let cells = 0, open = 0;
  scanRings(inner.length ? outer.concat(inner) : outer, G, (i, j) => {
    cells++;
    if (!mask[j * G.w + i]) open++;
  });
  if (!cells) continue;
  counted++;
  totalArea += cells;
  const rec = perBlock.get(blk.id) || { id: blk.id, district: blk.district || '(poza dzielnicami)', legacy: legacy(blk),
    areaHa: blk.area / 1e4, gen: maskedArea(blk), built: blk.built * blk.area, park: blk.park, real: 0, open: 0, blankBuildings: 0, blankArea: 0 };
  rec.real += cells;
  rec.open += open;
  perBlock.set(blk.id, rec);
  totalBlank += open;
  if (open / cells >= BLANK_MIN) {
    rec.blankBuildings++;
    rec.blankArea += open;
    blank.push({ id: e.id, type: e.type, block: blk.id, cx, cz, area: cells, open, tags: e.tags });
  }
}

const rows = [...perBlock.values()];
const fmt = (v) => Math.round(v).toLocaleString('pl-PL');
const sum = (list, k) => list.reduce((t, r) => t + r[k], 0);
console.log(`built city in ${Date.now() - t0} ms; ${counted} OSM buildings >= ${MIN_AREA} m², real ${fmt(totalArea)} m²`);
console.log(`blank cells (not under a generated footprint or landmark): ${fmt(totalBlank)} m² (${(totalBlank / 1e4).toFixed(1)} ha)`);
const nl = rows.filter((r) => !r.legacy);
const lg = rows.filter((r) => r.legacy);
console.log(`non-legacy: ${nl.length} blocks, blank ${fmt(sum(nl, 'open'))} m²; blank buildings (>= ${BLANK_MIN * 100}% open): ` +
  `${sum(nl, 'blankBuildings')} covering ${fmt(sum(nl, 'blankArea'))} m²`);
console.log(`legacy: ${lg.length} blocks, blank ${fmt(sum(lg, 'open'))} m²; blank buildings ${sum(lg, 'blankBuildings')} ` +
  `covering ${fmt(sum(lg, 'blankArea'))} m²`);
{
  const gl = rows.filter((r) => !r.legacy);
  const withBlank = gl.filter((r) => r.blankBuildings > 0);
  const under = withBlank.filter((r) => r.gen < r.built);
  const sh = (list) => `${list.length} blocks, OSM stat ${fmt(sum(list, 'built'))} m², generated ${fmt(sum(list, 'gen'))} m², ` +
    `blank bldgs ${fmt(sum(list, 'blankArea'))} m², deficit (stat - generated, >0 only) ` +
    `${fmt(list.reduce((t, r) => t + Math.max(0, r.built - r.gen), 0))} m²`;
  console.log(`non-legacy all: ${sh(gl)}`);
  console.log(`non-legacy with blank bldgs: ${sh(withBlank)}`);
  console.log(`  of which generated < OSM stat: ${sh(under)}`);
}
console.log('\n## Per district (open = any uncovered cell; blank bldg = buildings >= 70% uncovered)\n');
console.log('| district | legacy | OSM m² | open m² | blank bldgs | blank-bldg m² |');
console.log('| --- | --- | ---: | ---: | ---: | ---: |');
const dist = new Map();
for (const r of rows) {
  const d = dist.get(r.district) || { district: r.district, legacy: r.legacy, real: 0, open: 0, nb: 0, ba: 0 };
  d.real += r.real; d.open += r.open; d.nb += r.blankBuildings; d.ba += r.blankArea;
  dist.set(r.district, d);
}
for (const d of [...dist.values()].sort((a, b) => b.ba - a.ba)) {
  console.log(`| ${d.district} | ${d.legacy ? 'yes' : ''} | ${fmt(d.real)} | ${fmt(d.open)} | ${d.nb} | ${fmt(d.ba)} |`);
}
console.log(`\n## Top ${TOP} non-legacy blocks by blank-building area\n`);
console.log('| block | district | block ha | OSM m² | open m² | blank bldgs | blank-bldg m² |');
console.log('| ---: | --- | ---: | ---: | ---: | ---: | ---: |');
for (const r of nl.sort((a, b) => b.blankArea - a.blankArea).slice(0, TOP)) {
  console.log(`| ${r.id} | ${r.district} | ${r.areaHa.toFixed(2)} | ${fmt(r.real)} | ${fmt(r.open)} | ${r.blankBuildings} | ${fmt(r.blankArea)} |`);
}
const named = [607, 880, 293, 399, 503, 831, 1312];
console.log('\n## Backlog named blocks\n');
for (const id of named) {
  const r = perBlock.get(id);
  console.log(r ? `block ${id} ${r.district}${r.legacy ? ' (legacy)' : ''}: OSM ${fmt(r.real)}, open ${fmt(r.open)}, ` +
    `blank bldgs ${r.blankBuildings} / ${fmt(r.blankArea)} m²` : `block ${id}: no data`);
}
if (JSON_OUT) {
  writeFileSync(join(root, JSON_OUT), JSON.stringify({ totals: { counted, totalArea, totalBlank }, rows,
    blank: blank.map((b) => ({ ...b, tags: { building: b.tags.building, levels: b.tags['building:levels'],
      height: b.tags.height, name: b.tags.name } })) }));
  console.log(`\nJSON written to ${JSON_OUT}`);
}
