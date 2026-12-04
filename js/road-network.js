import {
  SIGNAL_SITES,
  resetSignalPlans,
  isLand,
  distToWater,
  BLOCKS
} from './city-config.js';
import { GEO } from './geodata.js';

// js/road-network.js
// Drivable road graph from the street centreline graph (GEO.roadGraph, tools/build-poznan.mjs): junctions, straight
// runs between them and every bend, lanes by each road's real width, lane count and direction that keep clear of the
// curbs, medians and street furniture city-grid.js and street-details.js build, intersections (signalised where
// street-details.js mounts signal heads) and the lane-to-lane curves used to drive straight through them or turn.
// Bridge decks count as land (city-config.js isLand), so the Warta crossings are ordinary links.
//
// Conventions: north = -z, east = +x. Every directed edge has a unit direction (dx, dz) and a right normal
// (rx, rz) = (-dz, dx). Lanes are lateral offsets to the right of the centreline, sorted left to right.

const CELL = 16;
const LANE_CLEAR = 1.2; // half width each lane keeps free of obstacles
const LANE_W = 3.6; // lane spacing
// Between an intersection box and its stop lines: the crosswalk band right at the box, a P-10 zebra 4 m deep (the
// Polish minimum on most streets) and a 0.15 m margin each side (road-paint.js), then STOP_SETBACK to the stop line
// (the edge end). The P-14 line is painted 0.1-0.6 m inside the edge end, so 1.75 m leaves the 2.0 m of asphalt between
// it and the zebra that the annex on horizontal signs asks for (Dz.U. 2019 poz. 2311, załącznik nr 2, 4.2.5).
const CROSSWALK = 4.3;
const STOP_SETBACK = 1.75;
// How far past a road's curb, as its half width puts it, a zebra may run on to reach the real curb island (the half
// width of a merged junction's arm or a divided road's two roadways can fall a few metres short of the real curbs):
// pedestrian-routes.js lays crosswalks only where both ends find a curb island within it, road-paint.js paints them
// and street-details.js keeps their landings clear
const CROSSWALK_REACH = 4;
const SHORE_MARGIN = 6;
// A major road (buses spawn on it): at least 14.5 m curb to curb (four lanes and some) or with three travel lanes or
// more (OSM lanes, both ways). The graph carries no road class, so width and lanes stand in for primary/secondary.
const MAJOR_WIDTH = 14.5;
const isMajorRoad = (width, lanes) => width >= MAJOR_WIDTH || lanes >= 3;
// km/h: the Polish built-up limit, for a link without one (the geodata gives every Poznań link its OSM or class limit)
const DEFAULT_KMH = 50;
// GEO.roadGraph link flags: the tram strip, TRAM_W of the link's width (tools/poz-roads.mjs), lies right / left of a -> b,
// beside the carriageway the link's points follow (a divided road's median tracks)
const TRAM_RIGHT = 8;
const TRAM_LEFT = 16;
const TRAM_W = 6.5;
// Signal sites (OSM traffic_signals nodes) further than this from the junction they belong to are not one of its own:
// the graph merges a divided road's corners into one junction up to ~14 m across (2.)
const SIGNAL_REACH = 12;
// How far a straight run may stray from the real centreline it stands for before it gets a shape node (2.), past the
// CHORD_END metres at its ends that the lane test leaves out (3.)
const CHORD_DEV = 0.5;
const CHORD_END = 12;
// ...and the nearest a shape node for that may come to a junction: a run from a bend into a junction shorter than the
// junction's stop-line setback (up to 26 m, 24.3 m once a short link gives up STOP_SETBACK) gets squeezed and dropped
// (4.), which breaks more than the stray costs
const JUNCTION_END = 25;
// The furthest an edge ends before a bend where its lanes shift sideways (4.)
const SHIFT_BACK = 7;
// Two one-way roadways of a divided road drawn closer than this (centreline to centreline) share one centreline (3.)
const PAIR_SEP = 4;

// OSM bus:lanes vectors list every lane in the direction of travel, left to right. The runtime lane count can differ: a
// narrow carriageway is clamped to fewer lanes (Bukowska's 3 OSM lanes become one each way), a roundabout loses an inner
// lane, or an obstacle removes one. Keep the vector's own index where the lengths agree, otherwise map the designation by
// its fractional place across the lanes. The offset then finds the surviving runtime lane (a removed designated lane
// paints nothing). `cand` are the link's lanes before obstacles, `lanes` the ones that stayed open.
function busLaneIndexes(busVector, cand, lanes) {
  if (!busVector || !cand.length) return [];
  const marked = [];
  for (let i = 0; i < busVector.length; i++) {
    if (!busVector[i]) continue;
    const j = busVector.length === cand.length ? i
      : Math.round(((2 * i + 1) * cand.length) / (2 * busVector.length) - 0.5);
    const k = lanes.indexOf(cand[Math.max(0, Math.min(cand.length - 1, j))]);
    if (k >= 0 && !marked.includes(k)) marked.push(k);
  }
  return marked.sort((p, q) => p - q);
}

// A station profile shifts every lane of an edge sideways by d(s), a piecewise linear function of s measured from the
// edge's first stop line (e.sx). It is zero at the edge's real junction ends, so stop lines, lane-to-lane curves and
// crosswalk landings keep their base offsets; only the stretch between bends moves. e.laneShift is [{ s, d }] sorted by
// s. Bend stations hand the shift to the next edge of the street, so the lane drifts across the bend without a step.
function laneShiftAt(e, s) {
  const p = e.laneShift;
  if (!p) return 0;
  if (s <= p[0].s) return p[0].d;
  for (let k = 1; k < p.length; k++) {
    if (s > p[k].s) continue;
    const run = p[k].s - p[k - 1].s;
    const u = run > 1e-9 ? (s - p[k - 1].s) / run : 1;
    return p[k - 1].d + (p[k].d - p[k - 1].d) * u;
  }
  return p[p.length - 1].d;
}
const laneOffset = (e, i, s = 0) => e.lanes[i] + laneShiftAt(e, s);

// Immutable footprint queries keep exact float64 bounds once per rectangle and CSR bucket ids, rather than
// retaining arrays of object references in every cell. Flags select the two boolean predicates used by the network.
// 32 m cells and ids grouped by flag (1, 3, 2) let mask 1 scan [1, 3] and mask 2 scan [3, 2] with no per-id test;
// the query only asks whether any rectangle overlaps, so the order is free (boot part 10: -1.3 % build).
function createFootprintIndex(rects, flagOf) {
  const FP_CELL = 32;
  const bounds = new Float64Array(rects.length * 4);
  const cells = new Map();
  const buckets = [];
  let total = 0;
  let minIx = Infinity, maxIx = -Infinity, minIz = Infinity, maxIz = -Infinity;
  for (let i = 0; i < rects.length; i++) {
    const f = flagOf(rects[i]);
    if (!f) continue;
    const r = rects[i];
    const o = i * 4;
    bounds[o] = r.minX; bounds[o + 1] = r.maxX; bounds[o + 2] = r.minZ; bounds[o + 3] = r.maxZ;
    const slot = f === 1 ? 0 : f === 3 ? 1 : 2;
    const x0 = Math.floor(r.minX / FP_CELL), x1 = Math.floor(r.maxX / FP_CELL);
    const z0 = Math.floor(r.minZ / FP_CELL), z1 = Math.floor(r.maxZ / FP_CELL);
    if (x0 < minIx) minIx = x0;
    if (x1 > maxIx) maxIx = x1;
    if (z0 < minIz) minIz = z0;
    if (z1 > maxIz) maxIz = z1;
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const key = (ix + 1024) * 2048 + iz + 1024;
        let bucket = cells.get(key);
        if (bucket === undefined) {
          bucket = buckets.length;
          cells.set(key, bucket);
          buckets.push([[], [], []]);
        }
        buckets[bucket][slot].push(o);
        total++;
      }
    }
  }
  const starts = new Uint32Array(buckets.length * 3 + 1);
  const ids = new Uint32Array(total);
  let off = 0;
  for (let i = 0; i < buckets.length; i++) {
    const b = buckets[i];
    starts[i * 3] = off;
    ids.set(b[0], off); off += b[0].length;
    starts[i * 3 + 1] = off;
    ids.set(b[1], off); off += b[1].length;
    starts[i * 3 + 2] = off;
    ids.set(b[2], off); off += b[2].length;
  }
  starts[buckets.length * 3] = off;

  const spanX = buckets.length ? maxIx - minIx + 1 : 0;
  const spanZ = buckets.length ? maxIz - minIz + 1 : 0;
  if (spanX > 0 && spanZ > 0 && spanX * spanZ <= 2000000) {
    const grid = new Int32Array(spanX * spanZ).fill(-1);
    for (const [key, bucket] of cells) {
      const ix = Math.floor(key / 2048) - 1024;
      const iz = (key % 2048) - 1024;
      grid[(ix - minIx) * spanZ + (iz - minIz)] = bucket;
    }
    return (minX, maxX, minZ, maxZ, mask) => {
      const ix0 = Math.floor(minX * 0.03125), ix1 = Math.floor(maxX * 0.03125);
      const iz0 = Math.floor(minZ * 0.03125), iz1 = Math.floor(maxZ * 0.03125);
      if (ix1 < minIx || ix0 > maxIx || iz1 < minIz || iz0 > maxIz) return false;
      const sOff = mask === 2 ? 1 : 0;
      const eOff = mask === 1 ? 2 : 3;
      if (ix0 === ix1 && iz0 === iz1) {
        const bucket = grid[(ix0 - minIx) * spanZ + (iz0 - minIz)];
        if (bucket < 0) return false;
        const bi = bucket * 3;
        for (let k = starts[bi + sOff], end = starts[bi + eOff]; k < end; k++) {
          const o = ids[k];
          if (bounds[o] < maxX && bounds[o + 1] > minX && bounds[o + 2] < maxZ && bounds[o + 3] > minZ) return true;
        }
        return false;
      }
      const xStart = ix0 < minIx ? minIx : ix0, xEnd = ix1 > maxIx ? maxIx : ix1;
      const zStart = iz0 < minIz ? minIz : iz0, zEnd = iz1 > maxIz ? maxIz : iz1;
      for (let ix = xStart; ix <= xEnd; ix++) {
        const row = (ix - minIx) * spanZ - minIz;
        for (let iz = zStart; iz <= zEnd; iz++) {
          const bucket = grid[row + iz];
          if (bucket < 0) continue;
          const bi = bucket * 3;
          for (let k = starts[bi + sOff], end = starts[bi + eOff]; k < end; k++) {
            const o = ids[k];
            if (bounds[o] < maxX && bounds[o + 1] > minX && bounds[o + 2] < maxZ && bounds[o + 3] > minZ) return true;
          }
        }
      }
      return false;
    };
  }

  return (minX, maxX, minZ, maxZ, mask) => {
    const ix0 = Math.floor(minX * 0.03125), ix1 = Math.floor(maxX * 0.03125);
    const iz0 = Math.floor(minZ * 0.03125), iz1 = Math.floor(maxZ * 0.03125);
    const sOff = mask === 2 ? 1 : 0;
    const eOff = mask === 1 ? 2 : 3;
    if (ix0 === ix1 && iz0 === iz1) {
      const bucket = cells.get((ix0 + 1024) * 2048 + iz0 + 1024);
      if (bucket === undefined) return false;
      const bi = bucket * 3;
      for (let k = starts[bi + sOff], end = starts[bi + eOff]; k < end; k++) {
        const o = ids[k];
        if (bounds[o] < maxX && bounds[o + 1] > minX && bounds[o + 2] < maxZ && bounds[o + 3] > minZ) return true;
      }
      return false;
    }
    for (let ix = ix0; ix <= ix1; ix++) {
      const row = (ix + 1024) * 2048 + 1024;
      for (let iz = iz0; iz <= iz1; iz++) {
        const bucket = cells.get(row + iz);
        if (bucket === undefined) continue;
        const bi = bucket * 3;
        for (let k = starts[bi + sOff], end = starts[bi + eOff]; k < end; k++) {
          const o = ids[k];
          if (bounds[o] < maxX && bounds[o + 1] > minX && bounds[o + 2] < maxZ && bounds[o + 3] > minZ) return true;
        }
      }
    }
    return false;
  };
}

function buildRoadNetwork(sidewalks, obstacles) {
  // 1. Separate curb and obstacle indexes: lane probes ask for curbs, pedestrian probes only for obstacles.
  const boxKey = (r) => [r.minX, r.maxX, r.minZ, r.maxZ].map((v) => Math.round(v * 2)).join(',');
  const outlineBoxes = new Set(BLOCKS.filter((b) => b.median || b.park > 0.6).map(boxKey));
  const curbs = createFootprintIndex([...sidewalks, ...obstacles.filter((r) => r.curb)], () => 1);
  const blocked = createFootprintIndex(obstacles.filter((r) => !r.curb), (r) =>
    (!r.walkable ? 1 : 0) | ((r.maxX - r.minX < 50 || r.maxZ - r.minZ < 50) &&
      !outlineBoxes.has(boxKey(r)) ? 2 : 0));

  // All four corners at least SHORE_MARGIN in from the water (bridge decks are land all across)
  function onLand(minX, maxX, minZ, maxZ) {
    return isLand(minX, minZ, SHORE_MARGIN) && isLand(maxX, minZ, SHORE_MARGIN) &&
      isLand(minX, maxZ, SHORE_MARGIN) && isLand(maxX, maxZ, SHORE_MARGIN);
  }

  const walkable = (minX, maxX, minZ, maxZ) => onLand(minX, maxX, minZ, maxZ) &&
    !blocked(minX, maxX, minZ, maxZ, 1);
  // Lanes follow the real streets: the rectangles standing in for irregular sidewalks may reach a little past their
  // curbs, and the footprints city-grid.js hands over for median islands and park blocks are their bounding boxes,
  // which on a turned block take in the streets around it. So only a curb right at (x, z), medians by their real
  // outline and other obstacles under 50 m across count; a park block's box is no obstacle (park blocks hand over no
  // curb rects either, and OSM runs some service roads through them).
  const OUTLINED = BLOCKS.filter((b) => b.median);
  const outlineCells = new Map(); // 64 m cells -> the outlined blocks reaching into them
  for (const b of OUTLINED) {
    for (let ix = Math.floor((b.minX - 2) / 64); ix <= Math.floor((b.maxX + 2) / 64); ix++) {
      for (let iz = Math.floor((b.minZ - 2) / 64); iz <= Math.floor((b.maxZ + 2) / 64); iz++) {
        const k = ix * 100000 + iz;
        if (!outlineCells.has(k)) outlineCells.set(k, []);
        outlineCells.get(k).push(b);
      }
    }
  }
  function nearOutline(x, z, clear) {
    for (const b of outlineCells.get(Math.floor(x / 64) * 100000 + Math.floor(z / 64)) || []) {
      const c = clear;
      if (x < b.minX - c || x > b.maxX + c || z < b.minZ - c || z > b.maxZ + c) continue;
      let inside = false;
      const P = b.poly;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const a = P[i];
        const q = P[j];
        if ((a.z > z) !== (q.z > z) && x < ((q.x - a.x) * (z - a.z)) / (q.z - a.z) + a.x) inside = !inside;
        const ex = q.x - a.x;
        const ez = q.z - a.z;
        const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1)));
        if (Math.hypot(a.x + ex * t - x, a.z + ez * t - z) < c) return true;
      }
      if (inside) return true;
    }
    return false;
  }
  const blockedOnStreet = (x, z, clear, curbClear = 0.3) => !onLand(x - clear, x + clear, z - clear, z + clear) ||
    curbs(x - curbClear, x + curbClear, z - curbClear, z + curbClear, 1) ||
    nearOutline(x, z, clear) ||
    blocked(x - clear, x + clear, z - clear, z + clear, 2);

  // 2. Streets from the centreline graph: junctions (graph nodes a few metres apart merged into one) and straight runs
  //    between them, with a shape node at every bend, so every edge stays straight
  let nodes = [];
  const genRuns = streetRuns();
  function streetRuns() {
    const RG = GEO.roadGraph;
    const runs = [];
    const pos = [];
    for (let i = 0; i < RG.nodes.length; i += 2) pos.push({ x: RG.nodes[i], z: RG.nodes[i + 1] });
    const links = [];
    const roads = new Map(); // street name -> { len, majorLen, widths: [[w, len]], width, major }
    for (const [a, b, ni, w, lanes, dir, inner, flags, kmh, bus, busWay] of RG.links) {
      let pts = [pos[a]];
      for (let k = 0; k < inner.length; k += 2) pts.push({ x: inner[k], z: inner[k + 1] });
      pts.push(pos[b]);
      // With the tram strip beside the carriageway, the roadway (carriageway and strip, as tools/poz-blocks.mjs stamps
      // it between the curbs) runs TRAM_W / 2 to the strip's side of the points, and the lanes keep to the carriageway
      // (lanesOf)
      const strip = flags & TRAM_RIGHT ? 1 : flags & TRAM_LEFT ? -1 : 0;
      if (strip) pts = offsetLine(pts, strip * TRAM_W / 2);
      let len = 0;
      for (let k = 0; k + 1 < pts.length; k++) len += Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].z - pts[k].z);
      const r = roads.get(RG.names[ni]) || { len: 0, majorLen: 0, widths: [] };
      roads.set(RG.names[ni], r);
      r.len += len;
      if (w > 3) {
        r.widths.push([w, len]);
        if (isMajorRoad(w, lanes)) r.majorLen += len;
      } else if (lanes >= 3) r.majorLen += len;
      links.push({ a, b, name: RG.names[ni], w, lanes, dir, pts, len, limit: (kmh || DEFAULT_KMH) / 3.6, strip,
        sharedTram: !!(flags & 2) && !strip, bus, busWay });
    }
    // Each named road's links: their length-weighted median width stands in where a link has none, and a road that is
    // major over most of its length is major throughout, so that its narrower stretches keep its buses
    for (const r of roads.values()) {
      r.widths.sort((p, q) => p[0] - q[0]);
      const measured = r.widths.reduce((s, [, len]) => s + len, 0);
      let acc = 0;
      for (const [w, len] of r.widths) {
        r.width = w;
        if ((acc += len) >= measured / 2) break;
      }
      r.major = r.majorLen >= r.len / 2;
    }
    // Junctions a few metres apart (divided roads, offset corners) are one: collapse links under 14 m
    const parent = pos.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (const l of links) if (l.len < 14) parent[find(l.a)] = find(l.b);
    const sum = new Map();
    const counted = new Set();
    for (const l of links) {
      for (const i of [l.a, l.b]) {
        if (counted.has(i)) continue;
        counted.add(i);
        const r = find(i);
        const s = sum.get(r) || { x: 0, z: 0, n: 0 };
        s.x += pos[i].x;
        s.z += pos[i].z;
        s.n++;
        sum.set(r, s);
      }
    }
    const junctions = new Map();
    function junction(r) {
      let node = junctions.get(r);
      if (!node) {
        const s = sum.get(r);
        node = { x: s.x / s.n, z: s.z / s.n, signal: false, in: [], out: [] };
        nodes.push(node);
        junctions.set(r, node);
      }
      return node;
    }
    // Lanes by the road's real curb-to-curb width, its OSM lane count (both ways) and direction of travel, LANE_W
    // apart and each LANE_CLEAR inside the curbs: a one-way road's lanes centred on it, a two-way road's from 1.8 m right
    // of the centreline, half of them (at least one) each way. Major roads (see roads above) count as avenues.
    // With a tram strip beside it, the lanes keep to the carriageway: its centre lies c right of the roadway's (a -> b).
    function lanesOf(l) {
      const road = roads.get(l.name);
      const w = l.w > 3 ? l.w : road.width || 9.1;
      const half = w / 2;
      const car = l.strip ? half - TRAM_W / 2 : half; // the carriageway's half width
      const c = -l.strip * TRAM_W / 2;
      const major = isMajorRoad(w, l.lanes) || road.major;
      const axis = major ? 'ave' : 'st';
      if (l.dir !== 0) {
        const n = Math.max(1, Math.min(l.lanes || 1, Math.floor((car - LANE_CLEAR) / (LANE_W / 2)) + 1));
        const lanes = Array.from({ length: n }, (_, k) => (k - (n - 1) / 2) * LANE_W + c * l.dir);
        return { half, axis, major, limit: l.limit, sharedTram: l.sharedTram, fwd: l.dir > 0 ? lanes : [], back: l.dir < 0 ? lanes : [] };
      }
      const n = Math.max(1, Math.min(Math.round((l.lanes || 2) / 2), Math.floor((car - LANE_CLEAR + LANE_W / 2) / LANE_W)));
      // a road too narrow for a full lane each way (two-way service roads and lanes from ~3.3 m) keeps both to it
      const first = Math.min(LANE_W / 2, car / 2);
      const each = Array.from({ length: n }, (_, k) => first + k * LANE_W);
      return { half, axis, major, limit: l.limit, sharedTram: l.sharedTram, fwd: each.map((o) => o + c), back: each.map((o) => o - c) };
    }
    const DEG = Math.PI / 180;
    for (const l of links) {
      const A = junction(find(l.a));
      const B = junction(find(l.b));
      if (A === B) continue;
      const pts = [{ x: A.x, z: A.z }, ...l.pts.slice(1, -1), { x: B.x, z: B.z }];
      // stations along it: the ends and every bend over 12° at least 15 m from the last station and from the far end
      const at = [0]; // indices into pts
      let last = pts[0];
      let rest = l.len;
      for (let k = 1; k < pts.length - 1; k++) {
        const p1 = pts[k];
        const p2 = pts[k + 1];
        const d0 = Math.hypot(p1.x - last.x, p1.z - last.z);
        rest -= Math.hypot(p1.x - pts[k - 1].x, p1.z - pts[k - 1].z);
        let turn = Math.abs(Math.atan2(p2.z - p1.z, p2.x - p1.x) - Math.atan2(p1.z - last.z, p1.x - last.x));
        if (turn > Math.PI) turn = 2 * Math.PI - turn;
        if (turn < 12 * DEG || d0 < 15 || rest < 15) continue;
        at.push(k);
        last = p1;
      }
      at.push(pts.length - 1);
      // ...and wherever the real centreline strays from the straight run between two stations by more than CHORD_DEV
      // (beyond the CHORD_END metres at either end that the lane test skips, 3.): a run cutting across a long gentle
      // arc (60 m of a 12° bend strays ~3 m), or skewed by a junction merged a few metres off the link's own end, puts
      // its outer lane into the furniture street-details.js stands along the real curb. Candidates are the real
      // centreline (l.pts, its own ends included) every 2 m.
      const cand = []; // { x, z, n: its place in the list }
      const first = []; // pts index -> the candidate at that vertex
      for (let k = 0; k + 1 < l.pts.length; k++) {
        const p0 = l.pts[k], p1 = l.pts[k + 1];
        const L = Math.hypot(p1.x - p0.x, p1.z - p0.z);
        first[k] = cand.length;
        for (let t = 0; t < L; t += 2) cand.push({ x: p0.x + (p1.x - p0.x) * t / L, z: p0.z + (p1.z - p0.z) * t / L, n: cand.length });
      }
      first[l.pts.length - 1] = cand.length;
      cand.push({ ...l.pts[l.pts.length - 1], n: cand.length });
      // (the ends measured from the link's own ends, which the runs' ports below line up with)
      const stops = at.map((k, i) => {
        const q = i === 0 ? l.pts[0] : i === at.length - 1 ? l.pts[l.pts.length - 1] : pts[k];
        return { x: q.x, z: q.z, n: first[k] };
      });
      for (let i = 0; i + 1 < stops.length; i++) {
        const a = stops[i], c = stops[i + 1];
        const dx = c.x - a.x, dz = c.z - a.z, L = Math.hypot(dx, dz) || 1;
        let worst = null, dev = CHORD_DEV;
        for (let n = a.n + 1; n < c.n; n++) {
          const q = cand[n];
          if (Math.hypot(q.x - a.x, q.z - a.z) < (i === 0 ? JUNCTION_END : CHORD_END)) continue;
          if (Math.hypot(q.x - c.x, q.z - c.z) < (i + 2 === stops.length ? JUNCTION_END : CHORD_END)) continue;
          const d = Math.abs((q.x - a.x) * dz - (q.z - a.z) * dx) / L;
          if (d > dev) {
            dev = d;
            worst = q;
          }
        }
        if (worst) stops.splice(i-- + 1, 0, worst); // and look at the first half again
      }
      const stations = stops.map((q, i) => {
        if (i === 0) return A;
        if (i === stops.length - 1) return B;
        const s = { x: q.x, z: q.z, signal: false, in: [], out: [], shape: true };
        nodes.push(s);
        return s;
      });
      // Ports: a run into a merged junction ends level with its centre but on the line of the link's own end (the
      // link's last straight slid along itself), not at the centre: the centre of a divided road's or an offset
      // junction's merged corners lies in the median or the tram strip, up to ~7 m off the roadway, and a run skewed
      // into it led the lanes across the median and the tracks and queued cars at an angle before the stop line
      const port = (J, P, Q) => {
        const L = Math.hypot(Q.x - P.x, Q.z - P.z);
        if (L < 1e-6) return { x: J.x, z: J.z };
        const ux = (Q.x - P.x) / L, uz = (Q.z - P.z) / L;
        const t = (J.x - P.x) * ux + (J.z - P.z) * uz;
        return { x: P.x + ux * t, z: P.z + uz * t };
      };
      const ends = stops.length - 1;
      const geo = stops.map((q, i) => (i === 0 ? port(A, q, stops[1]) : i === ends ? port(B, q, stops[ends - 1]) : stations[i]));
      const lanes = lanesOf(l);
      for (let k = 0; k + 1 < stations.length; k++) runs.push({ from: stations[k], to: stations[k + 1], p0: geo[k], p1: geo[k + 1], ...lanes, strip: l.strip, bus: l.bus, busWay: l.busWay });
    }
    return runs;
  }

  // 3. Directed edges between nodes, keeping only the lanes clear of obstacles node to node. A street runs in any
  //    direction, so its lanes are checked for obstacles every 2.5 m (clear of the junctions, where neighbouring corners
  //    would get in the way of the test) instead of over one bounding box
  let edges = [];
  const laneOpen = (x0, z0, dx, dz, span, o) => {
    const clear = Math.min(CHORD_END, span / 2);
    for (let t = clear; t <= span - clear + 1e-6; t += 2.5) {
      if (blockedOnStreet(x0 + dx * t - dz * o, z0 + dz * t + dx * o, LANE_CLEAR)) return false;
    }
    return true;
  };
  // From p0 to p1, the run's ports (2.), which lie off the junction nodes `from` and `to` by offFrom / offTo to the right
  function addEdge(from, to, p0, p1, axis, major, lanes, half, divided, limit, sharedTram, strip, busVector, busWay) {
    const x0 = p0.x;
    const z0 = p0.z;
    const span = Math.hypot(p1.x - x0, p1.z - z0);
    if (span < 8) return;
    const dx = (p1.x - x0) / span;
    const dz = (p1.z - z0) / span;
    const open = lanes.filter((o) => laneOpen(x0, z0, dx, dz, span, o));
    if (!open.length) return;
    const offFrom = (x0 - from.x) * -dz + (z0 - from.z) * dx;
    const offTo = (p1.x - to.x) * -dz + (p1.z - to.z) * dx;
    edges.push({ from, to, axis, major, x0, z0, dx, dz, rx: -dz, rz: dx, span, half, lanes: open.sort((p, q) => p - q), moves: [], cand: lanes, divided: !!divided, limit, offFrom, offTo, sharedTram, strip, busVector, busWay });
  }
  // A divided road drawn as two one-way roadways between the same two junctions: each keeps its own line (their ports,
  // 2.), and the road counts as major by both roadways' width. Only roadways drawn within PAIR_SEP of each other (on
  // top of each other: no room for a median between their lanes) run both ways along one centreline, the junction
  // centres', each way keeping to the right of it from 1.8 m as on a two-way street, the road as wide as both. Moving
  // every pair onto that centreline put the lanes of roadways 10-25 m apart (Św. Marcin by the Kaponiera, a tram strip
  // between them) onto the median and the tracks.
  const travel = (r) => (r.fwd.length ? [r.from, r.to] : [r.to, r.from]);
  const oneWays = new Map(); // node -> next node -> the one-way run from one to the other
  for (const r of genRuns) {
    if (!r.fwd.length === !r.back.length) continue;
    const [a, b] = travel(r);
    if (!oneWays.has(a)) oneWays.set(a, new Map());
    oneWays.get(a).set(b, r);
  }
  for (const r of genRuns) {
    if (!r.fwd.length === !r.back.length || r.divided) continue;
    const [a, b] = travel(r);
    const o = oneWays.has(b) && oneWays.get(b).get(a);
    if (!o || o.divided) continue;
    const L = Math.hypot(r.p1.x - r.p0.x, r.p1.z - r.p0.z) || 1;
    const sep = Math.abs(((o.p0.x + o.p1.x) / 2 - r.p0.x) * (r.p1.z - r.p0.z) - ((o.p0.z + o.p1.z) / 2 - r.p0.z) * (r.p1.x - r.p0.x)) / L;
    if (2 * (r.half + o.half) >= MAJOR_WIDTH) {
      r.axis = o.axis = 'ave';
      r.major = o.major = true;
    }
    r.divided = o.divided = true;
    if (sep >= PAIR_SEP) continue;
    for (const q of [r, o]) {
      q.p0 = { x: q.from.x, z: q.from.z };
      q.p1 = { x: q.to.x, z: q.to.z };
      const lanes = q.fwd.length ? q.fwd : q.back;
      const right = lanes.map((x) => x - lanes[0] + 1.8); // as on a two-way street, from 1.8 m right of the centreline
      if (q.fwd.length) q.fwd = right;
      else q.back = right;
    }
    r.half = o.half = r.half + o.half;
  }
  for (const r of genRuns) {
    if (r.fwd.length) addEdge(r.from, r.to, r.p0, r.p1, r.axis, r.major, r.fwd, r.half, r.divided, r.limit, r.sharedTram, r.strip, r.bus && r.bus[0], r.busWay);
    if (r.back.length) addEdge(r.to, r.from, r.p1, r.p0, r.axis, r.major, r.back, r.half, r.divided, r.limit, r.sharedTram, r.strip, r.bus && r.bus[1], r.busWay);
  }
  // Two edges from one node to the same next one (a service road whose ends were drawn onto its main road's junctions)
  // would drive through each other: keep the one with the most lanes
  const keptEdge = new Map();
  const edgeRank = (e) => e.lanes.length * 10 + e.half / 100;
  for (const e of edges) {
    let to = keptEdge.get(e.from);
    if (!to) keptEdge.set(e.from, (to = new Map()));
    const o = to.get(e.to);
    if (!o || edgeRank(e) > edgeRank(o)) to.set(e.to, e);
  }
  edges = edges.filter((e) => keptEdge.get(e.from).get(e.to) === e);
  // ...and where only some of the junctions on both sides of its median became one, the stretches of its two
  // roadways that run on top of each other the same way
  {
    const oneWay = edges.filter((e) => !e.divided && e.cand[0] <= 0); // lanes about its centreline
    const cells = new Map(); // 16 m cells -> the one-way edges passing within 4 m
    oneWay.forEach((e, i) => {
      e.oneWay = i;
      for (let t = 0; t <= e.span; t += 8) {
        const x = e.x0 + e.dx * t;
        const z = e.z0 + e.dz * t;
        for (let ix = Math.floor((x - 4) / 16); ix <= Math.floor((x + 4) / 16); ix++) {
          for (let iz = Math.floor((z - 4) / 16); iz <= Math.floor((z + 4) / 16); iz++) {
            const k = (ix + 4096) * 8192 + (iz + 4096);
            const list = cells.get(k);
            if (!list) cells.set(k, [e]);
            else if (list[list.length - 1] !== e) list.push(e);
          }
        }
      }
    });
    // metres of e along f whose lanes come within 3 m of f's (e's right is f's left)
    const onTop = (e, f) => {
      let hits = 0;
      for (let t = 0; t <= e.span; t += 2) {
        const px = e.x0 + e.dx * t - f.x0;
        const pz = e.z0 + e.dz * t - f.z0;
        const u = px * f.dx + pz * f.dz;
        if (u < 0 || u > f.span) continue;
        const side = px * f.rx + pz * f.rz;
        if (e.lanes.some((a) => f.lanes.some((b) => Math.abs(side - a - b) < 3))) hits += 2;
      }
      return hits;
    };
    const partner = new Map(); // edge -> half width of the widest roadway running the other way on top of it
    const between = new Map(); // edge -> how far right of it the nearest such roadway's line runs (negative: left)
    // (f's line, right of e: e's midpoint right of f's own, in f's frame turned the other way)
    const offsetOf = (e, f) => (e.x0 + e.dx * e.span / 2 - f.x0) * f.rx + (e.z0 + e.dz * e.span / 2 - f.z0) * f.rz;
    const near = (m, e, q) => {
      if (!m.has(e) || Math.abs(q) < Math.abs(m.get(e))) m.set(e, q);
    };
    const tested = new Set();
    for (const list of cells.values()) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const e = list[i];
          const f = list[j];
          if (e.dx * f.dx + e.dz * f.dz > -0.94) continue; // the other way, within 20°
          const key = Math.min(e.oneWay, f.oneWay) * 65536 + Math.max(e.oneWay, f.oneWay);
          if (tested.has(key)) continue;
          tested.add(key);
          if (Math.max(onTop(e, f), onTop(f, e)) < 6) continue;
          partner.set(e, Math.max(partner.get(e) || 0, f.half));
          partner.set(f, Math.max(partner.get(f) || 0, e.half));
          near(between, e, offsetOf(e, f));
          near(between, f, offsetOf(f, e));
        }
      }
    }
    // Each way keeps to the right of the line midway between the two from 1.8 m, as on a two-way street: from 1.8 m right
    // of its own line, the lanes of two roadways drawn 3-6 m apart ran up to a lane's width past the outer curbs
    for (const [e, other] of partner) {
      const mid = Math.min(0, between.get(e) / 2);
      e.lanes = e.cand.map((o) => o - e.cand[0] + 1.8 + mid).filter((o) => laneOpen(e.x0, e.z0, e.dx, e.dz, e.span, o));
      e.half += other;
      if (2 * e.half >= MAJOR_WIDTH) {
        e.axis = 'ave';
        e.major = true;
      }
      e.divided = true;
    }
    edges = edges.filter((e) => e.lanes.length);
  }
  // A mapped shared roadway can run off-centre relative to its two tracks. Centring its car lane on that line
  // put eastbound cars into the westbound trams at Rynek Jeżycki. Use an unambiguous parallel pair's right-hand
  // track, only when the lane overlaps the opposing track and the corrected lane remains clear inside the curbs.
  const streetTracks = [];
  (GEO.rail || []).forEach((r, chain) => {
    if (r.kind !== 'tram' || !r.street) return;
    for (let k = 2; k < r.pts.length; k += 2) {
      const ax = r.pts[k - 2], az = r.pts[k - 1], bx = r.pts[k], bz = r.pts[k + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len > 0) {
        streetTracks.push({ ax, az, bx, bz, len, ux: (bx - ax) / len, uz: (bz - az) / len, oneway: !!r.oneway, used: !!(r.routes && r.routes.length), chain });
      }
    }
  });
  function alignSharedTramLane(e) {
    if (!e.sharedTram || e.lanes.length !== 1) return;
    const offsets = [];
    let opposing = false;
    for (const fraction of [0.25, 0.5, 0.75]) {
      const x = e.x0 + e.dx * e.span * fraction, z = e.z0 + e.dz * e.span * fraction;
      const tracks = [];
      for (const t of streetTracks) {
        if (Math.abs(t.ux * e.dx + t.uz * e.dz) < 0.95) continue;
        const along = (x - t.ax) * t.ux + (z - t.az) * t.uz;
        if (along < 0 || along > t.len) continue;
        const lateral = (t.ax + t.ux * along - x) * e.rx + (t.az + t.uz * along - z) * e.rz;
        if (Math.abs(lateral) > e.half || tracks.some((o) => Math.abs(o - lateral) < 0.6)) continue;
        tracks.push(lateral);
      }
      tracks.sort((a, b) => a - b);
      if (tracks.length !== 2 || tracks[1] - tracks[0] < 1.8 || tracks[1] - tracks[0] > 6.5) return;
      if (Math.abs(e.lanes[0] - tracks[0]) < 2.4) opposing = true;
      offsets.push(tracks[1]);
    }
    if (!opposing || Math.max(...offsets) - Math.min(...offsets) > 0.75) return;
    offsets.sort((a, b) => a - b);
    const lane = offsets[1];
    if (Math.abs(lane) > e.half - LANE_CLEAR || !laneOpen(e.x0, e.z0, e.dx, e.dz, e.span, lane)) return;
    e.lanes[0] = lane;
  }
  for (const e of edges) alignSharedTramLane(e);
  // A strip can put its opposing track too close to the inner of two car lanes. Move that lane away only where a
  // one-way track runs alongside the whole edge and both car lanes still fit clear of each other and the curb.
  function clearOpposingStripTrack(e) {
    if (e.sharedTram || e.lanes.length !== 2) return;
    let trackRight = -Infinity;
    for (const fraction of [0.05, 0.275, 0.5, 0.725, 0.95]) {
      const x = e.x0 + e.dx * e.span * fraction, z = e.z0 + e.dz * e.span * fraction;
      let closest = -Infinity;
      for (const t of streetTracks) {
        if (!t.oneway || t.ux * e.dx + t.uz * e.dz > -0.95) continue;
        const along = (x - t.ax) * t.ux + (z - t.az) * t.uz;
        if (along < 0 || along > t.len) continue;
        const lateral = (t.ax + t.ux * along - x) * e.rx + (t.az + t.uz * along - z) * e.rz;
        if (lateral < e.lanes[0] && e.lanes[0] - lateral < 2.5) closest = Math.max(closest, lateral);
      }
      if (closest === -Infinity) return;
      trackRight = Math.max(trackRight, closest);
    }
    const lane = trackRight + 2.5;
    if (lane <= e.lanes[0] || e.lanes[1] - lane < 2.6 || lane > e.half - LANE_CLEAR ||
        !laneOpen(e.x0, e.z0, e.dx, e.dz, e.span, lane)) return;
    e.lanes[0] = lane;
  }
  for (const e of edges) clearOpposingStripTrack(e);
  // Edges no vehicle could both reach and leave (dead ends, and roads reached only from them) are dropped once the
  // moves are known (5.); know them already, so that no road keeps clear of a dead one merging with it or forking off it
  {
    const outsOf = new Map();
    for (const e of edges) {
      if (!outsOf.has(e.from)) outsOf.set(e.from, []);
      outsOf.get(e.from).push(e);
    }
    const live = largestComponent(edges, (e) => (outsOf.get(e.to) || []).filter((f) => f.to !== e.from && e.dx * f.dx + e.dz * f.dz >= -0.5));
    for (const e of edges) e.live = live.has(e);
  }
  const liveArm = (a) => !!((a.in && a.in.live) || (a.out && a.out.live));

  // The roads meeting at each node ("arms": one per direction a road leaves it in), from the edges into and out of it:
  // { ux, uz } (unit, away from the node), half (the widest roadway's half width), ave (a major road's), and its edge
  // `in` and edge `out`, if any. The two ways of a two-way street share an arm, and so do the two one-way roadways of a
  // divided road (within 20° of each other); a second road arriving or leaving within 20° of another (where streets
  // merge or fork) gets an arm of its own. With `only`, for just the nodes in that set.
  function computeArms(list, only = null) {
    for (const n of only || nodes) n.arms = [];
    const ends = new Map(); // node -> the edge ends there, in the order the edges come
    list.forEach((e, i) => {
      for (const [n, role, ux, uz] of [[e.from, 'out', e.dx, e.dz], [e.to, 'in', -e.dx, -e.dz]]) {
        if (only && !only.has(n)) continue;
        if (role === 'out') e.outArm = null;
        else e.inArm = null;
        if (!ends.has(n)) ends.set(n, []);
        ends.get(n).push({ e, role, ux, uz, order: 2 * i + (role === 'in' ? 1 : 0) });
      }
    });
    const armed = (q) => (q.role === 'out' ? q.e.outArm : q.e.inArm);
    for (const [n, at] of ends) {
      // arms in the order of their first edge end, each pointing along it
      const newArm = (q) => {
        const a = { ux: q.ux, uz: q.uz, half: 0, ave: false, in: null, out: null, order: q.order };
        n.arms.push(a);
        return a;
      };
      const join = (a, q) => {
        a[q.role] = q.e;
        if (q.role === 'out') q.e.outArm = a;
        else q.e.inArm = a;
        // as far out as its roadway reaches from the node: a port (2.) moves it off the node
        a.half = Math.max(a.half, q.e.half + Math.abs(q.role === 'out' ? q.e.offFrom : q.e.offTo));
        a.ave = a.ave || q.e.axis === 'ave';
        a.order = Math.min(a.order, q.order);
      };
      // both ways of a two-way street
      for (const q of at) {
        if (q.role !== 'out') continue;
        const r = at.find((p) => p.role === 'in' && p.e.from === q.e.to);
        if (!r) continue;
        const a = newArm(q.order < r.order ? q : r);
        join(a, q);
        join(a, r);
      }
      // one-way roadways within 20°, one each way: a divided road's, the best aligned first
      const pairs = [];
      for (const q of at) {
        if (q.role !== 'out' || armed(q)) continue;
        for (const r of at) {
          const d = q.ux * r.ux + q.uz * r.uz;
          if (r.role === 'in' && !armed(r) && d > 0.94) pairs.push([d, q, r]);
        }
      }
      pairs.sort((p, q) => q[0] - p[0]);
      for (const [, q, r] of pairs) {
        if (armed(q) || armed(r)) continue;
        const a = newArm(q.order < r.order ? q : r);
        join(a, q);
        join(a, r);
      }
      // and every other road alone
      for (const q of at) if (!armed(q)) join(newArm(q), q);
      n.arms.sort((a, b) => a.order - b.order);
      // an arm within 20° of an earlier one (where roads merge or fork) crosses the other roads as one with it (its
      // lead), as wide as the widest of them
      for (const a of n.arms) {
        a.lead = n.arms.find((b) => b.lead === b && b.ux * a.ux + b.uz * a.uz > 0.94) || a;
        a.lead.wide = Math.max(a.lead === a ? 0 : a.lead.wide, a.half);
      }
    }
  }
  computeArms(edges);
  // A centreline node where just one road goes on, bending less than 35°, is a shape node: no corner to stop at (nor a
  // fork: a road splitting in two live ones within 20°)
  const bends = (n) => {
    const leads = n.arms.filter((a) => a.lead === a);
    const forks = leads.some((l) => n.arms.filter((a) => a.lead === l && liveArm(a)).length > 1);
    return leads.length === 2 && leads[0].ux * leads[1].ux + leads[0].uz * leads[1].uz < -0.82 && !forks;
  };
  for (const n of nodes) if (!n.shape && bends(n)) n.shape = true;
  // Where two roads leave a node within 20° of each other (they merge or fork there), how far out every lane of one
  // first keeps 3 m (a car's width and some) from every lane of the other
  const lanesOut = (a, r, out) => {
    out.length = 0;
    for (const e of [a.in, a.out]) {
      if (!e || !e.live) continue;
      const t = e === a.out ? r : e.span - r; // r from its start leaving, r before its end arriving
      for (const o of e.lanes) out.push(e.x0 + e.dx * t + e.rx * o, e.z0 + e.dz * t + e.rz * o);
    }
    return out;
  };
  const lanesA = [];
  const lanesB = [];
  function apart(a, b) {
    for (let r = 2; r < 45; r++) {
      lanesOut(a, r, lanesA);
      lanesOut(b, r, lanesB);
      let near = Infinity;
      for (let i = 0; i < lanesA.length; i += 2) {
        for (let j = 0; j < lanesB.length; j += 2) near = Math.min(near, Math.hypot(lanesA[i] - lanesB[j], lanesA[i + 1] - lanesB[j + 1]));
      }
      if (near >= 3) return r;
    }
    return 45;
  }
  // How far before node n an edge arriving along `arm` stops: clear of every road crossing it (at whatever angle: its
  // curb corner reaches past the crossing road's far side by half its own width over the tangent) plus the crosswalk and
  // the stop-line setback behind it, and clear of the lanes of a road merging with it or forking off it
  const goesOn = (p, q) => p.ux * q.ux + p.uz * q.uz < 0 && Math.abs(p.ux * q.uz - p.uz * q.ux) < 0.26; // q within 15° of straight on from p
  // At a bend (shape node) the road goes on, so its edges end 1 m before it, unless its lane count changes there (OSM
  // splits a way where it does) and the lanes, centred on each roadway, shift sideways: then both edges end 3 m back per
  // metre of shift, up to SHIFT_BACK, so the cars change over along a gentle S-bend (~8° for a 1.8 m shift) rather than
  // a 2 m kink at ~40°
  const laneShift = (e, f) => {
    let worst = 0;
    for (const o of e.lanes) worst = Math.max(worst, Math.min(...f.lanes.map((p) => Math.abs(p - o))));
    for (const p of f.lanes) worst = Math.max(worst, Math.min(...e.lanes.map((o) => Math.abs(p - o))));
    return worst;
  };
  function bendBack(n, arm) {
    let shift = 0;
    for (const b of n.arms) {
      if (b === arm) continue;
      if (arm.in && b.out && b.out.to !== arm.in.from) shift = Math.max(shift, laneShift(arm.in, b.out));
      if (arm.out && b.in && b.in.from !== arm.out.to) shift = Math.max(shift, laneShift(b.in, arm.out));
    }
    return shift > 0.5 ? Math.min(SHIFT_BACK, 1 + 3 * shift) : 1;
  }
  function stopBack(n, arm) {
    if (n.shape) return bendBack(n, arm);
    const a = arm.lead;
    let ext = 0;
    let fork = 0;
    for (const b of n.arms) {
      if (b === arm) continue;
      if (b.lead === a) {
        if (liveArm(arm) && liveArm(b)) fork = Math.max(fork, apart(arm, b) + 1); // side by side rather than across
        continue;
      }
      if (b.lead !== b) continue; // crossing as one with its lead
      // the same road going on (into either of two roads forking there, or out of either of two merging)
      if (n.arms.some((p) => p.lead === a && n.arms.some((q) => q.lead === b && goesOn(p, q)))) continue;
      const cos = a.ux * b.ux + a.uz * b.uz;
      const sin = Math.abs(a.ux * b.uz - a.uz * b.ux);
      ext = Math.max(ext, (b.wide + a.wide * Math.abs(cos)) / sin);
    }
    return Math.max(ext > 0 ? Math.min(ext, 20) + CROSSWALK + STOP_SETBACK : 2, fork);
  }

  // Edges run between stop lines: clear of the roads crossing them and the crosswalk at both ends. On a short link
  // between acute corners, keeping at least 10 m (or half the link) to queue on, the stop lines first close up to their
  // zebras (setbackFrom/To: from the stop line to the CROSSWALK band, which road-paint.js, pedestrian-routes.js and
  // traffic.js put there), so the zebras stay by the junction; then both setbacks pull in together, zebras and all.
  function place(e) {
    let b0 = stopBack(e.from, e.outArm);
    let b1 = stopBack(e.to, e.inArm);
    let g0 = e.from.shape ? 0 : Math.min(STOP_SETBACK, b0);
    let g1 = e.to.shape ? 0 : Math.min(STOP_SETBACK, b1);
    const keep = Math.min(10, e.span * 0.5);
    const short = Math.min(keep - (e.span - b0 - b1), g0 + g1);
    if (short > 0) {
      const k = 1 - short / (g0 + g1);
      b0 -= g0 * (1 - k);
      b1 -= g1 * (1 - k);
      g0 *= k;
      g1 *= k;
    }
    e.setbackFrom = g0;
    e.setbackTo = g1;
    e.squeezed = false;
    if (e.span - b0 - b1 < keep - 1e-9) {
      const k = (e.span - keep) / (b0 + b1);
      b0 *= k;
      b1 *= k;
      e.squeezed = !e.to.shape; // its stop line closer to the roads crossing ahead than they need (see the end of 4.)
    }
    e.sx = e.x0 + e.dx * b0;
    e.sz = e.z0 + e.dz * b0;
    e.len = e.span - b0 - b1;
  }
  for (const e of edges) place(e);
  const moved = new Set();
  function clearOpposingTracks() {
    // A lane can still sit over the track used by oncoming trams after the two corrections above: the nominal TRAM_W
    // strip is wider than a real single-track formation, a one-way street can carry both tracks down its middle, and
    // the OSM line can run off-centre from the real pair. Resolve the lanes against the mapped street tracks instead.
    // On right-hand running the left track of a parallel pair is the oncoming one; a one-way piece pointing against the
    // edge is oncoming, and a two-way piece with no partner can be. Move all lanes of an edge together (their spacing
    // stays) by the least amount that clears every such track over its close run, on the car part of the carriageway
    // and with laneOpen passing; strip roads must not leave a lane on a same-direction track.
    // Long runs (10 m or more) keep the base pass: place the stop lines again afterwards for moved edges at bends and
    // their neighbours, since the move changes the bend setbacks. A move that would make a straight connector steeper
    // than the base's (a bend at both ends with a > 2 m shift) is not applied there (Głogowska 4257).
    // Short stubs (5-10 m, the audit's own minimum) get a second look only when the edge has no long run. They must
    // clear 0.6 m more than the audit and move at least 0.5 m; both keep a move from merely re-placing a neighbour's
    // stop lines and turning a 5 m stub into a steeper connector (Głogowska at -1604, 659). Their own stop lines stay
    // put. Most short stubs still have no lateral room between the track and the curb and stay with the proxies.
    const OPPOSING_CLEAR = 2.3; // car half 0.92 + tram half 1.2 + 0.2 margin (tools/audit-tram-opposing-lanes.mjs)
    const OPPOSING_RUN = 10; // the base pass: a lane this close for 10 m or more moves the whole edge
    const OPPOSING_STUB = 5; // ...and this pass covers the audit's 5 m stubs too
    const OPPOSING_MARGIN = 0.6; // target clearance beyond the audit, for a non-shared stub move
    const TRACK_CELL = 32;
    const trackGrid = new Map();
    const trackKey = (ix, iz) => (ix + 4096) * 8192 + iz + 4096;
    for (let i = 0; i < streetTracks.length; i++) {
      const t = streetTracks[i];
      const reach = OPPOSING_CLEAR + 2;
      for (let ix = Math.floor((Math.min(t.ax, t.bx) - reach) / TRACK_CELL); ix <= Math.floor((Math.max(t.ax, t.bx) + reach) / TRACK_CELL); ix++) {
        for (let iz = Math.floor((Math.min(t.az, t.bz) - reach) / TRACK_CELL); iz <= Math.floor((Math.max(t.az, t.bz) + reach) / TRACK_CELL); iz++) {
          const k = trackKey(ix, iz);
          const list = trackGrid.get(k);
          if (list) list.push(i);
          else trackGrid.set(k, [i]);
        }
      }
    }
    // The street-track pieces within reach of an edge (a lane can lie half a carriageway out)
    function tracksNear(e) {
      const ids = new Set();
      const reach = e.half + OPPOSING_CLEAR + 1;
      for (let s = 0; s <= e.len + 8; s += 8) {
        const x = e.sx + e.dx * s;
        const z = e.sz + e.dz * s;
        for (let ix = Math.floor((x - reach) / TRACK_CELL); ix <= Math.floor((x + reach) / TRACK_CELL); ix++) {
          for (let iz = Math.floor((z - reach) / TRACK_CELL); iz <= Math.floor((z + reach) / TRACK_CELL); iz++) {
            const list = trackGrid.get(trackKey(ix, iz));
            if (list) for (const i of list) ids.add(i);
          }
        }
      }
      return [...ids];
    }
    // The used street-track pieces within reach of one station of an edge, one per chain (the nearest parallel piece)
    function stationTracks(e, x, z, ids) {
      const nearby = new Map();
      for (const i of ids) {
        const t = streetTracks[i];
        if (!t.used) continue;
        const along = (x - t.ax) * t.ux + (z - t.az) * t.uz;
        if (along < 0 || along > t.len) continue;
        const lat = (t.ax + t.ux * along - x) * e.rx + (t.az + t.uz * along - z) * e.rz;
        const dot = t.ux * e.dx + t.uz * e.dz;
        if (Math.abs(dot) < 0.95 || Math.abs(lat) > e.half + OPPOSING_CLEAR) continue;
        const q = nearby.get(t.chain);
        if (!q || Math.abs(lat) < Math.abs(q.lat)) nearby.set(t.chain, { chain: t.chain, lat, dot, oneway: t.oneway });
      }
      return [...nearby.values()];
    }
    // Contiguous runs (sampled at 1 m) where a lane is under OPPOSING_CLEAR from an oncoming track
    function opposingRuns(e, lanes, ids, all = false, minimum = OPPOSING_RUN) {
      const runs = [];
      const active = new Map();
      for (let s = 0; s <= e.len; s += 1) {
        const x = e.sx + e.dx * s;
        const z = e.sz + e.dz * s;
        const tracks = stationTracks(e, x, z, ids);
        for (const t of tracks) {
          const partners = tracks.filter((q) => q !== t && Math.abs(q.lat - t.lat) >= 1.8 && Math.abs(q.lat - t.lat) <= 6.5);
          t.opposing = all || (partners.length === 1 ? partners[0].lat > t.lat
            : partners.length === 0 && (!t.oneway || t.dot < -0.95));
        }
        for (const t of tracks) {
          if (!t.opposing) continue;
          for (let i = 0; i < lanes.length; i++) {
            if (Math.abs(t.lat - lanes[i]) >= OPPOSING_CLEAR) continue;
            const key = i * 100000 + t.chain;
            let r = active.get(key);
            if (r && s - r.s1 > 2) {
              runs.push(r);
              r = null;
            }
            if (!r) {
              r = { lane: i, chain: t.chain, s0: s, s1: s, latMin: t.lat, latMax: t.lat };
              active.set(key, r);
            }
            r.s1 = s;
            r.latMin = Math.min(r.latMin, t.lat);
            r.latMax = Math.max(r.latMax, t.lat);
          }
        }
        for (const [key, r] of active) {
          if (s - r.s1 > 2) {
            runs.push(r);
            active.delete(key);
          }
        }
      }
      for (const r of active.values()) runs.push(r);
      return runs.filter((r) => r.s1 - r.s0 >= minimum);
    }
    // The audit samples the tram centreline, not the lane, so a tram curving across a junction stub shows up as a
    // close run the parallel test above cannot see. Walk the used track chains near the edge the same way and return
    // each lane's contiguous runs (in track metres) where the track is under OPPOSING_CLEAR. Use every piece of a
    // chain the grid found near the edge: a long curving chain crosses the edge on pieces beyond the sampled cells.
    const chainTracks = new Map();
    for (const t of streetTracks) {
      if (!t.used) continue;
      const list = chainTracks.get(t.chain);
      if (list) list.push(t);
      else chainTracks.set(t.chain, [t]);
    }
    // The lateral shifts (all lanes together) that clear every close run and stay on the car carriageway.
    function laneShiftChoices(e, close, margin) {
      const carHalf = e.half - (e.strip ? TRAM_W / 2 : 0);
      const center = e.lanes.reduce((a, b) => a + b, 0) / e.lanes.length;
      const low = center - carHalf + LANE_CLEAR;
      const high = center + carHalf - LANE_CLEAR;
      let parts = [[low - Math.min(...e.lanes), high - Math.max(...e.lanes)]];
      for (const r of close) {
        const lane = e.lanes[r.lane];
        const left = r.latMin - OPPOSING_CLEAR - margin - lane; // with all lanes moved left of this track
        const right = r.latMax + OPPOSING_CLEAR + margin - lane; // ...or all of them right of it
        const next = [];
        for (const [p, q] of parts) {
          if (p <= left) next.push([p, Math.min(q, left)]);
          if (q >= right) next.push([Math.max(p, right), q]);
        }
        parts = next.filter(([p, q]) => p <= q + 1e-6);
        if (!parts.length) break;
      }
      const choices = [];
      for (const [p, q] of parts) {
        if (p <= 0 && 0 <= q) choices.push(0);
        choices.push(p, q);
      }
      choices.sort((p, q) => Math.abs(p) - Math.abs(q));
      return { low, high, choices };
    }
    function crossingRuns(e, lanes, ids, all = false) {
      const runs = [];
      const chains = new Set(ids.map((i) => streetTracks[i].chain));
      // The piece endpoints projected into the edge's along/across frame. A piece's samples all lie between them, so a
      // piece whose span misses the edge band, or whose across span cannot reach any lane, can be skipped: it can
      // neither start nor keep a run, and it closes the runs active when it starts. In the 2026-11-11 headless build
      // the base pass asked every chain piece of a street for every one of its edges and shift candidates; most pieces
      // run hundreds of metres past the edge (crossingRuns 218 ms self).
      const ex = e.sx, ez = e.sz, edx = e.dx, edz = e.dz, elen = e.len;
      const erx = e.rx, erz = e.rz;
      const C = OPPOSING_CLEAR;
      for (const chain of chains) {
        const pieces = chainTracks.get(chain);
        if (!pieces) continue;
        const active = new Map(); // lane -> its run along the chain
        const closeActive = () => {
          for (let i = 0; i < lanes.length; i++) {
            const r = active.get(i);
            if (r) {
              runs.push(r);
              active.delete(i);
            }
          }
        };
        let s = 0;
        for (const t of pieces) {
          const oncoming = all || t.ux * e.dx + t.uz * e.dz < 0.5;
          const bx = t.ax + t.ux * t.len;
          const bz = t.az + t.uz * t.len;
          const along0 = (t.ax - ex) * edx + (t.az - ez) * edz;
          const along1 = (bx - ex) * edx + (bz - ez) * edz;
          const lat0 = (t.ax - ex) * erx + (t.az - ez) * erz;
          const lat1 = (bx - ex) * erx + (bz - ez) * erz;
          const alongMin = Math.min(along0, along1), alongMax = Math.max(along0, along1);
          const latMin = Math.min(lat0, lat1), latMax = Math.max(lat0, lat1);
          let nearLane = false;
          for (let i = 0; i < lanes.length; i++) {
            if (latMax > lanes[i] - C && latMin < lanes[i] + C) { nearLane = true; break; }
          }
          if (!oncoming || alongMax < 0 || alongMin > elen || !nearLane) {
            // every sample is out of band or outside every lane's clearance: the first sample would close every run
            if (active.size) closeActive();
            s += t.len;
            continue;
          }
          for (let d = 0; d <= t.len; d += 1) {
            const x = t.ax + t.ux * d;
            const z = t.az + t.uz * d;
            const along = (x - ex) * edx + (z - ez) * edz;
            const lat = (x - ex) * erx + (z - ez) * erz;
            // the three sample-wide terms do not vary by lane (crossingRuns is called for every shift candidate)
            const inBand = along >= 0 && along <= elen;
            for (let i = 0; i < lanes.length; i++) {
              const close = inBand && Math.abs(lat - lanes[i]) < C;
              if (close) {
                let r = active.get(i);
                if (!r) {
                  r = { lane: i, chain, s0: s + d, s1: s + d, latMin: lat, latMax: lat };
                  active.set(i, r);
                }
                r.s1 = s + d;
                r.latMin = Math.min(r.latMin, lat);
                r.latMax = Math.max(r.latMax, lat);
              } else if (active.has(i)) {
                runs.push(active.get(i));
                active.delete(i);
              }
            }
          }
          s += t.len;
        }
        for (const r of active.values()) runs.push(r);
      }
      return runs;
    }
    const trackIds = new Map();
    for (const e of edges) {
      if (!e.lanes.length || e.len < OPPOSING_STUB) continue;
      const ids = tracksNear(e);
      trackIds.set(e, ids);
      if (!ids.length) continue;
      let close = opposingRuns(e, e.lanes, ids);
      let minimum = OPPOSING_RUN;
      let margin = 0;
      if (!close.length) {
        close = opposingRuns(e, e.lanes, ids, false, OPPOSING_STUB);
        minimum = OPPOSING_STUB;
        margin = e.sharedTram ? 0 : OPPOSING_MARGIN;
      }
      if (!close.length) continue;
      // The lane body must stay on the car part of the carriageway: a tram strip is not road for cars.
      const { low, high, choices } = laneShiftChoices(e, close, margin);
      // A two-way link's directed edge keeps its lanes on its own side of the centreline; a one-way edge may use both.
      const rightSide = e.lanes.every((o) => o >= -1e-6);
      const leftSide = e.lanes.every((o) => o <= 1e-6);
      for (const delta of choices) {
        // A stub move under 0.5 m only re-places its neighbours' stop lines; it cannot fix a body overlap.
        if (Math.abs(delta) < 0.01 || (minimum === OPPOSING_STUB && Math.abs(delta) < 0.5)) continue;
        // A large shift on an edge that bends at both ends cannot be absorbed by both setbacks: its straight
        // connector gets steeper (Głogowska 4257, 22.4° against 19.3° at the base). Leave that lane as it is.
        if (e.from.shape && e.to.shape && Math.abs(delta) > 2) continue;
        const lanes = e.lanes.map((o) => o + delta);
        if ((rightSide && lanes.some((o) => o < -1e-6)) || (leftSide && lanes.some((o) => o > 1e-6))) continue;
        if (lanes.some((o) => o < low - 1e-6 || o > high + 1e-6)) continue;
        if (!lanes.every((o) => laneOpen(e.x0, e.z0, e.dx, e.dz, e.span, o))) continue;
        if (opposingRuns(e, lanes, ids, false, minimum).length) continue;
        // A strip road has its track on its own formation; do not leave a lane on or beside another track there. The
        // same-direction track of a two-way pair is the exception: a lane moved over it is a shared lane with trams
        // running its way, not an oncoming body. That clears Strzelecka 5035 (13 m) and Wierzbięcice 8549 (71 m),
        // whose 3.3-9.8 m carriageways leave no 4.6 m car + oncoming tram band between the pair. A centre-running pair
        // keeps both tracks off the lane as before.
        if (!e.sharedTram && !e.strip && opposingRuns(e, lanes, ids, true, minimum).length) continue;
        e.lanes = lanes;
        // A stub keeps its placed stop lines: re-placing its bend neighbours turned a 9 m move into new steep
        // straight connectors without changing the cleared run.
        if (minimum !== OPPOSING_STUB) moved.add(e);
        break;
      }
    }
    // A tram curving across a junction stub or a track pair that shifts across the lane leaves a close run the
    // parallel pass cannot see. Move all lanes of such a non-shared edge only when they can leave every used track
    // clear (the audit's own 2.3 m) on the car part of the carriageway. A 0.5 m minimum keeps a move from only
    // re-placing a neighbour's stop lines; these stubs keep their own stop lines, as in the short-stub pass above.
    // Shared tram carriageways are left alone: their lane is the trams' own formation (Rynek Jeżycki).
    for (const e of edges) {
      if (e.sharedTram || !e.lanes.length || e.len < OPPOSING_STUB) continue;
      const ids = trackIds.get(e) || tracksNear(e);
      trackIds.set(e, ids);
      if (!ids.length) continue;
      const close = crossingRuns(e, e.lanes, ids);
      if (!close.some((r) => r.s1 - r.s0 >= OPPOSING_STUB)) continue;
      const { low, high, choices } = laneShiftChoices(e, close, 0);
      const rightSide = e.lanes.every((o) => o >= -1e-6);
      const leftSide = e.lanes.every((o) => o <= 1e-6);
      for (const delta of choices) {
        if (Math.abs(delta) < 0.5) continue;
        const lanes = e.lanes.map((o) => o + delta);
        if ((rightSide && lanes.some((o) => o < -1e-6)) || (leftSide && lanes.some((o) => o > 1e-6))) continue;
        if (lanes.some((o) => o < low - 1e-6 || o > high + 1e-6)) continue;
        if (!lanes.every((o) => laneOpen(e.x0, e.z0, e.dx, e.dz, e.span, o))) continue;
        if (crossingRuns(e, lanes, ids, true).length) continue;
        e.lanes = lanes;
        break;
      }
    }

    // A constant lane offset is the wrong shape for a track that drifts across the lane or for a close run whose edge
    // starts at a bend: the lane has to move for part of the corridor and come back, and it must join the next edge
    // across the bend station without a step. The station profile is that curve: d(s) piecewise linear, zero at real
    // junctions (so connectors and stop lines keep their offsets), shared at bend stations with the neighbouring edge
    // of the same street. Solve it only where a 5 m close run exists, and only where every moving lane stays on the car
    // carriageway and does not come closer to a same-direction track than it already is. A shared tram carriageway may
    // move too, except around Rynek Jeżycki, where every move traded clearance for a deadlock.
    const PROFILE_SLOPE = 0.15; // metres sideways per metre along, 8.5°; a lane change a driver can hold
    const PROFILE_CLEAR = OPPOSING_CLEAR;
    const PROFILE_CURB = 0.95; // a profile may use the last 0.25 m up to the curb: the car body is 0.92 m half wide
    const PROFILE_END = 0; // real junction ends keep their base offsets, so stop lines and connectors do not move
    const profileMove = (parts, a, b) => {
      const out = [];
      for (const [p, q] of parts) {
        if (q <= a || p >= b) out.push([p, q]);
        else {
          if (p < a) out.push([p, a]);
          if (q > b) out.push([b, q]);
        }
      }
      return out;
    };
    const profileMerge = (list) => {
      list.sort((a, b) => a[0] - b[0]);
      const out = [];
      for (const [p, q] of list) {
        const last = out[out.length - 1];
        if (last && p <= last[1] + 0.02) last[1] = Math.max(last[1], q);
        else out.push([p, q]);
      }
      return out;
    };
    // The bend-station chain through the edge: forward direction across shape nodes. Real junctions end it. Lane arrays
    // may differ from one edge to the next (a shared lane widening at a stop); the shift is relative to each edge's own
    // offsets, and the lane-to-lane connector at the bend joins the two shifted lanes.
    const nearJezyce = (e) => Math.hypot(e.sx + 2050, e.sz + 450) < 150;
    function bendChain(edge) {
      const list = [edge];
      let e = edge;
      while (e.to.shape) {
        const next = edges.find((q) => q !== e && q.from === e.to && q.dx * e.dx + q.dz * e.dz > 0.94);
        if (!next || list.includes(next) || nearJezyce(next)) break;
        list.push(next);
        e = next;
      }
      e = edge;
      while (e.from.shape) {
        const prev = edges.find((q) => q !== e && q.to === e.from && q.dx * e.dx + q.dz * e.dz > 0.94);
        if (!prev || list.includes(prev) || nearJezyce(prev)) break;
        list.unshift(prev);
        e = prev;
      }
      return list;
    }
    // The nearest piece of one chain at a road station, whether it runs along the edge or across it
    function chainLat(e, x, z, chain) {
      let best = null;
      for (const t of chainTracks.get(chain) || []) {
        const along = (x - t.ax) * t.ux + (z - t.az) * t.uz;
        if (along < 0 || along > t.len) continue;
        const lat = (t.ax + t.ux * along - x) * e.rx + (t.az + t.uz * along - z) * e.rz;
        if (Math.abs(lat) > e.half + OPPOSING_CLEAR) continue;
        if (best === null || Math.abs(lat) < Math.abs(best)) best = lat;
      }
      return best;
    }
    function profileParts(e, s, targets, ids) {
      const carHalf = e.half - (e.strip ? TRAM_W / 2 : 0);
      const center = e.lanes.reduce((a, b) => a + b, 0) / e.lanes.length;
      const low = center - carHalf + PROFILE_CURB;
      const high = center + carHalf - PROFILE_CURB;
      let parts = [[low - Math.min(...e.lanes), high - Math.max(...e.lanes)]];
      const targetChains = new Set();
      for (const chains of targets.values()) for (const chain of chains) targetChains.add(chain);
      const x = e.sx + e.dx * s;
      const z = e.sz + e.dz * s;
      const tracks = stationTracks(e, x, z, ids);
      for (const t of tracks) {
        const partners = tracks.filter((q) => q !== t && Math.abs(q.lat - t.lat) >= 1.8 && Math.abs(q.lat - t.lat) <= 6.5);
        t.opposing = partners.length === 1 ? partners[0].lat > t.lat
          : partners.length === 0 && (!t.oneway || t.dot < -0.95);
      }
      // The audit's own tracks (the run chains) must clear where they were close, including a piece crossing the edge.
      for (const [lane, chains] of targets) {
        for (const chain of chains) {
          const lat = chainLat(e, x, z, chain);
          if (lat === null) continue;
          parts = profileMove(parts, lat - e.lanes[lane] - PROFILE_CLEAR, lat - e.lanes[lane] + PROFILE_CLEAR);
        }
      }
      // Move no lane towards a track running with it. A lane already inside the 2.3 m band may stay at its present
      // distance (many narrow strip roads have no other place for it), but it may not get closer. A shared tram lane is
      // the trams' own formation: there is no separate same-direction track to keep off.
      if (!e.sharedTram) {
        for (const t of tracks) {
          if (t.opposing || targetChains.has(t.chain)) continue;
          for (const lane of e.lanes) {
            const gap = Math.abs(t.lat - lane);
            if (gap >= OPPOSING_CLEAR) continue;
            const keep = Math.min(OPPOSING_CLEAR, gap);
            parts = profileMove(parts, t.lat - lane - keep, t.lat - lane + keep);
          }
        }
      }
      // A two-way link's directed edge keeps its lanes on its own side of the centreline; a one-way edge may use both.
      if (e.lanes.every((o) => o >= -1e-6)) parts = parts.filter(([p, q]) => q >= -1e-6);
      if (e.lanes.every((o) => o <= 1e-6)) parts = parts.filter(([p, q]) => p <= 1e-6);
      return profileMerge(parts.filter(([p, q]) => p <= q + 1e-6));
    }
    function laneOpenShift(e, o, shift) {
      const clear = Math.min(CHORD_END, e.span / 2);
      const start = (e.sx - e.x0) * e.dx + (e.sz - e.z0) * e.dz;
      for (let t = clear; t <= e.span - clear + 1e-6; t += 2.5) {
        const off = o + shift(t - start);
        if (blockedOnStreet(e.x0 + e.dx * t - e.dz * off, e.z0 + e.dz * t + e.dx * off, PROFILE_CURB)) return false;
      }
      return true;
    }
    function tryProfile(edge, targets, idsByEdge) {
      const chain = bendChain(edge);
      const samples = []; // { e, s, parts }
      for (const e of chain) {
        const ids = idsByEdge.get(e) || tracksNear(e);
        idsByEdge.set(e, ids);
        const n = Math.max(1, Math.ceil(e.len));
        for (let k = 0; k <= n; k++) {
          const s = Math.min(e.len, (e.len * k) / n);
          samples.push({ e, s, parts: profileParts(e, s, targets.get(e) || new Map(), ids) });
        }
      }
      // The corridor ends at real junctions with δ = 0, so the connectors and stop lines there keep their offsets.
      const clampEnd = (q) => q.map(([p, r]) => [Math.max(p, -PROFILE_END), Math.min(r, PROFILE_END)])
        .filter(([p, r]) => p <= r + 1e-6);
      samples[0].parts = clampEnd(samples[0].parts);
      samples[samples.length - 1].parts = clampEnd(samples[samples.length - 1].parts);
      if (!samples[0].parts.length || !samples[samples.length - 1].parts.length) return null;
      // Forward reachable shifts, then backward ones that can still reach the far end of the corridor.
      const forward = new Array(samples.length);
      forward[0] = samples[0].parts;
      for (let k = 1; k < samples.length; k++) {
        const dt = samples[k].s === 0 ? samples[k - 1].e.len - samples[k - 1].s : samples[k].s - samples[k - 1].s;
        const room = PROFILE_SLOPE * Math.max(0.05, dt);
        const grown = forward[k - 1].map(([p, q]) => [p - room, q + room]);
        const next = [];
        for (const [p, q] of grown) for (const [a, b] of samples[k].parts) {
          const lo = Math.max(p, a);
          const hi = Math.min(q, b);
          if (lo <= hi + 1e-6) next.push([lo, hi]);
        }
        forward[k] = profileMerge(next);
        if (!forward[k].length) return null;
      }
      const back = new Array(samples.length);
      back[back.length - 1] = samples[samples.length - 1].parts;
      for (let k = samples.length - 2; k >= 0; k--) {
        const dt = samples[k + 1].s === 0 ? samples[k].e.len - samples[k].s : samples[k + 1].s - samples[k].s;
        const room = PROFILE_SLOPE * Math.max(0.05, dt);
        const grown = back[k + 1].map(([p, q]) => [p - room, q + room]);
        const next = [];
        for (const [p, q] of grown) for (const [a, b] of samples[k].parts) {
          const lo = Math.max(p, a);
          const hi = Math.min(q, b);
          if (lo <= hi + 1e-6) next.push([lo, hi]);
        }
        back[k] = profileMerge(next);
        if (!back[k].length) return null;
      }
      // Walk the corridor choosing the smallest shift that still leaves a way back to the far end.
      const shifts = new Array(samples.length);
      let first = null, firstAbs = Infinity;
      for (const [p, q] of back[0]) {
        const near = Math.min(q, Math.max(p, 0));
        if (Math.abs(near) < firstAbs) {
          firstAbs = Math.abs(near);
          first = near;
        }
      }
      if (first === null) return null;
      shifts[0] = first;
      for (let k = 1; k < samples.length; k++) {
        const dt = samples[k].s === 0 ? samples[k - 1].e.len - samples[k - 1].s : samples[k].s - samples[k - 1].s;
        const room = PROFILE_SLOPE * Math.max(0.05, dt);
        const lo = shifts[k - 1] - room, hi = shifts[k - 1] + room;
        let best = null, bestAbs = Infinity;
        for (const [p, q] of back[k]) {
          const a = Math.max(p, lo), b = Math.min(q, hi);
          if (a > b) continue;
          const near = Math.min(b, Math.max(a, 0));
          if (Math.abs(near) < bestAbs) {
            bestAbs = Math.abs(near);
            best = near;
          }
        }
        if (best === null) return null;
        shifts[k] = best;
      }
      // Feed the shift back through the sample chain: reject a move that runs into furniture or a curb.
      const byEdge = new Map();
      for (let k = 0; k < samples.length; k++) {
        const { e, s } = samples[k];
        if (!byEdge.has(e)) byEdge.set(e, []);
        byEdge.get(e).push({ s, d: shifts[k] });
      }
      for (const [e, list] of byEdge) {
        const shift = (s) => {
          if (s <= list[0].s) return list[0].d;
          for (let k = 1; k < list.length; k++) {
            if (s > list[k].s) continue;
            const run = list[k].s - list[k - 1].s;
            return run > 1e-9 ? list[k - 1].d + (list[k].d - list[k - 1].d) * (s - list[k - 1].s) / run : list[k].d;
          }
          return list[list.length - 1].d;
        };
        if (list.every((q) => Math.abs(q.d) < 0.3)) continue;
        for (let i = 0; i < e.lanes.length; i++) {
          if (!laneOpenShift(e, e.lanes[i], shift)) return null;
        }
      }
      // A shift under 0.3 m changes the paint and traffic without buying clearance; leave the whole attempt out.
      let moved = false;
      for (const [, list] of byEdge) if (list.some((q) => Math.abs(q.d) >= 0.3)) moved = true;
      if (!moved) return null;
      for (const [e, list] of byEdge) {
        if (list.every((q) => Math.abs(q.d) < 1e-4)) continue;
        e.laneShift = list.map(({ s, d }) => ({ s, d: Math.abs(d) < 1e-4 ? 0 : d }));
      }
      return byEdge;
    }
    // Which lanes and track chains the audit would still report on each edge
    const targetsByEdge = new Map();
    for (const e of edges) {
      // The Rynek Jeżycki stubs stay alone: every move there traded clearance for a deadlock (2026-11-05).
      if (!e.lanes.length || e.len < OPPOSING_STUB || nearJezyce(e)) continue;
      const ids = trackIds.get(e);
      if (!ids || !ids.length) continue;
      const runs = opposingRuns(e, e.lanes, ids, false, OPPOSING_STUB);
      for (const r of runs) {
        if (!targetsByEdge.has(e)) targetsByEdge.set(e, new Map());
        const t = targetsByEdge.get(e);
        if (!t.has(r.lane)) t.set(r.lane, new Set());
        t.get(r.lane).add(r.chain);
      }
      for (const r of crossingRuns(e, e.lanes, ids)) {
        if (r.s1 - r.s0 < OPPOSING_STUB) continue;
        if (!targetsByEdge.has(e)) targetsByEdge.set(e, new Map());
        const t = targetsByEdge.get(e);
        if (!t.has(r.lane)) t.set(r.lane, new Set());
        t.get(r.lane).add(r.chain);
      }
    }
    const idsByEdge = new Map(trackIds);
    const profiled = new Set();
    for (const [e, targets] of targetsByEdge) {
      if (profiled.has(e)) continue;
      for (const q of bendChain(e)) profiled.add(q);
      tryProfile(e, targetsByEdge, idsByEdge);
    }
  }
  clearOpposingTracks();
  // The lane moves change the bend shifts and stop-line setbacks, so place the moved edges and their neighbours again
  // from the new offsets. Re-placing the whole graph would move unrelated stop lines and change distant traffic.
  if (moved.size) {
    const redo = new Set();
    for (const e of moved) {
      if (e.from.shape) {
        redo.add(e);
        for (const q of edges) if (q.from === e.from || q.to === e.from) redo.add(q);
      }
      if (e.to.shape) {
        redo.add(e);
        for (const q of edges) if (q.from === e.to || q.to === e.to) redo.add(q);
      }
    }
    for (const e of redo) place(e);
  }

  const placed = edges; // (see 5.)
  const created = edges.length;
  edges = edges.filter((e) => e.len > 4);

  // Paint describes the physical streets, including dead ends and roads AI traffic cannot circulate through.
  // Snapshot their geometry before routing moves stop lines, drops edges and renumbers the surviving junctions.
  // (`signal` is filled in at 6.)
  const paintNodes = new Map(nodes.map((n, id) => [n, { id, x: n.x, z: n.z, shape: n.shape, signal: false }]));
  const paintEdges = edges.map(({ from, to, axis, x0, z0, sx, sz, dx, dz, rx, rz, span, len, setbackFrom, setbackTo, half, lanes,
    limit, cand, busVector, busWay, laneShift }) => ({
    from: paintNodes.get(from), to: paintNodes.get(to), axis, x0, z0, sx, sz, dx, dz, rx, rz, span, len, setbackFrom,
    setbackTo, half, lanes, limit, busWay, laneShift, busLanes: busLaneIndexes(busVector, cand, lanes)
  }));
  const paintOf = new Map(edges.map((e, i) => [e, paintEdges[i]]));

  // 4. Movements at each intersection (no U-turns) and the lane each lane leads to, along obstacle-free curves:
  //    straight on, lane i keeps to lane i + k ahead, k chosen to use as many lanes there as possible with the least
  //    sideways shift; turns go from the lane nearest the turn into the lane nearest it. Lanes left with no way on
  //    (where the road ends or narrows) turn alongside the turn lane, or merge. Across the road, lanes always run
  //    left turns, straight on, right turns, into lanes in the same order, so no two paths from one approach cross.
  const lateral = (e, i) => e.x0 * e.rx + e.z0 * e.rz + e.lanes[i];
  const ORDER = { L: 0, S: 1, R: 2 };
  const pathClearPt = { x: 0, z: 0, dx: 0, dz: 0 };
  function pathClear(e, i, f, j) {
    const c = makeCurve(e, i, f, j, false);
    for (let k = 1; k < 10; k++) {
      curvePoint(c, c.len * k / 10, pathClearPt, false);
      if (blockedOnStreet(pathClearPt.x, pathClearPt.z, 0.8, 0.1)) return false;
    }
    return true;
  }
  function inOrder(e, m, i, j) {
    for (const o of e.moves) {
      for (let k = 0; k < e.lanes.length; k++) {
        if (k === i || o.out[k] < 0) continue;
        // o from k is right of m from i: by its kind of turn, then (two of a kind, where a road forks) by how far right
        // it bends
        const right = ORDER[o.turn] - ORDER[m.turn] || (o === m ? o.out[k] - j : Math.sign(o.cross - m.cross));
        if (k < i ? right > 0 : right < 0) return false;
      }
    }
    return true;
  }
  function nearestLane(e, i, f) {
    let j = 0;
    for (let k = 1; k < f.lanes.length; k++) {
      if (Math.abs(lateral(f, k) - lateral(e, i)) < Math.abs(lateral(f, j) - lateral(e, i))) j = k;
    }
    return j;
  }
  // Let lane i of e make move m into lane j of its edge (clamped to the lanes there), if the way is clear
  function link(e, m, i, j) {
    j = Math.max(0, Math.min(m.to.lanes.length - 1, j));
    if (m.out[i] < 0 && inOrder(e, m, i, j) && pathClear(e, i, m.to, j)) m.out[i] = j;
    return m.out[i] >= 0;
  }
  function serveEveryLane(e) {
    const n = e.lanes.length;
    for (let i = 0; i < n; i++) {
      if (e.moves.some((m) => m.out[i] >= 0)) continue;
      const turnLane = (m, k) => link(e, m, i, m.turn === 'L' ? k : m.to.lanes.length - 1 - k);
      const side = (m) => (m.turn === 'L' ? i : n - 1 - i); // lanes between i and the turn's side of the road
      e.moves.some((m) => m.turn !== 'S' && side(m) <= (n - 1) / 2 && turnLane(m, side(m))) ||
        e.moves.some((m) => m.turn === 'S' && link(e, m, i, nearestLane(e, i, m.to))) ||
        e.moves.some((m) => m.turn !== 'S' && turnLane(m, side(m))) ||
        e.moves.some((m) => m.to.lanes.some((_, j) => link(e, m, i, j)));
    }
    e.moves = e.moves.filter((m) => m.out.some((j) => j >= 0));
  }
  for (const e of edges) e.from.out.push(e);
  for (const e of edges) {
    const n = e.lanes.length;
    for (const f of e.to.out) {
      if (f.to === e.from || e.dx * f.dx + e.dz * f.dz < -0.5) continue;
      const cross = e.dx * f.dz - e.dz * f.dx;
      e.moves.push({ to: f, turn: cross > 0.5 ? 'R' : cross < -0.5 ? 'L' : 'S', cross, out: new Array(n).fill(-1) });
    }
    // the straightest first: where a road forks, the branch going most nearly straight on keeps most of its lanes
    const ahead = (m) => e.dx * m.to.dx + e.dz * m.to.dz;
    for (const m of e.moves.slice().sort((p, q) => ahead(q) - ahead(p))) {
      const f = m.to;
      if (m.turn === 'L') link(e, m, 0, 0);
      else if (m.turn === 'R') link(e, m, n - 1, f.lanes.length - 1);
      else {
        let best = 0;
        let bestScore = -Infinity;
        for (let k = 1 - n; k < f.lanes.length; k++) {
          const used = new Set();
          let score = 0;
          for (let i = 0; i < n; i++) {
            const j = Math.max(0, Math.min(f.lanes.length - 1, i + k));
            used.add(j);
            score -= Math.abs(lateral(f, j) - lateral(e, i));
          }
          score += 100 * used.size;
          if (score > bestScore) {
            bestScore = score;
            best = k;
          }
        }
        for (let i = 0; i < n; i++) link(e, m, i, i + best);
      }
    }
    // If a turn's outer-to-outer curve grazes a curb or signal pole, try its other clear lane pairs before dropping it.
    for (const m of e.moves) {
      if (m.turn === 'S' || m.out.some((j) => j >= 0)) continue;
      const f = m.to;
      const step = m.turn === 'L' ? 1 : -1;
      for (let i = step > 0 ? 0 : n - 1; i >= 0 && i < n; i += step) {
        let linked = false;
        for (let j = step > 0 ? 0 : f.lanes.length - 1; j >= 0 && j < f.lanes.length; j += step) {
          if (link(e, m, i, j)) { linked = true; break; }
        }
        if (linked) break;
      }
    }
    serveEveryLane(e);
  }

  // Sides & right-of-way groups of node n's arms (see 7.)
  function sidesAndGroups(n) {
    const arms = n.arms;
    arms.forEach((a, i) => (a.side = i));
    n.sideCount = arms.length;
    // roads: arms paired with the one most nearly opposite (beyond 145°), the likeliest pairs first: the straightest,
    // and of two about as straight, the one about as wide (a side street merging into a road nearly head on doesn't
    // take over the road's other side)
    const pairs = [];
    for (let i = 0; i < arms.length; i++) {
      for (let j = i + 1; j < arms.length; j++) {
        const d = arms[i].ux * arms[j].ux + arms[i].uz * arms[j].uz;
        if (d < -0.82) pairs.push([d + 0.02 * Math.abs(arms[i].half - arms[j].half), arms[i], arms[j]]);
      }
    }
    pairs.sort((p, q) => p[0] - q[0]);
    const mates = new Map();
    for (const [, a, b] of pairs) {
      if (mates.has(a) || mates.has(b)) continue;
      mates.set(a, b);
      mates.set(b, a);
    }
    const roads = [];
    const done = new Set();
    for (const a of arms) {
      if (done.has(a)) continue;
      done.add(a);
      const mate = mates.get(a);
      if (mate) done.add(mate);
      const members = mate ? [a, mate] : [a];
      roads.push({ members, group: -1, rank: Math.max(...members.map((m) => (m.ave ? 100 : 0) + m.half)) });
    }
    // groups go by rank, so group 0 is the widest road; a signal runs two phases, group 0's and the rest's
    roads.sort((p, q) => q.rank - p.rank);
    let groups = 0;
    for (const r of roads) r.group = groups++;
    for (const r of roads) for (const m of r.members) m.group = r.group;
    n.groupCount = Math.max(2, groups);
  }

  // A short link squeezed between two corners may leave its stop line inside the road crossing ahead, where whoever
  // waits on it stands in the way of the traffic crossing there (of other roads, which share the junction with it).
  // Where the link comes off a bend (a shape node: nothing crosses there), its stop line goes back as far as that
  // takes, as long as a car waiting there still stands on the link (not around the bend, in the way of the next);
  // a link that can't keep clear even so is dropped.
  const inOf = new Map();
  for (const e of edges) {
    if (!inOf.has(e.to)) inOf.set(e.to, []);
    inOf.get(e.to).push(e);
  }
  const HALF_CAR = 2.3;
  const HALF_WIDE = 0.95;
  const pathPt = { x: 0, z: 0, dx: 0, dz: 1 };
  function inTheWay(e) {
    const n = e.to;
    sidesAndGroups(n);
    // a car standing at each of its lanes' stop line
    const cars = e.lanes.map((o) => [e.sx + e.dx * (e.len - HALF_CAR) + e.rx * o, e.sz + e.dz * (e.len - HALF_CAR) + e.rz * o]);
    for (const o of inOf.get(n)) {
      if (o === e || o.inArm.group === e.inArm.group) continue;
      for (const m of o.moves) {
        for (let i = 0; i < o.lanes.length; i++) {
          if (m.out[i] < 0) continue;
          const c = makeCurve(o, i, m.to, m.out[i], false);
          for (let s = 0; s <= c.len; s += 1) {
            curvePoint(c, s, pathPt);
            for (const [cx, cz] of cars) {
              const dx = pathPt.x - cx;
              const dz = pathPt.z - cz;
              if (dx * dx + dz * dz > 36) continue;
              // how deep a car on the path overlaps it (separating axes)
              let depth = Infinity;
              for (const [ax, az] of [[e.dx, e.dz], [e.rx, e.rz], [pathPt.dx, pathPt.dz], [-pathPt.dz, pathPt.dx]]) {
                const ra = HALF_CAR * Math.abs(e.dx * ax + e.dz * az) + HALF_WIDE * Math.abs(e.rx * ax + e.rz * az);
                const rb = HALF_CAR * Math.abs(pathPt.dx * ax + pathPt.dz * az) + HALF_WIDE * Math.abs(pathPt.dz * ax - pathPt.dx * az);
                depth = Math.min(depth, ra + rb - Math.abs(dx * ax + dz * az));
              }
              if (depth > 0.25) return true;
            }
          }
        }
      }
    }
    return false;
  }
  const inTheWayOut = new Set();
  for (const e of edges) {
    if (!e.squeezed || !e.from.shape || !inTheWay(e)) continue;
    const len = e.len;
    while (e.len > 6 && inTheWay(e)) e.len = Math.max(5.5, e.len - 1);
    e.setbackTo += len - e.len; // the zebra stays where it was
    if (inTheWay(e)) inTheWayOut.add(e); // even so
  }
  if (inTheWayOut.size) {
    edges = edges.filter((e) => !inTheWayOut.has(e));
    for (const e of edges) e.moves = e.moves.filter((m) => !inTheWayOut.has(m.to));
  }

  // 5. Keep the largest strongly connected set of edges so no vehicle can ever reach a dead end
  edges.forEach((e, i) => (e.id = i));
  const visited = new Uint8Array(edges.length);
  const order = [];
  for (const root of edges) {
    if (visited[root.id]) continue;
    visited[root.id] = 1;
    const stack = [[root, 0]];
    while (stack.length) {
      const top = stack[stack.length - 1];
      const e = top[0];
      if (top[1] < e.moves.length) {
        const f = e.moves[top[1]++].to;
        if (!visited[f.id]) {
          visited[f.id] = 1;
          stack.push([f, 0]);
        }
      } else {
        order.push(e);
        stack.pop();
      }
    }
  }
  const incoming = edges.map(() => []);
  for (const e of edges) for (const m of e.moves) incoming[m.to.id].push(e);
  const comp = new Int32Array(edges.length).fill(-1);
  let bestComp = -1;
  let bestSize = 0;
  for (let k = order.length - 1, c = 0; k >= 0; k--) {
    if (comp[order[k].id] >= 0) continue;
    const stack = [order[k]];
    comp[order[k].id] = c;
    let size = 0;
    while (stack.length) {
      const e = stack.pop();
      size++;
      for (const p of incoming[e.id]) {
        if (comp[p.id] < 0) {
          comp[p.id] = c;
          stack.push(p);
        }
      }
    }
    if (size > bestSize) {
      bestSize = size;
      bestComp = c;
    }
    c++;
  }
  // Any obstacle within LANE_CLEAR of a lane closes that lane over its whole edge (3.), so a street furniture or
  // tram-island rule that crowds the lanes shows up here as a big drop from the edges long enough to the connected ones
  const longEnough = edges.length;
  edges = edges.filter((e) => comp[e.id] === bestComp);
  // Roads kept clear of a road merging with them or forking off them that is gone now (too short, or no way on from it
  // after all) get their stop lines placed again without it
  const kept = new Set(edges);
  const dropped = placed.filter((e) => e.live && !kept.has(e));
  if (dropped.length) {
    const redo = new Set();
    for (const e of dropped) {
      e.live = false;
      redo.add(e.from).add(e.to);
    }
    computeArms(placed, redo);
    for (const n of redo) if (!n.shape && bends(n)) n.shape = true;
    for (const e of edges) if (redo.has(e.from) || redo.has(e.to)) place(e);
  }
  console.info(`[road-network] edges: ${created} with clear lanes, ${longEnough} long enough, ${edges.length} in the largest strongly connected set`);
  for (const e of edges) {
    e.moves = e.moves.filter((m) => comp[m.to.id] === bestComp);
    serveEveryLane(e);
    // Lanes still leading nowhere (every curve out of them grazes a curb or obstacle): send them on to the nearest lane
    // of the straightest move anyway, so every lane always has a way on
    for (let i = 0; i < e.lanes.length; i++) {
      if (!e.moves.length || e.moves.some((m) => m.out[i] >= 0)) continue;
      const m = e.moves.find((q) => q.turn === 'S') || e.moves[0];
      m.out[i] = nearestLane(e, i, m.to);
    }
  }
  edges.forEach((e, i) => (e.id = i));

  for (const n of nodes) n.in = n.out = null;
  for (const e of edges) {
    (e.from.out || (e.from.out = [])).push(e);
    (e.to.in || (e.to.in = [])).push(e);
  }
  nodes = nodes.filter((n) => n.in && n.out);
  nodes.forEach((n, i) => (n.id = i));

  // 6. Signal sites share plans with the heads. A runtime junction may merge several original OSM sites: keep
  //    their stable texture indices, but evaluate them through the same plan so every head and approach agrees.
  if (resetSignalPlans) resetSignalPlans(); // synthetic networks in tests have no shared plans
  for (const site of SIGNAL_SITES) {
    let best = null;
    let bestD = SIGNAL_REACH;
    for (const n of nodes) {
      if (n.shape || Math.abs(n.x - site.x) > bestD || Math.abs(n.z - site.z) > bestD) continue;
      const d = Math.hypot(n.x - site.x, n.z - site.z);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    if (best) {
      best.paintNode = paintNodes.get(best);
      best.signal = best.paintNode.signal = true;
      let plan = site.timing;
      while (plan && plan.alias) plan = plan.alias;
      let existing = best.signalTiming;
      while (existing && existing.alias) existing = existing.alias;
      if (existing && plan && existing !== plan) plan.alias = existing;
      best.signalTiming = existing || plan;
      if (site.timing) {
        if (!best.signalArms) best.signalArms = [];
        for (const arm of site.arms) best.signalArms.push({ arm, timing: site.timing });
      }
    }
  }

  // 7. Sides & right of way at each node, for traffic.js. Its arms are its sides (one crosswalk and approach each),
  //    numbered in the order of their first edge. The arms of one road (on opposite sides) form a group: vehicles of
  //    different groups never share the intersection box, and group 0, the widest road, has the right of way at
  //    unsignalised corners (and the first phase at signals).
  computeArms(edges);
  for (const n of nodes) {
    while (n.signalTiming && n.signalTiming.alias) n.signalTiming = n.signalTiming.alias;
    sidesAndGroups(n);
    if (n.signalTiming) {
      if (n.sideCount < 3) n.signalTiming.pedestrian = true;
      // Lane centring rotates some runtime arms across the grouping threshold. Match the original arm first,
      // then use exactly the grouping its head shows; reclassifying the rotated direction can reverse its lights.
      for (const a of n.arms) {
        let original = null;
        let closest = -Infinity;
        for (const candidate of n.signalArms || []) {
          const dot = a.ux * candidate.arm.ux + a.uz * candidate.arm.uz;
          if (dot > closest) { closest = dot; original = candidate; }
        }
        if (original) {
          const t = original.timing;
          const group0 = Math.abs(original.arm.ux * t.mainUx + original.arm.uz * t.mainUz) > 0.82;
          const swapped = Math.abs(t.mainUx * n.signalTiming.mainUx + t.mainUz * n.signalTiming.mainUz) <= 0.82;
          a.group = group0 !== swapped ? 0 : 1;
        } else {
          a.group = Math.abs(a.ux * n.signalTiming.mainUx + a.uz * n.signalTiming.mainUz) > 0.82 ? 0 : 1;
        }
      }
    }
  }
  for (const e of edges) {
    e.inSide = e.inArm.side; // the side of e.to it arrives over
    e.outSide = e.outArm.side; // the side of e.from it leaves over
    // its right-of-way group at e.to. An unsignalised node with two arms is a bend (or a change of width): nothing
    // crosses there, so both ways are group 0. With the arms more than 35 degrees off straight they were two roads, and
    // one way round each of the 387 bends gave way to the other, crawled at 5 m/s and kept out of the box while the
    // other way was in it (tools/bench-traffic.mjs)
    e.axisIndex = (e.to.sideCount < 3 && !e.to.signal) || e.to.signalTiming?.pedestrian ? 0 : e.inArm.group;
    // lateral axis of its road, the same both ways (+x across north-south roads, +z across east-west ones)
    const flip = e.rx < -1e-6 || (Math.abs(e.rx) <= 1e-6 && e.rz < 0);
    e.clx = flip ? -e.rx : e.rx;
    e.clz = flip ? -e.rz : e.rz;
  }
  for (const e of edges) {
    e.opposite = e.to.in.find((o) => o !== e && o.axisIndex === e.axisIndex && o.dx * e.dx + o.dz * e.dz < -0.7) || null;
  }

  // Lane-to-lane curves are built on first use and cached
  const curves = new Map();
  function connector(e, i, f, j) {
    const k = ((e.id * 8 + i) * 16384 + f.id) * 8 + j;
    let c = curves.get(k);
    if (!c) curves.set(k, (c = makeCurve(e, i, f, j)));
    return c;
  }

  // ...but where routing moved a kept edge's stop line (4., 5.), the paint goes where its traffic stops
  for (const e of edges) {
    const p = paintOf.get(e);
    if (p) Object.assign(p, { sx: e.sx, sz: e.sz, len: e.len, setbackFrom: e.setbackFrom, setbackTo: e.setbackTo });
  }

  // These indexes only build/deduplicate edges, map paint nodes and test tram conflicts while placing lanes. Runtime
  // queries share this scope but never read them; preserve the finished graph, not its construction maps.
  keptEdge.clear();
  inOf.clear();
  paintNodes.clear();
  streetTracks.length = 0;

  const isRoadClear = (x, z, clear = 0.15) => !blockedOnStreet(x, z, clear);
  walkable.box = (minX, maxX, minZ, maxZ) => {
    if (!isLand(minX, minZ, SHORE_MARGIN) || !isLand(maxX, maxZ, SHORE_MARGIN)) return false;
    const halfDiag = Math.hypot(maxX - minX, maxZ - minZ) * 0.5;
    return distToWater((minX + maxX) * 0.5, (minZ + maxZ) * 0.5) > halfDiag + SHORE_MARGIN + 4 &&
      !blocked(minX, maxX, minZ, maxZ, 1);
  };
  // Move edge e's stop line `shift` metres upstream (street-details.js, Table 7.2 for side heads). The lanes, the
  // crosswalk and every lane-to-lane curve keep their places: the edge gets shorter, its setback to the crosswalk
  // longer by the same amount (so len + setbackTo, where pedestrian-routes.js and road-paint.js put the zebra, does
  // not change), and its curves, built or not yet, lead in with a straight stub from the new line.
  function shiftStopLine(e, shift) {
    e.len -= shift;
    e.setbackTo += shift;
    e.stopLead = (e.stopLead || 0) + shift;
    e.linkLen = e.len + e.stopLead; // the physical link length, for rules that classify a link by its size
    if (e.crosswalkEnd !== undefined) e.crosswalkEnd += shift;
    for (const m of e.moves) {
      for (let i = 0; i < e.lanes.length; i++) {
        if (m.out[i] < 0) continue;
        const c = curves.get(((e.id * 8 + i) * 16384 + m.to.id) * 8 + m.out[i]);
        if (!c) continue;
        leadCurve(c, shift, e.dx, e.dz);
        if (c.crosswalkEnd !== undefined) c.crosswalkEnd += shift;
      }
    }
    const p = paintOf.get(e);
    if (p) { p.len = e.len; p.setbackTo = e.setbackTo; }
  }
  const network = { nodes, edges, paintEdges, connector, curvePoint, laneOffset, laneShiftAt, walkable, isRoadClear,
    shiftStopLine };
  network.configureCrosswalks = (crosswalks) => {
    configureCompoundCrossings(network, crosswalks);
    configureJezyceTurnCrossing(network, crosswalks);
    configureStareMiastoStraightCrossing(network, crosswalks);
    configureKaponieraTurnCrossing(crosswalks);
    configureCentrumBusCrossing(crosswalks);
  };
  return network;
}

// The short link east of this zebra ends before an articulated bus's trailer clears its paint.
function configureCentrumBusCrossing(crosswalks) {
  const crossing = crosswalks.find((c) => Math.hypot(c.node.x + 943.8, c.node.z - 302.65) < 0.1 &&
    Math.hypot((c.ax + c.bx) / 2 + 936.29, (c.az + c.bz) / 2 - 306.92) < 1);
  if (!crossing) return;
  const edge = crossing.node.out.find((e) => e.outSide === crossing.side &&
    Math.hypot(e.to.x + 924.2, e.to.z - 306.5) < 0.1);
  if (!edge) return;
  const limit = Math.max(crossing.ax * edge.dx + crossing.az * edge.dz,
    crossing.bx * edge.dx + crossing.bz * edge.dz) + crossing.h * Math.abs(crossing.ux * edge.dx + crossing.uz * edge.dz);
  edge.busTailCrossing = { node: crossing.node, side: crossing.side, dx: edge.dx, dz: edge.dz, limit };
}

// At the west end of Kaponiera a two-lane turn crosses another junction's zebra. Its inner lane runs through the
// paint and the outer lane's vehicles can swing over the far end. Link the turn to the actual crossing record.
function configureKaponieraTurnCrossing(crosswalks) {
  const at = (n, x, z) => Math.hypot(n.x - x, n.z - z) < 0.1;
  const crossing = crosswalks.find((c) => at(c.node, -1682.5, 43.1) &&
    Math.hypot((c.ax + c.bx) / 2 + 1690.26, (c.az + c.bz) / 2 - 54.98) < 1);
  if (!crossing) return;
  const exit = crossing.node.in.find((e) => at(e.from, -1654.57, 47.85))?.from;
  const out = exit?.in.find((e) => at(e.from, -1688.1, 56.2));
  const approach = out?.from.in.find((e) => at(e.from, -1702.45, 67.25));
  const move = approach?.moves.find((m) => m.to === out);
  if (!move) return;
  const { node, side } = crossing;
  move.crossing = { node, side };
  // This is the only approach to the exit lanes. Hold the zebra until the tail is out of the entire turn.
  (out.crosswalkTails ||= []).push({ node, side, end: 0 });
}

// A compound zebra can cross an incoming arm well inside its connector. Reserve that arm until the actual curve
// clears the paint, including the vehicle's tail after it enters the outgoing edge. All sampling is build-time.
function configureCompoundCrossings(network, crosswalks) {
  const step = 0.25;
  const margin = 1.5 + step; // widest vehicle half-width, plus a sample interval so a brief corner hit is not missed
  const point = {};
  for (const crossing of crosswalks) {
    const sides = crossing.tracks.find((track) => track.sides)?.sides;
    if (!sides) continue;
    const length = Math.hypot(crossing.bx - crossing.ax, crossing.bz - crossing.az);
    const ux = (crossing.bx - crossing.ax) / length, uz = (crossing.bz - crossing.az) / length;
    for (const owned of sides) {
      if (owned.side === crossing.side) continue;
      const edge = crossing.node.arms.find((arm) => arm.side === owned.side)?.in;
      if (!edge) continue;
      for (const move of edge.moves) {
        for (let lane = 0; lane < edge.lanes.length; lane++) {
          const target = move.out[lane];
          if (target < 0) continue;
          const curve = network.connector(edge, lane, move.to, target);
          let end = -Infinity;
          const samples = Math.ceil(curve.len / step);
          for (let i = 0; i <= samples; i++) {
            const s = Math.min(curve.len, i * step);
            network.curvePoint(curve, s, point, false);
            const x = point.x - crossing.ax, z = point.z - crossing.az;
            const along = x * ux + z * uz, across = -x * uz + z * ux;
            if (along >= -margin && along <= length + margin && Math.abs(across) <= crossing.h + margin) {
              end = Math.min(curve.len, s + step);
            }
          }
          if (!Number.isFinite(end)) continue;
          curve.crosswalkEnd = Math.max(curve.crosswalkEnd || 0, edge.setbackTo + CROSSWALK, end);
          edge.crosswalkEnd = Math.max(edge.crosswalkEnd || 0, curve.crosswalkEnd);
          const tails = move.to.crosswalkTails || (move.to.crosswalkTails = []);
          let tail = tails.find((item) => item.node === crossing.node && item.side === owned.side);
          if (!tail) tails.push((tail = { node: crossing.node, side: owned.side, end: -Infinity }));
          tail.end = Math.max(tail.end, end - curve.len);
        }
      }
    }
  }
}

// The 5001 -> 4697 -> 4703 right turn swings its rear corners over the side-1 zebra on the arm it came from after the
// centre has passed the nominal band: the body runs wide on the curve (nominal release 6.05 m, a 2.8 m van's rear
// corner leaves the walking line at 17.75 m). Sweep that one connector's body against the crossing's own tracks and
// hold the incoming side until the whole body is clear. claim() adds the vehicle's half length to `crosswalkEnd`, so
// store the last centre station that still touches minus the longest car's half length; buses then keep it longer.
// Only this turn is widened: the same sweep applied to every non-straight move changed 718 connectors and produced no
// acceptance improvement (docs/observations/jezyce-turn-reservation-2026-12-03.md).
function configureJezyceTurnCrossing(network, crosswalks) {
  const at = (p, x, z) => Math.hypot(p.x - x, p.z - z) < 0.1;
  const crossing = crosswalks.find((c) => c.side === 1 && at(c.node, -2029.15, -541.55) &&
    Math.hypot((c.ax + c.bx) / 2 + 2032.37, (c.az + c.bz) / 2 + 537.63) < 1);
  if (!crossing) return;
  const edge = crossing.node.arms.find((arm) => arm.side === crossing.side)?.in;
  const move = edge?.moves.find((m) => m.turn === 'R' && m.out[0] >= 0 && at(m.to.to, -2009.8, -530.3));
  if (!move || !at(edge.from, -2053.4, -517.2)) return;
  const step = 0.25;
  const halfLength = 2.8; // a van, the longest car; buses are longer still and keep the reservation longer by claim()
  const halfWidth = 1.01; // the widest car/van body
  const walker = 0.3; // the audit measures a walker's centre; keep half a person clear of the walking line
  const point = {};
  // Does the walking line `track` meet the body rectangle at the curve point? Separate the segment from the box on the
  // box's two axes and on the segment's normal: all three must overlap for a contact.
  const touches = (track, x, z, fx, fz, hl, hw) => {
    const ax = track.ax - x, az = track.az - z;
    const bx = ax + track.ux * track.len, bz = az + track.uz * track.len;
    const f0 = ax * fx + az * fz, f1 = bx * fx + bz * fz;
    if (Math.min(f0, f1) > hl || Math.max(f0, f1) < -hl) return false;
    const r0 = ax * fz - az * fx, r1 = bx * fz - bz * fx;
    if (Math.min(r0, r1) > hw || Math.max(r0, r1) < -hw) return false;
    const dx = bx - ax, dz = bz - az;
    const n = Math.hypot(dx, dz) || 1;
    const nx = -dz / n, nz = dx / n;
    const offset = ax * nx + az * nz;
    const reach = hl * Math.abs(fx * nx + fz * nz) + hw * Math.abs(fz * nx - fx * nz);
    return Math.abs(offset) <= reach;
  };
  const curve = network.connector(edge, 0, move.to, move.out[0]);
  let end = -Infinity;
  const samples = Math.ceil(curve.len / step);
  for (let i = 0; i <= samples; i++) {
    const s = Math.min(curve.len, i * step);
    network.curvePoint(curve, s, point, true);
    if (crossing.tracks.some((track) => touches(track, point.x, point.z, point.dx, point.dz,
      halfLength + walker, halfWidth + walker))) end = Math.min(curve.len, s + step);
  }
  if (!Number.isFinite(end)) return;
  const limit = end - halfLength;
  if (limit > (curve.crosswalkEnd ?? edge.setbackTo + CROSSWALK)) curve.crosswalkEnd = limit;
}

// The straight 3238 -> 1270 -> 4513 move sweeps node 1270's side-0 zebra diagonally. `mayEnter` consults only the
// incoming (side 1) and outgoing (side 2) arms, so the 25.27 s commitment missed walker 290 on that track and passed
// 0.16 m through them at 10.19 m/s (docs/observations/walker-roadway-survey-2026-12-03.md). Link this one move to that
// crossing, as the Kaponiera turn is linked, and sweep its connector against the side-0 tracks as the Jezyce turn does.
function configureStareMiastoStraightCrossing(network, crosswalks) {
  const at = (p, x, z) => Math.hypot(p.x - x, p.z - z) < 0.1;
  const crossing = crosswalks.find((c) => c.side === 0 && at(c.node, -53.07, -294.87));
  if (!crossing) return;
  const edge = crossing.node.arms.find((arm) => arm.side === 1)?.in;
  const move = edge?.moves.find((m) => m.turn === 'S' && m.to.outSide === 2 && m.out[0] >= 0);
  if (!move) return;
  const { node } = crossing;
  move.crossing = { node, side: 0 };
  const step = 0.25;
  const halfLength = 2.8; // a van, the longest car; buses are longer still and keep the reservation longer by claim()
  const halfWidth = 1.01; // the widest car/van body
  const walker = 0.3; // the audit measures a walker's centre; keep half a person clear of the walking line
  const point = {};
  const touches = (track, x, z, fx, fz, hl, hw) => {
    const ax = track.ax - x, az = track.az - z;
    const bx = ax + track.ux * track.len, bz = az + track.uz * track.len;
    const f0 = ax * fx + az * fz, f1 = bx * fx + bz * fz;
    if (Math.min(f0, f1) > hl || Math.max(f0, f1) < -hl) return false;
    const r0 = ax * fz - az * fx, r1 = bx * fz - bz * fx;
    if (Math.min(r0, r1) > hw || Math.max(r0, r1) < -hw) return false;
    const dx = bx - ax, dz = bz - az;
    const n = Math.hypot(dx, dz) || 1;
    const nx = -dz / n, nz = dx / n;
    const offset = ax * nx + az * nz;
    const reach = hl * Math.abs(fx * nx + fz * nz) + hw * Math.abs(fz * nx - fx * nz);
    return Math.abs(offset) <= reach;
  };
  const curve = network.connector(edge, 0, move.to, move.out[0]);
  let end = -Infinity;
  const samples = Math.ceil(curve.len / step);
  for (let i = 0; i <= samples; i++) {
    const s = Math.min(curve.len, i * step);
    network.curvePoint(curve, s, point, true);
    if (crossing.tracks.some((track) => touches(track, point.x, point.z, point.dx, point.dz,
      halfLength + walker, halfWidth + walker))) end = Math.min(curve.len, s + step);
  }
  if (!Number.isFinite(end)) return;
  const limit = end - halfLength;
  if (limit > (curve.crosswalkEnd ?? edge.setbackTo + CROSSWALK)) curve.crosswalkEnd = limit;
}

// The polyline pts ({x, z}) moved o to its right (mitred, the miter capped at 2o), as new points
function offsetLine(pts, o) {
  const seg = [];
  for (let k = 0; k + 1 < pts.length; k++) {
    const L = Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].z - pts[k].z) || 1;
    seg.push({ rx: -(pts[k + 1].z - pts[k].z) / L, rz: (pts[k + 1].x - pts[k].x) / L });
  }
  return pts.map((p, k) => {
    const a = seg[Math.max(0, k - 1)], b = seg[Math.min(seg.length - 1, k)];
    let nx = a.rx + b.rx, nz = a.rz + b.rz;
    const n = Math.hypot(nx, nz) || 1;
    nx /= n;
    nz /= n;
    const m = o / Math.max(0.5, nx * b.rx + nz * b.rz);
    return { x: p.x + nx * m, z: p.z + nz * m };
  });
}

// The largest strongly connected set of `list` (a Set), going on from item e to the items next(e). Typed CSR adjacency
// and stacks: the 2026-11-11 profile still had this pass at 1.5% of the browser boot, mostly the per-edge arrays and
// the `[node, index]` stack pairs.
function largestComponent(list, next) {
  const items = [...list];
  const n = items.length;
  const index = new Map(items.map((e, i) => [e, i]));
  const succStart = new Int32Array(n + 1);
  const succFlat = [];
  for (let i = 0; i < n; i++) {
    for (const f of next(items[i])) {
      const j = index.get(f);
      if (j !== undefined) succFlat.push(j);
    }
    succStart[i + 1] = succFlat.length;
  }
  const succ = Int32Array.from(succFlat);
  const predStart = new Int32Array(n + 1);
  for (let i = 0; i < succ.length; i++) predStart[succ[i] + 1]++;
  for (let i = 0; i < n; i++) predStart[i + 1] += predStart[i];
  const pred = new Int32Array(succ.length);
  const cursor = predStart.slice(0, n);
  for (let i = 0; i < n; i++) {
    for (let k = succStart[i]; k < succStart[i + 1]; k++) pred[cursor[succ[k]]++] = i;
  }
  // Kosaraju: finishing order going forwards, then components going backwards from the last finished
  const visited = new Uint8Array(n);
  const order = new Int32Array(n);
  let orderLen = 0;
  const stack = new Int32Array(n);
  const stackAt = new Int32Array(n);
  for (let root = 0; root < n; root++) {
    if (visited[root]) continue;
    visited[root] = 1;
    let sp = 1;
    stack[0] = root;
    stackAt[0] = succStart[root];
    while (sp) {
      const e = stack[sp - 1];
      if (stackAt[sp - 1] < succStart[e + 1]) {
        const j = succ[stackAt[sp - 1]++];
        if (!visited[j]) {
          visited[j] = 1;
          stack[sp] = j;
          stackAt[sp] = succStart[j];
          sp++;
        }
      } else {
        order[orderLen++] = e;
        sp--;
      }
    }
  }
  const comp = new Int32Array(n).fill(-1);
  let best = -1;
  let bestSize = 0;
  for (let k = orderLen - 1, c = 0; k >= 0; k--) {
    const root = order[k];
    if (comp[root] >= 0) continue;
    let sp = 1;
    stack[0] = root;
    comp[root] = c;
    let size = 0;
    while (sp) {
      const i = stack[--sp];
      size++;
      for (let q = predStart[i]; q < predStart[i + 1]; q++) {
        const p = pred[q];
        if (comp[p] < 0) {
          comp[p] = c;
          stack[sp++] = p;
        }
      }
    }
    if (size > bestSize) {
      bestSize = size;
      best = c;
    }
    c++;
  }
  const out = new Set();
  for (let i = 0; i < n; i++) if (comp[i] === best) out.add(items[i]);
  return out;
}

// Precomputed Bernstein basis and derivative weights at k / 16 (makeCurve runs for every junction connector).
const CURVE_B0 = new Float64Array(17);
const CURVE_B1 = new Float64Array(17);
const CURVE_B2 = new Float64Array(17);
const CURVE_B3 = new Float64Array(17);
const CURVE_D0 = new Float64Array(17);
const CURVE_D1 = new Float64Array(17);
const CURVE_D2 = new Float64Array(17);
const CURVE_DD0 = new Float64Array(17);
const CURVE_DD1 = new Float64Array(17);
for (let k = 0; k <= 16; k++) {
  const t = k / 16;
  const u = 1 - t;
  CURVE_B0[k] = u * u * u;
  CURVE_B1[k] = 3 * u * u * t;
  CURVE_B2[k] = 3 * u * t * t;
  CURVE_B3[k] = t * t * t;
  CURVE_D0[k] = 3 * u * u;
  CURVE_D1[k] = 6 * u * t;
  CURVE_D2[k] = 3 * t * t;
  CURVE_DD0[k] = 6 * u;
  CURVE_DD1[k] = 6 * t;
}

// Cubic Bézier from the end of lane i on edge e to the start of lane j on edge f: a quarter-circle-like
// arc around the corner for turns, an S-bend for straight lane shifts. Includes an arc-length table and
// the sharpest curvature along it (1 / tightest radius).
// `stopLead` is the distance a stop line was moved upstream of the edge's original end (shiftStopLine): the Bezier
// still starts there, so a straight stub of that length leads from the new stop line to it and the swept path is unchanged.
function makeCurve(e, i, f, j, needCurv = true) {
  const lead = e.stopLead || 0;
  const x0 = e.sx + e.dx * (e.len + lead) + e.rx * laneOffset(e, i, e.len + lead);
  const z0 = e.sz + e.dz * (e.len + lead) + e.rz * laneOffset(e, i, e.len + lead);
  const x3 = f.sx + f.rx * laneOffset(f, j, 0);
  const z3 = f.sz + f.rz * laneOffset(f, j, 0);
  const cross = e.dx * f.dz - e.dz * f.dx;
  let k0;
  let k3;
  if (Math.abs(cross) < 0.5) {
    k0 = k3 = Math.hypot(x3 - x0, z3 - z0) / 3;
  } else {
    const t = ((x3 - x0) * f.dz - (z3 - z0) * f.dx) / cross;
    k0 = 0.552 * Math.abs(t);
    k3 = 0.552 * Math.hypot(x3 - (x0 + e.dx * t), z3 - (z0 + e.dz * t));
  }
  const x1 = x0 + e.dx * k0, z1 = z0 + e.dz * k0;
  const x2 = x3 - f.dx * k3, z2 = z3 - f.dz * k3;
  const c = {
    x0, z0, x3, z3, x1, z1, x2, z2,
    lut: new Float32Array(17),
    len: 0,
    curv: 0
  };
  let px = x0;
  let pz = z0;
  if (needCurv) {
    const dx0 = x1 - x0, dx1 = x2 - x1, dx2 = x3 - x2;
    const dz0 = z1 - z0, dz1 = z2 - z1, dz2 = z3 - z2;
    const ddx0 = x2 - 2 * x1 + x0, ddx1 = x3 - 2 * x2 + x1;
    const ddz0 = z2 - 2 * z1 + z0, ddz1 = z3 - 2 * z2 + z1;
    for (let k = 0; k <= 16; k++) {
      const x = CURVE_B0[k] * x0 + CURVE_B1[k] * x1 + CURVE_B2[k] * x2 + CURVE_B3[k] * x3;
      const z = CURVE_B0[k] * z0 + CURVE_B1[k] * z1 + CURVE_B2[k] * z2 + CURVE_B3[k] * z3;
      c.len += Math.hypot(x - px, z - pz);
      c.lut[k] = c.len;
      px = x;
      pz = z;
      const dx = CURVE_D0[k] * dx0 + CURVE_D1[k] * dx1 + CURVE_D2[k] * dx2;
      const dz = CURVE_D0[k] * dz0 + CURVE_D1[k] * dz1 + CURVE_D2[k] * dz2;
      const ddx = CURVE_DD0[k] * ddx0 + CURVE_DD1[k] * ddx1;
      const ddz = CURVE_DD0[k] * ddz0 + CURVE_DD1[k] * ddz1;
      c.curv = Math.max(c.curv, Math.abs(dx * ddz - dz * ddx) / Math.max(1e-6, Math.hypot(dx, dz) ** 3));
    }
  } else {
    for (let k = 1; k <= 16; k++) {
      const x = CURVE_B0[k] * x0 + CURVE_B1[k] * x1 + CURVE_B2[k] * x2 + CURVE_B3[k] * x3;
      const z = CURVE_B0[k] * z0 + CURVE_B1[k] * z1 + CURVE_B2[k] * z2 + CURVE_B3[k] * z3;
      c.len += Math.hypot(x - px, z - pz);
      c.lut[k] = c.len;
      px = x;
      pz = z;
    }
  }
  if (lead > 0) leadCurve(c, lead, e.dx, e.dz);
  return c;
}

// Give curve c a straight run-in of `lead` metres along (ux, uz) before its Bezier
function leadCurve(c, lead, ux, uz) {
  c.len += lead;
  c.lead = (c.lead || 0) + lead;
  c.ux = ux;
  c.uz = uz;
}

// Position and unit tangent at arc length s along a curve
function curvePoint(c, s, out, needTangent = true) {
  if (c.lead) {
    if (s < c.lead) {
      out.x = c.x0 - c.ux * (c.lead - s);
      out.z = c.z0 - c.uz * (c.lead - s);
      if (needTangent) {
        out.dx = c.ux;
        out.dz = c.uz;
      }
      return out;
    }
    s -= c.lead;
  }
  let k = 1;
  while (k < 16 && c.lut[k] < s) k++;
  const s0 = c.lut[k - 1];
  const s1 = c.lut[k];
  const t = (k - 1 + Math.min(1, Math.max(0, (s - s0) / (s1 - s0 || 1)))) / 16;
  const u = 1 - t;
  const b0 = u * u * u;
  const b1 = 3 * u * u * t;
  const b2 = 3 * u * t * t;
  const b3 = t * t * t;
  out.x = b0 * c.x0 + b1 * c.x1 + b2 * c.x2 + b3 * c.x3;
  out.z = b0 * c.z0 + b1 * c.z1 + b2 * c.z2 + b3 * c.z3;
  if (!needTangent) return out;
  const dx = 3 * u * u * (c.x1 - c.x0) + 6 * u * t * (c.x2 - c.x1) + 3 * t * t * (c.x3 - c.x2);
  const dz = 3 * u * u * (c.z1 - c.z0) + 6 * u * t * (c.z2 - c.z1) + 3 * t * t * (c.z3 - c.z2);
  const l = Math.hypot(dx, dz) || 1;
  out.dx = dx / l;
  out.dz = dz / l;
  return out;
}

export {
  createFootprintIndex, buildRoadNetwork, busLaneIndexes, configureCompoundCrossings, configureJezyceTurnCrossing,
  laneShiftAt, CROSSWALK, CROSSWALK_REACH, STOP_SETBACK
};
