// Headless audit: every tram stop shelter's real roof/advert footprint against the raised ground it stands on, the
// carriageway, the tram tracks and the catenary poles. The Rondo Rataje report (a shelter reaching the carriageway) came
// from the fixed anchor point at the middle of a platform that runs from a sidewalk into the tram/bus strip; the
// Rondo Kaponiera report (2026-11-12) came from a roof corner over a platform-piece notch at a bend, which the old
// "not inside a road rectangle" test could not see.
//
//   node tools/audit-shelter-roadway.mjs [--before|--compare] [--json] [--top N] [--near x,z,r]
//
// --before loads js/tram-infra.js from de70d64 (the pre-fix placement) so the count can be recorded. The raised-ground
// predicate is always the current module's, so the old layout is judged by the current standard.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { loadModule } = require('../tests/helpers/module.cjs');
const source = (name) => readFileSync(join(root, 'js', name + '.js'), 'utf8');
const satellites = await import('../js/satellite-sites.js');
const args = process.argv.slice(2);
const jsonMode = args.includes('--json');
const before = args.includes('--before');
const compare = args.includes('--compare');
const topIndex = args.indexOf('--top');
const top = topIndex >= 0 ? Number(args[topIndex + 1]) : 20;
const nearIndex = args.indexOf('--near');
const near = nearIndex >= 0 ? args[nearIndex + 1].split(',').map(Number) : null;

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
    apply: () => inert(),
    construct: () => inert()
  });
}

const config = await import('../js/city-config.js');
const { GEO } = await import('../js/geodata.js');
const road = loadModule(source('road-network'), {
  imports: { './city-config.js': config, './geodata.js': { GEO } },
  globals: { console: { info() {}, warn() {}, log() {} } },
  filename: 'road-network.js'
});
const grid = loadModule(source('city-grid'), {
  imports: {
    'three/webgpu': inert(), 'three/addons/utils/BufferGeometryUtils.js': inert(), './city-config.js': config,
    './geodata.js': { GEO }, './tsl-materials.js': inert()
  },
  filename: 'city-grid.js'
});
const details = loadModule(source('street-details'), {
  imports: {
    'three/webgpu': inert(), 'three/tsl': inert(), 'three/addons/utils/BufferGeometryUtils.js': inert(),
    './city-config.js': config,
    './road-network.js': {
      buildRoadNetwork: road.buildRoadNetwork, CROSSWALK: road.CROSSWALK,
      CROSSWALK_REACH: road.CROSSWALK_REACH, STOP_SETBACK: road.STOP_SETBACK
    },
    './tsl-materials.js': inert(), './trees.js': { createTreeField: () => ({ group: inert() }) },
    './satellite-sites.js': satellites,
    './city-grid.js': {
      pavedPlazaRects: [], parkTreeSites: [], parkLampSites: [],
      clearOfRails: grid.clearOfRails
    }
  },
  globals: {
    console: { info() {}, log() {}, warn() {} }, Math, Object, Array, Set, Map, Number, Infinity, JSON, Symbol,
    Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, Float64Array, Promise, String, Error,
    document: inert()
  },
  filename: 'street-details.js'
});
const { footprints } = details.buildStreetDetails(inert());
const network = road.buildRoadNetwork([], footprints);
const tramImports = {
  imports: {
    'three/webgpu': inert(), 'three/tsl': inert(), 'three/addons/utils/BufferGeometryUtils.js': inert(),
    './geodata.js': { GEO }, './city-config.js': config, './tsl-materials.js': inert()
  },
  globals: {
    Math, Object, Array, Set, Map, Number, Infinity, JSON, Symbol, Float32Array, Float64Array, Promise, String, Error,
    document: inert(), console: { info() {}, warn() {}, log() {} }
  },
  filename: 'tram-infra.js'
};
const tram = loadModule(source('tram-infra'), tramImports);
const builtGrid = grid.buildCityGrid(inert());
const { platformPieceRects, shelterRect, shelterSamples, shelterRaisedAt, poleInShelterRect } = tram;
const TRACK_KEEP = 1.75;
const LANE_HALF = 1.8;
const TRAM_STRIP_HALF = 3.25;

function pointAt(tr, s) {
  let lo = 0, hi = tr.n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (tr.cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  const L = tr.cum[hi] - tr.cum[lo] || 1, t = (s - tr.cum[lo]) / L;
  return {
    x: tr.p[2 * lo] + (tr.p[2 * hi] - tr.p[2 * lo]) * t,
    z: tr.p[2 * lo + 1] + (tr.p[2 * hi + 1] - tr.p[2 * lo + 1]) * t,
    dx: (tr.p[2 * hi] - tr.p[2 * lo]) / L,
    dz: (tr.p[2 * hi + 1] - tr.p[2 * lo + 1]) / L
  };
}

function platformMixed(stop, tracks) {
  if (!stop.platform) return false;
  const tr = tracks.find((t) => t.railIndex === stop.railIndex);
  let blocks = 0, samples = 0;
  for (let s = stop.platform.s0; s <= stop.platform.s1 + 1e-6; s += 1) {
    const p = pointAt(tr, s);
    for (const o of [stop.platform.o0, (stop.platform.o0 + stop.platform.o1) / 2, stop.platform.o1]) {
      samples++;
      if (config.blockAt(p.x - p.dz * o, p.z + p.dx * o)) blocks++;
    }
  }
  return blocks > 0.05 * samples && blocks < 0.95 * samples;
}

const overlap = (a, b) => {
  let min = Infinity;
  for (const r of [a, b]) {
    for (const [ax, az] of [[r.ux, r.uz], [r.vx, r.vz]]) {
      const dist = Math.abs((a.x - b.x) * ax + (a.z - b.z) * az);
      const radius = (q) => q.hx * Math.abs(q.ux * ax + q.uz * az) + q.hz * Math.abs(q.vx * ax + q.vz * az);
      min = Math.min(min, radius(a) + radius(b) - dist);
    }
  }
  return min;
};
function roadRect(e, stripAware) {
  let half = e.half, centre = 0;
  if (stripAware && e.strip) {
    half -= TRAM_STRIP_HALF;
    centre = -e.strip * TRAM_STRIP_HALF;
  }
  return {
    x: e.x0 + e.dx * e.span / 2 + e.rx * centre,
    z: e.z0 + e.dz * e.span / 2 + e.rz * centre,
    hx: e.span / 2, hz: half, ux: e.dx, uz: e.dz, vx: e.rx, vz: e.rz
  };
}
const roadEdges = network.edges;
const roadDepth = (a, stripAware) => {
  let best = -Infinity;
  for (const e of roadEdges) {
    if (Math.abs(e.x0 - a.x) > e.span + 20 && Math.abs(e.x0 + e.dx * e.span - a.x) > e.span + 20 &&
      Math.abs(e.z0 - a.z) > e.span + 20 && Math.abs(e.z0 + e.dz * e.span - a.z) > e.span + 20) continue;
    const d = overlap(a, roadRect(e, stripAware));
    if (d > best) best = d;
  }
  return best;
};
// Distance from a point to the nearest rendered platform piece; a missed sample's overhang depth. When a miss has no
// platform at all (a curb stop off its sidewalk), the old 0.05 m marker stands in.
const rectDistance = (r, x, z) => {
  const dx = x - r.x, dz = z - r.z;
  const a = Math.abs(dx * r.ux + dz * r.uz) - r.hx;
  const b = Math.abs(dx * r.vx + dz * r.vz) - r.hz;
  return a <= 0 && b <= 0 ? Math.max(a, b) : Math.hypot(Math.max(0, a), Math.max(0, b));
};

function buildReport(before) {
  const layoutSource = before
    ? execFileSync('git', ['show', 'de70d64:js/tram-infra.js'], { cwd: root, encoding: 'utf8' })
    : null;
  const { layoutTramInfrastructure } = before ? loadModule(layoutSource, tramImports) : tram;
  const layout = layoutTramInfrastructure(network, builtGrid);
  const rows = [];
  const poleShelters = [];
  const raisedShelters = [];
  let stopCount = 0, shelterCount = 0;
  for (const stop of layout.stops) {
    if (near && Math.hypot(stop.x - near[0], stop.z - near[1]) > (near[2] || 250)) continue;
    stopCount++;
    if (!stop.shelter) continue;
    shelterCount++;
    const shelter = stop.shelter;
    const rect = shelterRect(shelter.x, shelter.z, shelter.yaw, shelter.len);
    const pieces = platformPieceRects(layout.tracks.find((t) => t.railIndex === stop.railIndex), stop.platform);
    const pts = shelterSamples(rect);
    let lane = Infinity, track = Infinity, blockMiss = 0, raisedMiss = 0;
    let raisedDepth = 0;
    for (const [x, z] of pts) {
      lane = Math.min(lane, layout.laneDist(x, z, 6));
      track = Math.min(track, layout.trackDist(x, z, 4));
      const block = config.blockAt(x, z);
      if (!block) blockMiss++;
      if (!shelterRaisedAt(x, z, pieces)) {
        raisedMiss++;
        let depth = 0.05;
        if (pieces.length) {
          depth = Infinity;
          for (const piece of pieces) depth = Math.min(depth, rectDistance(piece, x, z));
        }
        raisedDepth = Math.max(raisedDepth, depth);
      }
    }
    const poles = layout.poles.filter((p) => poleInShelterRect(rect, p)).length;
    const mixed = platformMixed(stop, layout.tracks);
    const needBlock = stop.kind === 'curb' || mixed;
    const laneDeficit = Math.max(0, LANE_HALF - lane);
    const trackDeficit = Math.max(0, TRACK_KEEP - track);
    const reasons = [];
    if (laneDeficit > 1e-6) reasons.push('lane');
    if (trackDeficit > 1e-6) reasons.push('track');
    if (raisedMiss > 0) reasons.push('raised-ground');
    if (poles > 0) reasons.push('pole');
    if (needBlock && blockMiss > 0) reasons.push(stop.kind === 'curb' ? 'curb' : 'mixed-platform');
    if (raisedMiss > 0) raisedShelters.push({
      name: stop.name, x: +stop.x.toFixed(1), z: +stop.z.toFixed(1), kind: stop.kind,
      shelter: [+shelter.x.toFixed(1), +shelter.z.toFixed(1)], missed: raisedMiss, depth: +raisedDepth.toFixed(2)
    });
    if (poles > 0) poleShelters.push({
      name: stop.name, x: +stop.x.toFixed(1), z: +stop.z.toFixed(1), kind: stop.kind,
      shelter: [+shelter.x.toFixed(1), +shelter.z.toFixed(1)], poles
    });
    if (!reasons.length) continue;
    const road = roadDepth(rect, true);
    const fullRoad = roadDepth(rect, false);
    const depth = Math.max(road, mixed ? fullRoad : 0, laneDeficit, trackDeficit, raisedDepth, poles > 0 ? 0.15 : 0,
      blockMiss > 0 ? 0.05 : 0);
    rows.push({
      name: stop.name, x: +stop.x.toFixed(1), z: +stop.z.toFixed(1), kind: stop.kind,
      shelter: [+shelter.x.toFixed(1), +shelter.z.toFixed(1)],
      depth: +depth.toFixed(2), reasons,
      lane: +lane.toFixed(2), track: +track.toFixed(2), roadway: +road.toFixed(2), fullRoadway: +fullRoad.toFixed(2),
      raisedMiss, raisedDepth: +raisedDepth.toFixed(2), poles, blockMiss, mixed
    });
  }
  rows.sort((a, b) => b.depth - a.depth);
  return {
    label: before ? 'before' : 'after',
    stops: stopCount,
    shelters: shelterCount,
    overlaps: rows.length,
    raisedOverlaps: raisedShelters.length,
    poleOverlaps: poleShelters.length,
    moved: layout.sheltersMoved?.length ?? null,
    dropped: layout.sheltersDropped?.length ?? null,
    movedShelters: layout.sheltersMoved?.map((s) => ({
      name: s.name, x: +s.x.toFixed(1), z: +s.z.toFixed(1),
      shelter: [+s.shelterX.toFixed(1), +s.shelterZ.toFixed(1)]
    })) ?? null,
    droppedShelters: layout.sheltersDropped?.map((s) => ({
      name: s.name, x: +s.x.toFixed(1), z: +s.z.toFixed(1)
    })) ?? null,
    raisedShelters,
    poleShelters,
    rows: rows.slice(0, top)
  };
}

const summary = buildReport(before && !compare);
if (compare) {
  console.log(JSON.stringify({ before: buildReport(true), after: summary }, null, 2));
} else if (jsonMode) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  console.log(`=== Tram shelter / raised-ground audit (${summary.label}) ===`);
  console.log(`${summary.stops} stops, ${summary.shelters} shelters, ${summary.overlaps} overlapping`);
  console.log(`${summary.raisedOverlaps} raised-ground, ${summary.poleOverlaps} pole overlaps`);
  if (summary.moved !== null) console.log(`${summary.moved} shelters moved, ${summary.dropped} dropped by the rule`);
  for (const r of summary.rows) {
    console.log(`  ${r.depth.toFixed(2)} m  ${r.name} (${r.x}, ${r.z}) ${r.kind}  ` +
      `shelter ${r.shelter[0]}, ${r.shelter[1]}  [${r.reasons.join(', ')}]  ` +
      `lane ${r.lane.toFixed(2)}, track ${r.track.toFixed(2)}, road ${r.roadway.toFixed(2)}, ` +
      `raised ${r.raisedMiss}/${r.raisedDepth.toFixed(2)} m, poles ${r.poles}, block miss ${r.blockMiss}`);
  }
}
if (summary.overlaps) process.exitCode = 1;
