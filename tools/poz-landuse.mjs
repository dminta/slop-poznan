// tools/poz-landuse.mjs — OSM landuse patches that furnish blank block land, for tools/build-poznan.mjs.
// Input: tools/data/poz_landuse.json (Overpass: allotments, garages, construction, farmland, meadow, greenfield, ...
// inside the Poznań boundary, ODbL). The patches are the cells of each furnished landuse class that lie on a curb
// island (poz-blocks' labelled raster) at least PROPERTY_IN metres from the kerb (the 4.6 m property line plus 2 m of
// raster slack; a traced outline stays at least 4 m from the kerb polygon, which the test checks, and never touches
// the sidewalk slab), outside park rings, plazas and water (mapped ponds inside a block are not on the block raster, so
// they are burned in 2 m grown). Sidewalks, roads, tram and rail corridors and the block raster's other exclusions
// therefore stay out by construction. Generated building footprints are runtime data (buildings.js), so this tool cuts
// nothing for them; js/landuse.js skips them when it places props.
//
// Overlapping landuse polygons resolve by CLASSES order (later wins), so a garage court inside an allotment area or a
// construction site inside a meadow keeps its own class. Greenfield (land cleared for building: grass) joins meadow.
// Raster 2 m, opened by 2 m so slivers vanish, components of at least MIN_CELLS cells, outlines simplified at 1 m.
//
// Exports: landuse as { allotments, garages, construction, meadow, farmland, brownfield, quarry, plant_nursery,
// village_green, orchard, farmyard }: each a list of patches
// [ang, ring, hole, ...], rings flat [x, z, ...] (outer in raster winding), ang the outline's dominant direction in
// radians (-π/4..π/4 from +x towards +z, from the length-weighted edge angles mod 90°) that the runtime lays its plot
// grid along. Classes left alone and their blank areas are listed in docs/observations/landuse-remaining-2026-12-01.md.
import { DETAIL_BOX, load, log, toWorld } from './poz-base.mjs';
import { Raster, elemRings, pointInRing, rdpRing, traceComponents } from './geo-util.mjs';
import { blockLabels, blockRaster, SIDEWALK } from './poz-blocks.mjs';
import { landmarks, parkRings } from './poz-extra.mjs';
import { plazas } from './poz-roads.mjs';
import { water } from './poz-water.mjs';

const RES = 2;
const PROPERTY_IN = SIDEWALK + 2; // two 2 m cells of slack: the raster stair-steps and the outline is simplified
const MIN_CELLS = 100; // 400 m²
const MIN_HOLE_CELLS = 25; // 100 m²
// Later entries win where polygons overlap. `out` is the GEO.landuse key.
const CLASSES = [
  { tag: 'village_green', out: 'village_green' },
  { tag: 'orchard', out: 'orchard' },
  { tag: 'farmyard', out: 'farmyard' },
  { tag: 'plant_nursery', out: 'plant_nursery' },
  { tag: 'quarry', out: 'quarry' },
  { tag: 'brownfield', out: 'brownfield' },
  { tag: 'farmland', out: 'farmland' }, { tag: 'meadow', out: 'meadow' }, { tag: 'greenfield', out: 'meadow' },
  { tag: 'construction', out: 'construction' }, { tag: 'allotments', out: 'allotments' }, { tag: 'garages', out: 'garages' }
];
const OUT_KEYS = [
  'allotments', 'garages', 'construction', 'meadow', 'farmland',
  'brownfield', 'quarry', 'plant_nursery', 'village_green', 'orchard', 'farmyard'
];
const [BX0, BX1, BZ0, BZ1] = DETAIL_BOX;
const q = (v) => Math.round(v * 10) / 10;

const ras = new Raster(BX0, BZ0, BX1, BZ1, RES);
// Island cells: the block raster's labelled cells, then eroded PROPERTY_IN from every non-island cell
const R = blockRaster;
for (let j = 0; j < ras.h; j++) {
  const rj = Math.floor((ras.z0 + (j + 0.5) * RES - R.z0) / R.res);
  if (rj < 0 || rj >= R.h) continue;
  for (let i = 0; i < ras.w; i++) {
    const ri = Math.floor((ras.x0 + (i + 0.5) * RES - R.x0) / R.res);
    if (ri >= 0 && ri < R.w && blockLabels[rj * R.w + ri] > 0) ras.d[j * ras.w + i] = 1;
  }
}
const toEdge = ras.edt((v) => v === 0);
const rc = (PROPERTY_IN / RES) ** 2;
const eligible = new Uint8Array(ras.d.length);
for (let i = 0; i < eligible.length; i++) eligible[i] = toEdge[i] > rc ? 1 : 0;
// Parks and plazas are drawn by city-grid already; landmark sites below
const taken = new Raster(BX0, BZ0, BX1, BZ1, RES);
// Outer rings only, as the runtime reads them (GEO.parks keeps no inner rings; pointInPark and the park beds treat a
// mapped hole such as an allotment inside a park relation as park too)
for (const p of parkRings) for (const r of p.outer) taken.fillRing(r, 1);
for (const p of plazas) {
  taken.fillRing(p.ring, 1);
  for (const h of p.holes || []) taken.fillRing(h, 0);
}

// Water: ponds mapped inside a block are not holes of the block raster, so burn every water ring (islands stay water
// too: the lawn would otherwise reach them across the water) and grow it by WATER_GROW
const WATER_GROW = 2;
const wet = new Raster(BX0, BZ0, BX1, BZ1, RES);
for (const w of water) wet.fillRing(w.ring, 1);
const toWet = wet.edt((v) => v === 1);
const wrc = (WATER_GROW / RES) ** 2;
for (let i = 0; i < taken.d.length; i++) if (toWet[i] <= wrc) taken.d[i] = 1;

// Landmark sites (their models and grounds stand there), grown 3 m as the building generator's reserves are. The Enea
// Stadion fallback mirrors ENEA_STADIUM_SITE in js/city-config.js, which GEO.landmarks does not carry.
const LANDMARK_MARGIN = 3;
const EXTRA_SITES = [{ ring: [-5285.7, 1086.2, -5034.8, 1086.2, -5034.8, 1337.1, -5285.7, 1337.1] }];
for (const t of [...Object.values(landmarks), ...EXTRA_SITES]) {
  let xs, zs;
  if (t.ring && t.ring.length >= 6) {
    xs = t.ring.filter((_, i) => i % 2 === 0);
    zs = t.ring.filter((_, i) => i % 2 === 1);
  } else if (t.w > 0 && t.d > 0) {
    const r = Math.hypot(t.w, t.d) / 2;
    xs = [t.x - r, t.x + r];
    zs = [t.z - r, t.z + r];
  } else continue;
  const x0 = Math.min(...xs) - LANDMARK_MARGIN, x1 = Math.max(...xs) + LANDMARK_MARGIN;
  const z0 = Math.min(...zs) - LANDMARK_MARGIN, z1 = Math.max(...zs) + LANDMARK_MARGIN;
  taken.fillRing([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], 1);
}

const cls = new Raster(BX0, BZ0, BX1, BZ1, RES);
const elements = load('poz_landuse.json').elements;
CLASSES.forEach((c, k) => {
  for (const e of elements) {
    if (e.tags.landuse !== c.tag) continue;
    const outer = elemRings(e, toWorld).filter((r) => r.length > 3);
    const inner = elemRings(e, toWorld, 'inner').filter((r) => r.length > 3);
    for (const o of outer) {
      cls.fillRing(o, k + 1);
      for (const h of inner) if (pointInRing(h[0][0], h[0][1], o)) cls.fillRing(h, 0);
    }
  }
});

// Dominant outline direction: length-weighted unit vectors at 4x the edge angle, so axes 90° apart add up
function dominantAngle(ring) {
  let c = 0, s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const dx = ring[i][0] - ring[j][0], dz = ring[i][1] - ring[j][1];
    const len = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
    c += len * Math.cos(4 * a);
    s += len * Math.sin(4 * a);
  }
  return Math.round((Math.atan2(s, c) / 4) * 1000) / 1000;
}

const landuse = Object.fromEntries(OUT_KEYS.map((k) => [k, []]));
const areas = Object.fromEntries(OUT_KEYS.map((k) => [k, 0]));
for (const key of OUT_KEYS) {
  const ids = CLASSES.map((c, k) => (c.out === key ? k + 1 : 0)).filter(Boolean);
  const wanted = new Uint8Array(CLASSES.length + 1);
  for (const id of ids) wanted[id] = 1;
  const selected = (i) => eligible[i] === 1 && taken.d[i] === 0 && wanted[cls.d[i]] === 1;
  // A class's cells are a small part of the full detail box, so find their bbox first and open and trace only that box
  // grown by two cells (the opening's reach, in cells). The cropped raster starts on the same world cell edge, so the
  // traced rings keep their coordinates; outside it both masks are zero, exactly as in the full box.
  let bi0 = cls.w, bi1 = -1, bj0 = cls.h, bj1 = -1;
  for (let j = 0; j < cls.h; j++) {
    const row = j * cls.w;
    for (let i = 0; i < cls.w; i++) if (selected(row + i)) {
      if (i < bi0) bi0 = i;
      if (i > bi1) bi1 = i;
      if (j < bj0) bj0 = j;
      if (j > bj1) bj1 = j;
    }
  }
  // No cell for this class: an all-zero mask, which traces to no components, so skip the empty raster entirely.
  if (bi1 < 0) continue;
  const m = new Raster(cls.x0 + (bi0 - 2) * RES, cls.z0 + (bj0 - 2) * RES,
    cls.x0 + (bi1 + 2) * RES, cls.z0 + (bj1 + 2) * RES, RES);
  for (let j = 0; j < m.h; j++) {
    const gj = bj0 - 2 + j;
    if (gj < 0 || gj >= cls.h) continue;
    for (let i = 0; i < m.w; i++) {
      const gi = bi0 - 2 + i;
      if (gi >= 0 && gi < cls.w) m.d[j * m.w + i] = selected(gj * cls.w + gi) ? 1 : 0;
    }
  }
  m.open(2);
  const { components } = traceComponents(m, { minCells: MIN_CELLS, minHoleCells: MIN_HOLE_CELLS });
  for (const comp of components) {
    const ring = rdpRing(comp.ring, 1);
    if (ring.length < 3) continue;
    const holes = comp.holes.map((h) => rdpRing(h.ring, 1)).filter((h) => h.length >= 3);
    const flat = (r) => r.flatMap(([x, z]) => [q(x), q(z)]);
    landuse[key].push([dominantAngle(ring), flat(ring), ...holes.map(flat)]);
    areas[key] += comp.cells * RES * RES - comp.holes.reduce((t, h) => t + h.cells * RES * RES, 0);
  }
}
log(`landuse patches: ${OUT_KEYS.map((k) => `${k} ${landuse[k].length} (${(areas[k] / 1e4).toFixed(1)} ha)`).join(', ')}`);

export { landuse };
