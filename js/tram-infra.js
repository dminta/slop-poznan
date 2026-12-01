import * as THREE from 'three/webgpu';
import { Fn, attribute, color, float, vec2, mix, smoothstep, step, abs, fract, floor, fwidth, max, clamp, normalGeometry, positionGeometry, positionWorld, screenCoordinate, texture, uv } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GEO } from './geodata.js';
import { BRIDGES, RAIL_BRIDGES, RAIL_BED_W, PLAZAS, OUTSKIRTS, OUTSKIRTS_HOLES, blockAt, isLand, isWater, roadClearance, OSM_TREES, TEATR_POLSKI_GARDEN_TREES, TEATR_POLSKI_SITE, TEATR_POLSKI_PROMENADE, createPolygonIndex, pointInPolyIndexed } from './city-config.js';
import { cityUniforms, createCurbMaterial, transparentEffectMRT } from './tsl-materials.js';

// js/tram-infra.js
// The static tram infrastructure (docs/poznan-plan.md Phase 9 step 1), built once after the road network so it can keep
// clear of the car lanes without feeding obstacles back into them:
// - grooved rails for every tram track of GEO.rail (two 70 mm heads at 1435 mm gauge, flush with the road on
//   street-running track and laid on the ground or the curb islands' paving elsewhere; no tram track bed)
// - the overhead line: a contact wire 5.8 m over each track, carried every ~30 m by span wires between side poles (or a
//   centre pole between the tracks), cantilever arms on one-sided poles, or wall rosettes in the narrow streets round
//   the Old Town
// - tram stops from GEO.tramStops: a raised platform island on the right of the track where it fits clear of the car
//   lanes (else the stop stands on the sidewalk, as on the Poznań streets with no room for an island), a glass shelter,
//   a stop sign with the stop's name plate and a ticket machine
// - the mainline railway (GEO.rail kind 'rail'): ballast beds with concrete sleepers and raised rails, cut with a
//   concrete end wall wherever a road or tram line crosses (the bridges and underpasses have no levels here) and laid
//   flush across the road at the level crossings (GEO.levelCrossings), and the 3 kV DC overhead line (contact and messenger wire, masts with cantilevers, portals over the yards)
// layoutTramInfrastructure(network) and layoutRailInfrastructure(network) are the pure placements (no three.js) that
// tests/tram-infra.test.cjs checks; the tram layout's `stops` list is the public one trams can dwell at.

const GAUGE = 1.435;
const HEAD_W = 0.07; // grooved rail head (Ri60-ish)
const GROOVE_W = 0.042;
const SW_TOP = 0.22; // city-grid.js sidewalk top
const PIECE = 4; // rails are laid as straight pieces up to this long, so they follow curbs and bends
const WIRE_Y = 5.8; // contact wire height
const SPAN_Y = 6.6; // span wires and cantilever arms
const STATION = 30; // support spacing along the track
// Track the OSM data keeps beyond the detail box (11.4 km of it, 11.38 km on a route) runs over the outskirts land, which
// has no land raster: city-config's isLand is false there. Outside the box the ground is the OUTSKIRTS rings minus
// OUTSKIRTS_HOLES (outskirtsLand). That is not every point: the Warta is the gap between two rings at Most Przemysła I
// (x 105-154, z 2964-2981, rails 1097/1098), where ~50 m of routed track crosses open water with no deck in the data.
const [BOX_X0, BOX_X1, BOX_Z0, BOX_Z1] = GEO.frame.detailBox;
const outsideBox = (x, z) => x <= BOX_X0 || x >= BOX_X1 || z <= BOX_Z0 || z >= BOX_Z1;
const ringBounds = (pts) => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  return { pts, x0, x1, z0, z1 };
};
const OUT_RINGS = OUTSKIRTS.map(ringBounds);
const OUT_HOLES = OUTSKIRTS_HOLES.map((h) => ({ outer: h.outer, ...ringBounds(h.ring) }));
const inRing = (r, x, z) => {
  if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) return false;
  let c = false;
  for (let i = 0, j = r.pts.length - 1; i < r.pts.length; j = i++) {
    const a = r.pts[i], b = r.pts[j];
    if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c;
  }
  return c;
};
const outskirtsLand = (x, z) => {
  for (let k = 0; k < OUT_RINGS.length; k++) {
    if (!inRing(OUT_RINGS[k], x, z)) continue;
    for (const h of OUT_HOLES) if (h.outer === k && inRing(h, x, z)) return false;
    return true;
  }
  return false;
};
// Tram rail pieces over outskirts water (no deck in the data) are laid on a plain concrete tram deck with side girders,
// the wire runs across it (user's choice, 2026-11-17; the alternative was a bare crossing).
const TRAM_DECK_W = 6.5;
const trackGround = (x, z) => (outsideBox(x, z) ? outskirtsLand(x, z) : isLand(x, z));
// A data-edge dead end gets a buffer stop just past the last rail piece. The tram graph stops a tram with its nose 1 m
// short of the end (trams.js endPad), so the 0.5 m setback keeps the body clear of the beam.
const BUFFER_SETBACK = 0.5;
// Geodata cuts a chain at every switch and crossing, so two chain endpoints this close are one junction, not two ends.
const BUFFER_JOIN = 1.5;
// Platforms keep this far from a car lane's centreline: road-network.js closes a lane when an obstacle box comes within
// LANE_CLEAR 1.2 m of it along both axes, which reaches ~1.7 m on a diagonal street
const LANE_KEEP = 1.75;
const TRACK_KEEP = 1.75; // poles & shelters keep this far from a track centreline (2.4 m car body + sway)
const LANE_HALF = 1.8; // road-network.js LANE_W / 2: the half width of a 3.6 m car lane
const SHELTER_HALF_LEN = 2.3; // 4.6 m roof at len 4.4, 0.1 m past the end panels
const SHELTER_HALF_DEPTH = 0.8; // roof front/back; the frame is 1.24 m deep
const SHELTER_EDGE = 0.05; // roof edge samples: the old 0.4 m grid missed a 0.08 m corner
const SHELTER_GRID = 0.8; // ...and this coarse interior grid
const SHELTER_EPS = 1e-3; // platform pieces overlap by 0.05 m; a boundary sample is still on the paving
const POLE_KEEP = 0.15; // a catenary pole centre stays this far outside the shelter roof footprint
const SHELTER_MARGIN = 0.3; // keep-out margin around the shelter roof footprint for all props, poles, trees & signs
const SHELTER_ACCESS = 1.2; // open-front (+z) access strip in front of the shelter
const POLE_RADIUS = 0.16; // catenary pole shaft radius
const PLATFORM_EDGE = 1.35; // track centreline to platform edge
const PLATFORM_W = 2.6;
const PLATFORM_L = 33; // a 32 m Moderus Gamma or Tramino
const PLATFORM_H = 0.25;
const OLD_TOWN_R = 900; // wall rosettes instead of poles on narrow streets this close to the Ratusz
// Mainline railway. The world is flat: every track lies at grade, dropped over open water (rail bridges have no deck)
// and wherever it meets a road or a tram line (see RAIL_ROAD_KEEP).
const RAIL_PIECE = 8; // straight pieces up to 8 m: a 300 m curve is 27 mm off the chord
// The shared RAIL_BED_W is the ballast foot; the 4 m top leaves a gap between 4.5 m track centres.
const RAIL_BED_TOP_W = 4;
const RAIL_SLEEPER = 2.6; // PS-94 concrete sleeper length
const RAIL_BED_TOP = 0.3;
const RAIL_BALLAST_LAYER = 0.004;
const RAIL_HEAD_H = 0.16; // 60E1 rail on its sleeper
// The railway crosses streets and tram lines on bridges and in underpasses, which the flat world has no levels for: a
// piece is cut when its centreline comes within RAIL_ROAD_KEEP of a roadway (the 2.5 m half bed + 1 m) or within
// RAIL_TRAM_KEEP of a tram track centreline (half bed + 1 m + the tram's 1.5 m swept body)
const RAIL_ROAD_KEEP = 3.5;
const RAIL_TRAM_KEEP = 5;
// Level crossings (GEO.levelCrossings): a run of road-cut pieces passing within RAIL_LEVEL_NEAR of one keeps its rails,
// flush with the road (RAIL_LEVEL_TOP) and with no end walls, so the fences simply end at the crossing
const RAIL_LEVEL_NEAR = 3;
const RAIL_LEVEL_TOP = 0.016;
const RAIL_END_H = 1.1; // concrete end wall where a bed is cut
// Corridor boundary along the outer edge of a track bundle: a concrete plinth with a 2 m welded-mesh fence, 1.1 m
// outside the bed's foot; a 1.2 m wall under the fence where a street, a block or open land (a car park, a plaza) lies
// beyond, the plinth alone between parallel bundles and along the water
const RAIL_FENCE_O = 3.6; // track centreline to the boundary
const RAIL_FENCE_H = 2;
const RAIL_PLINTH_H = 0.5;
const RAIL_WALL_H = 1.2;
const RAIL_FENCE_ROAD = 1; // the boundary keeps this far outside every roadway
const RAIL_STUB = 8; // run ends this close to another run end or an end wall's corner are joined by a stub
// The player's keep-out: every ground point within RAIL_KEEPOUT of a kept piece (just inside the boundary, so the fence
// collider stops a body first), plus the ground between two tracks too close for a boundary between them, on a 1 m
// raster
const RAIL_KEEPOUT = 3.4;
const KEEPOUT_TILE = 64; // raster tiles (1 m cells), stored only where there is corridor
const RAIL_WIRE_Y = 5.6; // PKP contact wire height
const RAIL_MESSENGER_Y = 7.0; // messenger wire at the supports
const RAIL_STATION = 55; // support spacing
const RAIL_KEEP = 2.6; // masts keep this far from every rail track centreline (structure gauge)
const RAIL_MAST_ROAD = 2; // ...this far outside every roadway
const RAIL_MAST_TRAM = 3; // ...and this far from every tram track centreline
const RAIL_ARM_REACH = 7; // a mast this close to the track takes a cantilever, else a portal spans the yard
const RAIL_PORTAL_REACH = 40; // per side
const RAMP_LEN = 160; // a viaduct's deck ramps up from the ground over this length (max slope < 6%)

// Keep the player's collision reader out of the layout's closure context: capturing its local tileKey also kept
// ~37 MB of construction grids alive. Only the 1 m raster is needed after buildTramInfrastructure returns.
function createRailCorridorTest(tiles) {
  return (x, z) => {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const key = ((ix >> 6) + 512) * 1024 + ((iz >> 6) + 512);
    const tile = tiles.get(key);
    return !!tile && tile[(ix & 63) + ((iz & 63) << 6)] === 1;
  };
}

// --- Track geometry ------------------------------------------------------------------------------------------------
// Tram tracks of GEO.rail (railIndex = index into GEO.rail), with cumulative arc length per point
function loadTracks(kind = 'tram') {
  const tracks = [];
  GEO.rail.forEach((r, railIndex) => {
    if (r.kind !== kind || r.pts.length < 4) return;
    const p = r.pts;
    const n = p.length / 2;
    const cum = new Float64Array(n);
    for (let k = 1; k < n; k++) cum[k] = cum[k - 1] + Math.hypot(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]);
    tracks.push({ railIndex, street: r.street, oneway: r.oneway, p, n, cum, len: cum[n - 1] });
  });
  return tracks;
}

// Point, unit tangent and segment at arc length s along a track (clamped)
function pointAt(tr, s) {
  const { p, cum, n } = tr;
  s = Math.max(0, Math.min(tr.len, s));
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  const L = cum[hi] - cum[lo] || 1;
  const t = (s - cum[lo]) / L;
  const dx = (p[2 * hi] - p[2 * lo]) / L;
  const dz = (p[2 * hi + 1] - p[2 * lo + 1]) / L;
  return { x: p[2 * lo] + (p[2 * hi] - p[2 * lo]) * t, z: p[2 * lo + 1] + (p[2 * hi + 1] - p[2 * lo + 1]) * t, dx, dz, k: lo };
}

// The rendered stop platform is a chain of straight 3 m boxes (buildTramInfrastructure below): each piece is a box whose
// long axis is the piece chord and whose width is the platform width. On a bend the pieces' outer edges leave a small
// notch between them; a roof over it stands on asphalt even when the ideal curved platform band contains it. Shelter
// placement and the audit both test these exact rectangles (docs/world.md, Shelter clearance).
function platformPieceRects(tr, platform) {
  const rects = [];
  if (!platform) return rects;
  const { s0, s1, o0, o1 } = platform;
  const n = Math.max(1, Math.ceil((s1 - s0) / 3));
  const om = (o0 + o1) / 2;
  const w = Math.abs(o1 - o0);
  for (let i = 0; i < n; i++) {
    const A = pointAt(tr, s0 + ((s1 - s0) * i) / n);
    const B = pointAt(tr, s0 + ((s1 - s0) * (i + 1)) / n);
    const len = Math.hypot(B.x - A.x, B.z - A.z);
    const dx = (B.x - A.x) / len;
    const dz = (B.z - A.z) / len;
    const mx = (A.x + B.x) / 2;
    const mz = (A.z + B.z) / 2;
    rects.push({
      x: mx - dz * om, z: mz + dx * om,
      hx: (len + 0.05) / 2, hz: w / 2, // the rendered box is len + 0.05 long and w across
      ux: dx, uz: dz, vx: -dz, vz: dx
    });
  }
  return rects;
}

// A point in an oriented rectangle `{ x, z, hx, hz, ux, uz, vx, vz }` (u along hx, v along hz)
function pointInRect(rect, x, z, pad = 0) {
  const dx = x - rect.x;
  const dz = z - rect.z;
  return Math.abs(dx * rect.ux + dz * rect.uz) <= rect.hx + pad &&
    Math.abs(dx * rect.vx + dz * rect.vz) <= rect.hz + pad;
}

// The rendered shelter: a 4.6 m roof (2.3 m half length at len 4.4) and a 1.6 m depth, including the advert panel.
function shelterRect(x, z, yaw, len) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  return { x, z, hx: SHELTER_HALF_LEN * len / 4.4, hz: SHELTER_HALF_DEPTH, ux: cs, uz: -sn, vx: sn, vz: cs };
}

// The roof/advert footprint samples: its perimeter every 0.05 m (where a roof can leave a platform) and a coarse
// interior grid for holes. The old 0.4 m grid and centreline-only road test missed the 2026-11-12 Kaponiera corner.
function shelterSamples(rect, edge = SHELTER_EDGE, grid = SHELTER_GRID) {
  const pts = [];
  const nx = Math.max(1, Math.ceil(2 * rect.hx / edge));
  const nz = Math.max(1, Math.ceil(2 * rect.hz / edge));
  for (let i = 0; i <= nx; i++) {
    const lx = -rect.hx + 2 * rect.hx * i / nx;
    pts.push([rect.x + rect.ux * lx - rect.vx * rect.hz, rect.z + rect.uz * lx - rect.vz * rect.hz]);
    pts.push([rect.x + rect.ux * lx + rect.vx * rect.hz, rect.z + rect.uz * lx + rect.vz * rect.hz]);
  }
  for (let j = 1; j < nz; j++) {
    const lz = -rect.hz + 2 * rect.hz * j / nz;
    pts.push([rect.x - rect.ux * rect.hx + rect.vx * lz, rect.z - rect.uz * rect.hx + rect.vz * lz]);
    pts.push([rect.x + rect.ux * rect.hx + rect.vx * lz, rect.z + rect.uz * rect.hx + rect.vz * lz]);
  }
  const gx = Math.max(1, Math.ceil(2 * rect.hx / grid));
  const gz = Math.max(1, Math.ceil(2 * rect.hz / grid));
  for (let i = 1; i < gx; i++) {
    for (let j = 1; j < gz; j++) {
      const lx = -rect.hx + 2 * rect.hx * i / gx;
      const lz = -rect.hz + 2 * rect.hz * j / gz;
      pts.push([rect.x + rect.ux * lx + rect.vx * lz, rect.z + rect.uz * lx + rect.vz * lz]);
    }
  }
  return pts;
}

// Raised ground under a shelter sample: a rendered platform piece (islands, including the tram reservation) or a raised
// sidewalk block (city-grid's curbs). Bridge footways are raised too, but no stop shelter reaches one (docs/world.md).
function shelterRaisedAt(x, z, pieces) {
  for (const r of pieces) if (pointInRect(r, x, z, SHELTER_EPS)) return true;
  return !!blockAt(x, z);
}

// A catenary pole centre inside the roof footprint plus POLE_KEEP (the backlog's 4.6 × 1.6 m plus 0.15 m)
function poleInShelterRect(rect, p, pad = POLE_KEEP) {
  const dx = p.x - rect.x;
  const dz = p.z - rect.z;
  return Math.abs(dx * rect.ux + dz * rect.uz) <= rect.hx + pad &&
    Math.abs(dx * rect.vx + dz * rect.vz) <= rect.hz + pad;
}

function makeObb(x, z, hx, hz, yaw = 0) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  return { x, z, hx, hz, ux: cs, uz: -sn, vx: sn, vz: cs };
}

function obbOverlap(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const uu = Math.abs(a.ux * b.ux + a.uz * b.uz), uv = Math.abs(a.ux * b.vx + a.uz * b.vz);
  const vu = Math.abs(a.vx * b.ux + a.vz * b.uz), vv = Math.abs(a.vx * b.vx + a.vz * b.vz);
  return Math.abs(dx * a.ux + dz * a.uz) < a.hx + b.hx * uu + b.hz * uv &&
    Math.abs(dx * a.vx + dz * a.vz) < a.hz + b.hx * vu + b.hz * vv &&
    Math.abs(dx * b.ux + dz * b.uz) < b.hx + a.hx * uu + a.hz * vu &&
    Math.abs(dx * b.vx + dz * b.vz) < b.hz + a.hx * uv + a.hz * vv;
}

function obbCircleOverlap(a, cx, cz, r) {
  const dx = cx - a.x, dz = cz - a.z;
  const lx = dx * a.ux + dz * a.uz;
  const lz = dx * a.vx + dz * a.vz;
  const qx = Math.max(-a.hx, Math.min(a.hx, lx));
  const qz = Math.max(-a.hz, Math.min(a.hz, lz));
  const rx = lx - qx, rz = lz - qz;
  return rx * rx + rz * rz < r * r;
}

function pointInPolyPts(x, z, pts) {
  let inside = false;
  for (let i = 0, n = pts.length, j = n - 2; i < n; j = i, i += 2) {
    const ax = pts[i], az = pts[i + 1], bx = pts[j], bz = pts[j + 1];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}

function polyCircleOverlap(pts, cx, cz, r) {
  if (pointInPolyPts(cx, cz, pts)) return true;
  const r2 = r * r;
  for (let i = 0, n = pts.length, j = n - 2; i < n; j = i, i += 2) {
    const ax = pts[j], az = pts[j + 1], dx = pts[i] - ax, dz = pts[i + 1] - az, L2 = dx * dx + dz * dz;
    const t = L2 ? Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / L2)) : 0;
    const ex = cx - ax - t * dx, ez = cz - az - t * dz;
    if (ex * ex + ez * ez < r2) return true;
  }
  return false;
}

function shelterZones(rect) {
  return {
    footMargin: { ...rect, hx: rect.hx + SHELTER_MARGIN, hz: rect.hz + SHELTER_MARGIN },
    accessZone: {
      ...rect,
      x: rect.x + rect.vx * (rect.hz + SHELTER_ACCESS * 0.5),
      z: rect.z + rect.vz * (rect.hz + SHELTER_ACCESS * 0.5),
      hz: SHELTER_ACCESS * 0.5
    }
  };
}

/**
 * Shared spatial keep-out index for all tram shelters (footprint + 0.3 m margin + 1.2 m open-front access strip).
 * Used by street-details.js placers (lamps, curbside props, kiosks, trees, runtime signals) and tram-infra.js.
 */
function createShelterKeepout(stops) {
  const CELL = 16;
  const cells = new Map();
  const key = (ix, iz) => ix * 100003 + iz;
  const fileIn = (map, x, z, r, entry) => {
    for (let ix = Math.floor((x - r) / CELL); ix <= Math.floor((x + r) / CELL); ix++) {
      for (let iz = Math.floor((z - r) / CELL); iz <= Math.floor((z + r) / CELL); iz++) {
        const k = key(ix, iz);
        const list = map.get(k);
        if (list) list.push(entry);
        else map.set(k, [entry]);
      }
    }
  };
  for (const st of stops || []) {
    if (st.shelter) {
      const rect = shelterRect(st.shelter.x, st.shelter.z, st.shelter.yaw, st.shelter.len);
      const { footMargin, accessZone } = shelterZones(rect);
      const r = Math.hypot(rect.hx + SHELTER_MARGIN, rect.hz + SHELTER_MARGIN + SHELTER_ACCESS) + 0.5;
      fileIn(cells, rect.x, rect.z, r, { footMargin, accessZone, stamp: 0 });
    }
    if (st.machine) {
      fileIn(cells, st.machine.x, st.machine.z, 0.5, { obb: makeObb(st.machine.x, st.machine.z, 0.31, 0.24, st.machine.yaw || 0), stamp: 0 });
    }
    if (st.sign) {
      fileIn(cells, st.sign.x, st.sign.z, 0.2, { x: st.sign.x, z: st.sign.z, r: 0.08, stamp: 0 });
    }
  }
  let queryId = 0;
  const isClear = (x, z, r = 0) => {
    const q = ++queryId;
    const pad = r;
    const ix0 = Math.floor((x - pad) / CELL), ix1 = Math.floor((x + pad) / CELL);
    const iz0 = Math.floor((z - pad) / CELL), iz1 = Math.floor((z + pad) / CELL);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const list = cells.get(key(ix, iz));
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.stamp === q) continue;
        e.stamp = q;
        if (e.footMargin ? (obbCircleOverlap(e.footMargin, x, z, r) || obbCircleOverlap(e.accessZone, x, z, r))
          : e.obb ? obbCircleOverlap(e.obb, x, z, r) : Math.hypot(x - e.x, z - e.z) < r + e.r) return false;
      }
    }
    return true;
  };
  const isRectClear = (x, z, hx, hz, yaw = 0) => {
    let obb = null;
    const q = ++queryId;
    const pad = Math.hypot(hx, hz);
    const ix0 = Math.floor((x - pad) / CELL), ix1 = Math.floor((x + pad) / CELL);
    const iz0 = Math.floor((z - pad) / CELL), iz1 = Math.floor((z + pad) / CELL);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const list = cells.get(key(ix, iz));
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.stamp === q) continue;
        e.stamp = q;
        if (!obb) obb = makeObb(x, z, hx, hz, yaw);
        if (e.footMargin ? (obbOverlap(e.footMargin, obb) || obbOverlap(e.accessZone, obb))
          : e.obb ? obbOverlap(e.obb, obb) : obbCircleOverlap(obb, e.x, e.z, e.r)) return false;
      }
    }
    return true;
  };
  return { isClear, isRectClear };
}

// All decks protect tall furniture; a track station qualifies for a hanger only where it lies under a deck.
function createCanopyKeepout(canopies) {
  const entries = (canopies || []).map((c) => ({
    source: c, pts: c.pts, rect: makeObb(c.cx, c.cz, c.w / 2, c.d / 2, -c.ang), clearance: c.clearance
  }));
  const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  const cells = new Map();
  const key = (x, z) => x + ',' + z;
  for (const c of entries) {
    const a = c.rect, rx = Math.abs(a.ux) * a.hx + Math.abs(a.vx) * a.hz;
    const rz = Math.abs(a.uz) * a.hx + Math.abs(a.vz) * a.hz;
    for (let ix = Math.floor((a.x - rx) / 64); ix <= Math.floor((a.x + rx) / 64); ix++) {
      for (let iz = Math.floor((a.z - rz) / 64); iz <= Math.floor((a.z + rz) / 64); iz++) {
        const k = key(ix, iz);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(c);
      }
    }
    bounds.minX = Math.min(bounds.minX, a.x - rx); bounds.maxX = Math.max(bounds.maxX, a.x + rx);
    bounds.minZ = Math.min(bounds.minZ, a.z - rz); bounds.maxZ = Math.max(bounds.maxZ, a.z + rz);
  }
  const at = (x, z, r = 0.001, top = Infinity) => {
    if (x + r < bounds.minX || x - r > bounds.maxX || z + r < bounds.minZ || z - r > bounds.maxZ) return null;
    let best = null;
    for (let ix = Math.floor((x - r) / 64); ix <= Math.floor((x + r) / 64); ix++) {
      for (let iz = Math.floor((z - r) / 64); iz <= Math.floor((z + r) / 64); iz++) {
        for (const c of cells.get(key(ix, iz)) || []) {
          if (top > c.clearance && (!best || c.clearance > best.clearance) &&
              (c.pts?.length ? polyCircleOverlap(c.pts, x, z, r) : obbCircleOverlap(c.rect, x, z, r))) best = c;
        }
      }
    }
    return best;
  };
  return { at, canopies: entries.map((c) => c.source), isClear: (x, z, r, top = Infinity) => !at(x, z, r, top) };
}

// Every layout caller supplies its built city grid; mapped trees remain part of the same input recipe.
function tramLayoutInputs(grid) {
  return { propColliders: grid?.propColliders || [], osmTrees: OSM_TREES, gardenTrees: TEATR_POLSKI_GARDEN_TREES };
}

// Uniform grid of line segments for nearest-segment queries. `walk` files each segment only in the cells it crosses
// (cheaper for a long diagonal, and exact for nearest queries); the default bbox filing keeps the cell-major
// insertion order that `crossing` exposes (the dropper arrays of the tram/rail layouts are order-sensitive).
function segmentGrid(cell = 24, walk = false) {
  const cells = new Map();
  const key = (ix, iz) => ix * 100003 + iz;
  const put = (ix, iz, sg) => {
    const k = key(ix, iz);
    const list = cells.get(k);
    if (list) list.push(sg);
    else cells.set(k, [sg]);
  };
  let stamp = 0; // query counter: a segment spanning several cells is visited once per query (cheaper than a Set)
  return {
    add(ax, az, bx, bz, data) {
      const seg = {
        ax, az, bx, bz, data, _q: 0,
        x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz)
      };
      if (!walk) {
        for (let ix = Math.floor(seg.x0 / cell); ix <= Math.floor(seg.x1 / cell); ix++) {
          for (let iz = Math.floor(seg.z0 / cell); iz <= Math.floor(seg.z1 / cell); iz++) put(ix, iz, seg);
        }
        return;
      }
      // File the cells the segment actually passes through, not its whole bounding box: a 300 m diagonal track spans
      // ~150 bbox cells at 24 m but crosses only ~18. `add` was 310 ms of the 2026-11-11 headless rail layout. A
      // segment within r of a query point crosses the query box and therefore one of its cells; the 1 µm pad covers
      // an endpoint on a cell boundary.
      const gx0 = Math.floor((seg.x0 - 1e-6) / cell), gx1 = Math.floor((seg.x1 + 1e-6) / cell);
      const gz0 = Math.floor((seg.z0 - 1e-6) / cell), gz1 = Math.floor((seg.z1 + 1e-6) / cell);
      // A vertical segment has no slope to follow; file its column (or the two columns its boundary splits into).
      if (bx === ax) {
        for (let ix = gx0; ix <= gx1; ix++) {
          for (let iz = gz0; iz <= gz1; iz++) put(ix, iz, seg);
        }
        return;
      }
      if (gx0 === gx1) {
        for (let iz = gz0; iz <= gz1; iz++) put(gx0, iz, seg);
        return;
      }
      const slope = (bz - az) / (bx - ax);
      for (let ix = gx0; ix <= gx1; ix++) {
        const x0 = Math.max(seg.x0, ix * cell), x1 = Math.min(seg.x1, (ix + 1) * cell);
        const z0 = az + (x0 - ax) * slope, z1 = az + (x1 - ax) * slope;
        const lo = Math.min(z0, z1), hi = Math.max(z0, z1);
        for (let iz = Math.floor((lo - 1e-6) / cell); iz <= Math.floor((hi + 1e-6) / cell); iz++) put(ix, iz, seg);
      }
    },
    // Nearest segment within r of (x, z) passing `accept`: { seg, d, t, qx, qz } or null
    nearest(x, z, r, accept) {
      let bestSeg = null;
      let bestD = r;
      let bestD2 = r * r;
      let bestT = 0, bestQx = 0, bestQz = 0;
      let lim = bestD + 1e-9;
      let bestD2Lim = bestD2 * (1 + 1e-12);
      const ix0 = Math.floor((x - r) / cell), ix1 = Math.floor((x + r) / cell);
      const iz0 = Math.floor((z - r) / cell), iz1 = Math.floor((z + r) / cell);
      if (ix0 === ix1 && iz0 === iz1) {
        const list = cells.get(ix0 * 100003 + iz0);
        if (!list) return null;
        for (let i = 0; i < list.length; i++) {
          const sg = list[i];
          if (accept && !accept(sg)) continue;
          // a cell holds every segment whose bbox meets it, most of them farther than the best found so far: the
          // bbox grown by bestD rejects those without the segment arithmetic (laneGrid: 8.16 M candidates for 215 k
          // queries in the 2026-11-11 headless tram layout, 38 per query)
          if (x < sg.x0 - lim || x > sg.x1 + lim || z < sg.z0 - lim || z > sg.z1 + lim) continue;
          const ex = sg.bx - sg.ax;
          const ez = sg.bz - sg.az;
          const t = Math.max(0, Math.min(1, ((x - sg.ax) * ex + (z - sg.az) * ez) / (ex * ex + ez * ez || 1)));
          const qx = sg.ax + ex * t;
          const qz = sg.az + ez * t;
          const dx = qx - x, dz = qz - z;
          const d2 = dx * dx + dz * dz;
          if (d2 > bestD2Lim) continue;
          const d = Math.hypot(dx, dz);
          if (d < bestD) {
            bestD = d;
            bestD2 = d * d;
            lim = d + 1e-9;
            bestD2Lim = bestD2 * (1 + 1e-12);
            bestSeg = sg;
            bestT = t;
            bestQx = qx;
            bestQz = qz;
          }
        }
        return bestSeg ? { seg: bestSeg, d: bestD, t: bestT, qx: bestQx, qz: bestQz } : null;
      }
      const q = ++stamp;
      for (let ix = ix0; ix <= ix1; ix++) {
        const row = ix * 100003;
        for (let iz = iz0; iz <= iz1; iz++) {
          const list = cells.get(row + iz);
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const sg = list[i];
            if (sg._q === q) continue;
            sg._q = q;
            if (accept && !accept(sg)) continue;
            const lim = bestD + 1e-9;
            if (x < sg.x0 - lim || x > sg.x1 + lim || z < sg.z0 - lim || z > sg.z1 + lim) continue;
            const ex = sg.bx - sg.ax;
            const ez = sg.bz - sg.az;
            const t = Math.max(0, Math.min(1, ((x - sg.ax) * ex + (z - sg.az) * ez) / (ex * ex + ez * ez || 1)));
            const qx = sg.ax + ex * t;
            const qz = sg.az + ez * t;
            const dx = qx - x, dz = qz - z;
            const d2 = dx * dx + dz * dz;
            if (d2 > bestD2Lim) continue;
            const d = Math.hypot(dx, dz);
            if (d < bestD) {
              bestD = d;
              bestD2 = d * d;
              bestD2Lim = bestD2 * (1 + 1e-12);
              bestSeg = sg;
              bestT = t;
              bestQx = qx;
              bestQz = qz;
            }
          }
        }
      }
      return bestSeg ? { seg: bestSeg, d: bestD, t: bestT, qx: bestQx, qz: bestQz } : null;
    },
    nearestDist(x, z, r, accept) {
      let bestD = r;
      let bestD2 = r * r;
      let lim = bestD + 1e-9;
      let bestD2Lim = bestD2 * (1 + 1e-12);
      const ix0 = Math.floor((x - r) / cell), ix1 = Math.floor((x + r) / cell);
      const iz0 = Math.floor((z - r) / cell), iz1 = Math.floor((z + r) / cell);
      if (ix0 === ix1 && iz0 === iz1) {
        const list = cells.get(ix0 * 100003 + iz0);
        if (!list) return bestD;
        for (let i = 0; i < list.length; i++) {
          const sg = list[i];
          if (accept && !accept(sg)) continue;
          if (x < sg.x0 - lim || x > sg.x1 + lim || z < sg.z0 - lim || z > sg.z1 + lim) continue;
          const ex = sg.bx - sg.ax;
          const ez = sg.bz - sg.az;
          const t = Math.max(0, Math.min(1, ((x - sg.ax) * ex + (z - sg.az) * ez) / (ex * ex + ez * ez || 1)));
          const dx = sg.ax + ex * t - x;
          const dz = sg.az + ez * t - z;
          const d2 = dx * dx + dz * dz;
          if (d2 > bestD2Lim) continue;
          const d = Math.hypot(dx, dz);
          if (d < bestD) {
            bestD = d;
            bestD2 = d * d;
            lim = d + 1e-9;
            bestD2Lim = bestD2 * (1 + 1e-12);
          }
        }
        return bestD;
      }
      const q = ++stamp;
      for (let ix = ix0; ix <= ix1; ix++) {
        const row = ix * 100003;
        for (let iz = iz0; iz <= iz1; iz++) {
          const list = cells.get(row + iz);
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const sg = list[i];
            if (sg._q === q) continue;
            sg._q = q;
            if (accept && !accept(sg)) continue;
            const lim = bestD + 1e-9;
            if (x < sg.x0 - lim || x > sg.x1 + lim || z < sg.z0 - lim || z > sg.z1 + lim) continue;
            const ex = sg.bx - sg.ax;
            const ez = sg.bz - sg.az;
            const t = Math.max(0, Math.min(1, ((x - sg.ax) * ex + (z - sg.az) * ez) / (ex * ex + ez * ez || 1)));
            const dx = sg.ax + ex * t - x;
            const dz = sg.az + ez * t - z;
            const d2 = dx * dx + dz * dz;
            if (d2 > bestD2Lim) continue;
            const d = Math.hypot(dx, dz);
            if (d < bestD) {
              bestD = d;
              bestD2 = d * d;
              bestD2Lim = bestD2 * (1 + 1e-12);
            }
          }
        }
      }
      return bestD;
    },
    within(x, z, r, accept) {
      const r2 = r * r;
      const lo2 = r2 * (1 - 1e-12), hi2 = r2 * (1 + 1e-12);
      const lim = r + 2e-9;
      const xLo = x - lim, xHi = x + lim, zLo = z - lim, zHi = z + lim;
      const ix0 = Math.floor((x - r) / cell), ix1 = Math.floor((x + r) / cell);
      const iz0 = Math.floor((z - r) / cell), iz1 = Math.floor((z + r) / cell);
      if (accept) {
        if (ix0 === ix1 && iz0 === iz1) {
          const list = cells.get(ix0 * 100003 + iz0);
          if (!list) return false;
          for (let i = 0, len = list.length; i < len; i++) {
            const sg = list[i];
            if (sg.x0 > xHi || sg.x1 < xLo || sg.z0 > zHi || sg.z1 < zLo) continue;
            if (!accept(sg)) continue;
            const ex = sg.bx - sg.ax;
            const ez = sg.bz - sg.az;
            const t = Math.max(0, Math.min(1, ((x - sg.ax) * ex + (z - sg.az) * ez) / (ex * ex + ez * ez || 1)));
            const dx = sg.ax + ex * t - x;
            const dz = sg.az + ez * t - z;
            const d2 = dx * dx + dz * dz;
            if (d2 < lo2) return true;
            if (d2 <= hi2 && Math.hypot(dx, dz) < r) return true;
          }
          return false;
        }
        const q = ++stamp;
        for (let ix = ix0; ix <= ix1; ix++) {
          const row = ix * 100003;
          for (let iz = iz0; iz <= iz1; iz++) {
            const list = cells.get(row + iz);
            if (!list) continue;
            for (let i = 0, len = list.length; i < len; i++) {
              const sg = list[i];
              if (sg.x0 > xHi || sg.x1 < xLo || sg.z0 > zHi || sg.z1 < zLo) continue;
              if (sg._q === q) continue;
              sg._q = q;
              if (!accept(sg)) continue;
              const ex = sg.bx - sg.ax;
              const ez = sg.bz - sg.az;
              const t = Math.max(0, Math.min(1, ((x - sg.ax) * ex + (z - sg.az) * ez) / (ex * ex + ez * ez || 1)));
              const dx = sg.ax + ex * t - x;
              const dz = sg.az + ez * t - z;
              const d2 = dx * dx + dz * dz;
              if (d2 < lo2) return true;
              if (d2 <= hi2 && Math.hypot(dx, dz) < r) return true;
            }
          }
        }
        return false;
      }
      if (ix0 === ix1 && iz0 === iz1) {
        const list = cells.get(ix0 * 100003 + iz0);
        if (!list) return false;
        for (let i = 0, len = list.length; i < len; i++) {
          const sg = list[i];
          if (sg.x0 > xHi || sg.x1 < xLo || sg.z0 > zHi || sg.z1 < zLo) continue;
          const ex = sg.bx - sg.ax;
          const ez = sg.bz - sg.az;
          const t = Math.max(0, Math.min(1, ((x - sg.ax) * ex + (z - sg.az) * ez) / (ex * ex + ez * ez || 1)));
          const dx = sg.ax + ex * t - x;
          const dz = sg.az + ez * t - z;
          const d2 = dx * dx + dz * dz;
          if (d2 < lo2) return true;
          if (d2 <= hi2 && Math.hypot(dx, dz) < r) return true;
        }
        return false;
      }
      const q = ++stamp;
      for (let ix = ix0; ix <= ix1; ix++) {
        const row = ix * 100003;
        for (let iz = iz0; iz <= iz1; iz++) {
          const list = cells.get(row + iz);
          if (!list) continue;
          for (let i = 0, len = list.length; i < len; i++) {
            const sg = list[i];
            if (sg.x0 > xHi || sg.x1 < xLo || sg.z0 > zHi || sg.z1 < zLo) continue;
            if (sg._q === q) continue;
            sg._q = q;
            const ex = sg.bx - sg.ax;
            const ez = sg.bz - sg.az;
            const t = Math.max(0, Math.min(1, ((x - sg.ax) * ex + (z - sg.az) * ez) / (ex * ex + ez * ez || 1)));
            const dx = sg.ax + ex * t - x;
            const dz = sg.az + ez * t - z;
            const d2 = dx * dx + dz * dz;
            if (d2 < lo2) return true;
            if (d2 <= hi2 && Math.hypot(dx, dz) < r) return true;
          }
        }
      }
      return false;
    },
    // Every segment crossing the segment a-b: [{ seg, x, z }]
    crossing(ax, az, bx, bz) {
      const out = [];
      const q = ++stamp;
      for (let ix = Math.floor(Math.min(ax, bx) / cell); ix <= Math.floor(Math.max(ax, bx) / cell); ix++) {
        for (let iz = Math.floor(Math.min(az, bz) / cell); iz <= Math.floor(Math.max(az, bz) / cell); iz++) {
          for (const sg of cells.get(key(ix, iz)) || []) {
            if (sg._q === q) continue;
            sg._q = q;
            const rx = bx - ax;
            const rz = bz - az;
            const sx = sg.bx - sg.ax;
            const sz = sg.bz - sg.az;
            const den = rx * sz - rz * sx;
            if (Math.abs(den) < 1e-9) continue;
            const t = ((sg.ax - ax) * sz - (sg.az - az) * sx) / den;
            const u = ((sg.ax - ax) * rz - (sg.az - az) * rx) / den;
            if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push({ seg: sg, x: ax + rx * t, z: az + rz * t });
          }
        }
      }
      return out;
    }
  };
}

// Compact CSR typed-array segment grid for build-once `laneDistance` (191 k lane/curve segments, no `data`/`accept`/
// `crossing`): avoids 383 k JS segment objects and ~300 k cell arrays across the tram and rail builds.
function flatSegmentGrid(cell = 32) {
  let segCap = 4096, segCount = 0;
  let pts = new Float64Array(segCap * 4);
  let bbox = new Float64Array(segCap * 4);
  let entryCap = 8192, entryCount = 0;
  let cellIx = new Int32Array(entryCap);
  let cellIz = new Int32Array(entryCap);
  let cellSeg = new Int32Array(entryCap);
  let minIx = Infinity, maxIx = -Infinity, minIz = Infinity, maxIz = -Infinity;
  let compiled = false, useFlat = false;
  let spanX = 0, spanZ = 0, grid = null, cellsMap = null;
  let starts = null, ids = null, stamp = null, stampCounter = 0;

  const pushCell = (ix, iz, id) => {
    if (entryCount === entryCap) {
      entryCap *= 2;
      const nix = new Int32Array(entryCap); nix.set(cellIx); cellIx = nix;
      const niz = new Int32Array(entryCap); niz.set(cellIz); cellIz = niz;
      const nseg = new Int32Array(entryCap); nseg.set(cellSeg); cellSeg = nseg;
    }
    cellIx[entryCount] = ix;
    cellIz[entryCount] = iz;
    cellSeg[entryCount] = id;
    entryCount++;
    if (ix < minIx) minIx = ix;
    if (ix > maxIx) maxIx = ix;
    if (iz < minIz) minIz = iz;
    if (iz > maxIz) maxIz = iz;
  };

  const compile = () => {
    compiled = true;
    if (pts.length > segCount * 4) {
      pts = pts.slice(0, segCount * 4);
      bbox = bbox.slice(0, segCount * 4);
    }
    stamp = new Int32Array(segCount);
    if (!entryCount) {
      cellIx = cellIz = cellSeg = null;
      return;
    }
    spanX = maxIx - minIx + 1;
    spanZ = maxIz - minIz + 1;
    let numBuckets = 0;
    const entryBucket = new Int32Array(entryCount);
    if (spanX > 0 && spanZ > 0 && spanX * spanZ <= 2000000) {
      useFlat = true;
      grid = new Int32Array(spanX * spanZ).fill(-1);
      for (let e = 0; e < entryCount; e++) {
        const gi = (cellIx[e] - minIx) * spanZ + (cellIz[e] - minIz);
        let b = grid[gi];
        if (b < 0) grid[gi] = b = numBuckets++;
        entryBucket[e] = b;
      }
    } else {
      cellsMap = new Map();
      for (let e = 0; e < entryCount; e++) {
        const k = cellIx[e] * 100003 + cellIz[e];
        let b = cellsMap.get(k);
        if (b === undefined) { b = numBuckets++; cellsMap.set(k, b); }
        entryBucket[e] = b;
      }
    }
    starts = new Int32Array(numBuckets + 1);
    for (let e = 0; e < entryCount; e++) starts[entryBucket[e] + 1]++;
    for (let b = 0; b < numBuckets; b++) starts[b + 1] += starts[b];
    ids = new Int32Array(entryCount);
    const cursor = starts.slice(0, numBuckets);
    for (let e = 0; e < entryCount; e++) ids[cursor[entryBucket[e]]++] = cellSeg[e] * 4;
    cellIx = cellIz = cellSeg = null;
  };

  return {
    add(ax, az, bx, bz) {
      if (segCount === segCap) {
        segCap *= 2;
        const np = new Float64Array(segCap * 4); np.set(pts); pts = np;
        const nb = new Float64Array(segCap * 4); nb.set(bbox); bbox = nb;
      }
      const id = segCount++;
      const o = id * 4;
      const x0 = ax < bx ? ax : bx, x1 = ax > bx ? ax : bx;
      const z0 = az < bz ? az : bz, z1 = az > bz ? az : bz;
      pts[o] = ax; pts[o + 1] = az; pts[o + 2] = bx; pts[o + 3] = bz;
      bbox[o] = x0; bbox[o + 1] = x1; bbox[o + 2] = z0; bbox[o + 3] = z1;
      const gx0 = Math.floor((x0 - 1e-6) / cell), gx1 = Math.floor((x1 + 1e-6) / cell);
      const gz0 = Math.floor((z0 - 1e-6) / cell), gz1 = Math.floor((z1 + 1e-6) / cell);
      if (bx === ax) {
        for (let ix = gx0; ix <= gx1; ix++) {
          for (let iz = gz0; iz <= gz1; iz++) pushCell(ix, iz, id);
        }
        return;
      }
      if (gx0 === gx1) {
        for (let iz = gz0; iz <= gz1; iz++) pushCell(gx0, iz, id);
        return;
      }
      const slope = (bz - az) / (bx - ax);
      for (let ix = gx0; ix <= gx1; ix++) {
        const sx0 = Math.max(x0, ix * cell), sx1 = Math.min(x1, (ix + 1) * cell);
        const sz0 = az + (sx0 - ax) * slope, sz1 = az + (sx1 - ax) * slope;
        const lo = sz0 < sz1 ? sz0 : sz1, hi = sz0 > sz1 ? sz0 : sz1;
        for (let iz = Math.floor((lo - 1e-6) / cell); iz <= Math.floor((hi + 1e-6) / cell); iz++) pushCell(ix, iz, id);
      }
    },
    within(x, z, r) {
      if (!compiled) compile();
      if (!segCount) return false;
      const ix0 = Math.floor((x - r) / cell), ix1 = Math.floor((x + r) / cell);
      const iz0 = Math.floor((z - r) / cell), iz1 = Math.floor((z + r) / cell);
      if (ix1 < minIx || ix0 > maxIx || iz1 < minIz || iz0 > maxIz) return false;
      const r2 = r * r;
      const lo2 = r2 * (1 - 1e-12), hi2 = r2 * (1 + 1e-12);
      const lim = r + 2e-9;
      const xLo = x - lim, xHi = x + lim, zLo = z - lim, zHi = z + lim;
      if (useFlat) {
        if (ix0 === ix1 && iz0 === iz1) {
          const b = grid[(ix0 - minIx) * spanZ + (iz0 - minIz)];
          if (b < 0) return false;
          for (let k = starts[b], end = starts[b + 1]; k < end; k++) {
            const o = ids[k];
            if (bbox[o] > xHi || bbox[o + 1] < xLo || bbox[o + 2] > zHi || bbox[o + 3] < zLo) continue;
            const ax = pts[o], az = pts[o + 1], ex = pts[o + 2] - ax, ez = pts[o + 3] - az;
            const dot = (x - ax) * ex + (z - az) * ez;
            let dx, dz;
            if (dot <= 0) {
              dx = ax - x;
              dz = az - z;
            } else {
              const l2 = ex * ex + ez * ez;
              if (dot >= l2) {
                dx = ax + ex - x;
                dz = az + ez - z;
              } else {
                const t = dot / l2;
                dx = ax + ex * t - x;
                dz = az + ez * t - z;
              }
            }
            const d2 = dx * dx + dz * dz;
            if (d2 < lo2) return true;
            if (d2 <= hi2 && Math.hypot(dx, dz) < r) return true;
          }
          return false;
        }
        const q = ++stampCounter;
        const xStart = ix0 < minIx ? minIx : ix0, xEnd = ix1 > maxIx ? maxIx : ix1;
        const zStart = iz0 < minIz ? minIz : iz0, zEnd = iz1 > maxIz ? maxIz : iz1;
        for (let ix = xStart; ix <= xEnd; ix++) {
          const row = (ix - minIx) * spanZ - minIz;
          for (let iz = zStart; iz <= zEnd; iz++) {
            const b = grid[row + iz];
            if (b < 0) continue;
            for (let k = starts[b], end = starts[b + 1]; k < end; k++) {
              const o = ids[k];
              if (bbox[o] > xHi || bbox[o + 1] < xLo || bbox[o + 2] > zHi || bbox[o + 3] < zLo) continue;
              const id = o >> 2;
              if (stamp[id] === q) continue;
              stamp[id] = q;
              const ax = pts[o], az = pts[o + 1], ex = pts[o + 2] - ax, ez = pts[o + 3] - az;
              const dot = (x - ax) * ex + (z - az) * ez;
              let dx, dz;
              if (dot <= 0) {
                dx = ax - x;
                dz = az - z;
              } else {
                const l2 = ex * ex + ez * ez;
                if (dot >= l2) {
                  dx = ax + ex - x;
                  dz = az + ez - z;
                } else {
                  const t = dot / l2;
                  dx = ax + ex * t - x;
                  dz = az + ez * t - z;
                }
              }
              const d2 = dx * dx + dz * dz;
              if (d2 < lo2) return true;
              if (d2 <= hi2 && Math.hypot(dx, dz) < r) return true;
            }
          }
        }
        return false;
      }
      if (ix0 === ix1 && iz0 === iz1) {
        const b = cellsMap.get(ix0 * 100003 + iz0);
        if (b === undefined) return false;
        for (let k = starts[b], end = starts[b + 1]; k < end; k++) {
          const o = ids[k];
          if (bbox[o] > xHi || bbox[o + 1] < xLo || bbox[o + 2] > zHi || bbox[o + 3] < zLo) continue;
          const ax = pts[o], az = pts[o + 1], ex = pts[o + 2] - ax, ez = pts[o + 3] - az;
          const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
          const dx = ax + ex * t - x, dz = az + ez * t - z;
          const d2 = dx * dx + dz * dz;
          if (d2 < lo2) return true;
          if (d2 <= hi2 && Math.hypot(dx, dz) < r) return true;
        }
        return false;
      }
      const q = ++stampCounter;
      for (let ix = ix0; ix <= ix1; ix++) {
        const row = ix * 100003;
        for (let iz = iz0; iz <= iz1; iz++) {
          const b = cellsMap.get(row + iz);
          if (b === undefined) continue;
          for (let k = starts[b], end = starts[b + 1]; k < end; k++) {
            const o = ids[k];
            if (bbox[o] > xHi || bbox[o + 1] < xLo || bbox[o + 2] > zHi || bbox[o + 3] < zLo) continue;
            const id = o >> 2;
            if (stamp[id] === q) continue;
            stamp[id] = q;
            const ax = pts[o], az = pts[o + 1], ex = pts[o + 2] - ax, ez = pts[o + 3] - az;
            const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
            const dx = ax + ex * t - x, dz = az + ez * t - z;
            const d2 = dx * dx + dz * dz;
            if (d2 < lo2) return true;
            if (d2 <= hi2 && Math.hypot(dx, dz) < r) return true;
          }
        }
      }
      return false;
    },
    nearestDist(x, z, r) {
      if (!compiled) compile();
      let bestD = r;
      if (!segCount) return bestD;
      const ix0 = Math.floor((x - r) / cell), ix1 = Math.floor((x + r) / cell);
      const iz0 = Math.floor((z - r) / cell), iz1 = Math.floor((z + r) / cell);
      if (ix1 < minIx || ix0 > maxIx || iz1 < minIz || iz0 > maxIz) return bestD;
      let bestD2 = r * r;
      let lim = bestD + 1e-9;
      let bestD2Lim = bestD2 * (1 + 1e-12);
      if (ix0 === ix1 && iz0 === iz1) {
        const b = useFlat ? grid[(ix0 - minIx) * spanZ + (iz0 - minIz)] : cellsMap.get(ix0 * 100003 + iz0);
        if (b === undefined || b < 0) return bestD;
        for (let k = starts[b], end = starts[b + 1]; k < end; k++) {
          const o = ids[k];
          if (x < bbox[o] - lim || x > bbox[o + 1] + lim || z < bbox[o + 2] - lim || z > bbox[o + 3] + lim) continue;
          const ax = pts[o], az = pts[o + 1], ex = pts[o + 2] - ax, ez = pts[o + 3] - az;
          const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
          const dx = ax + ex * t - x, dz = az + ez * t - z;
          const d2 = dx * dx + dz * dz;
          if (d2 > bestD2Lim) continue;
          const d = Math.hypot(dx, dz);
          if (d < bestD) {
            bestD = d;
            bestD2 = d * d;
            lim = d + 1e-9;
            bestD2Lim = bestD2 * (1 + 1e-12);
          }
        }
        return bestD;
      }
      const q = ++stampCounter;
      const xStart = useFlat && ix0 < minIx ? minIx : ix0, xEnd = useFlat && ix1 > maxIx ? maxIx : ix1;
      const zStart = useFlat && iz0 < minIz ? minIz : iz0, zEnd = useFlat && iz1 > maxIz ? maxIz : iz1;
      for (let ix = xStart; ix <= xEnd; ix++) {
        const row = useFlat ? (ix - minIx) * spanZ - minIz : ix * 100003;
        for (let iz = zStart; iz <= zEnd; iz++) {
          const b = useFlat ? grid[row + iz] : cellsMap.get(row + iz);
          if (b === undefined || b < 0) continue;
          for (let k = starts[b], end = starts[b + 1]; k < end; k++) {
            const o = ids[k], id = o >> 2;
            if (stamp[id] === q) continue;
            stamp[id] = q;
            const curLim = bestD + 1e-9;
            if (x < bbox[o] - curLim || x > bbox[o + 1] + curLim || z < bbox[o + 2] - curLim || z > bbox[o + 3] + curLim) continue;
            const ax = pts[o], az = pts[o + 1], ex = pts[o + 2] - ax, ez = pts[o + 3] - az;
            const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
            const dx = ax + ex * t - x, dz = az + ez * t - z;
            const d2 = dx * dx + dz * dz;
            if (d2 > bestD2Lim) continue;
            const d = Math.hypot(dx, dz);
            if (d < bestD) {
              bestD = d;
              bestD2 = d * d;
              bestD2Lim = bestD2 * (1 + 1e-12);
            }
          }
        }
      }
      return bestD;
    }
  };
}

// Distance to the nearest car lane centreline (capped at r): every lane of every street the network paints (the drivable
// set before its connectivity filter, so streets traffic doesn't use count as roadway too), and the curves traffic
// turns along through the junctions (8 chords each): poles kept 2 m off the straight lanes alone stood on 15 turns
function laneDistance(network) {
  const laneGrid = flatSegmentGrid(32);
  const shiftAt = network && network.laneShiftAt;
  for (const e of (network && (network.paintEdges || network.edges)) || []) {
    const span = e.span ?? e.len;
    for (const o of e.lanes) {
      const steps = shiftAt && e.laneShift ? Math.max(1, Math.ceil(span / 8)) : 1;
      let ax = e.x0 + e.rx * (o + (shiftAt ? shiftAt(e, 0) : 0));
      let az = e.z0 + e.rz * (o + (shiftAt ? shiftAt(e, 0) : 0));
      for (let k = 1; k <= steps; k++) {
        const s = (span * k) / steps;
        const off = o + (shiftAt ? shiftAt(e, s) : 0);
        const bx = e.x0 + e.dx * s + e.rx * off, bz = e.z0 + e.dz * s + e.rz * off;
        laneGrid.add(ax, az, bx, bz);
        ax = bx;
        az = bz;
      }
    }
  }
  if (network && network.connector && network.curvePoint) {
    const p = { x: 0, z: 0, dx: 0, dz: 0 };
    for (const e of network.edges) {
      for (const m of e.moves || []) {
        for (let i = 0; i < m.out.length; i++) {
          if (m.out[i] < 0) continue;
          const c = network.connector(e, i, m.to, m.out[i]);
          network.curvePoint(c, 0, p, false);
          for (let k = 1; k <= 8; k++) {
            const ax = p.x, az = p.z;
            network.curvePoint(c, c.len * k / 8, p, false);
            laneGrid.add(ax, az, p.x, p.z);
          }
        }
      }
    }
  }
  return Object.assign((x, z, r = 6) => laneGrid.nearestDist(x, z, r), {
    within: (x, z, r) => laneGrid.within(x, z, r)
  });
}

// Rails are laid as straight pieces up to PIECE long, so they follow curbs and bends. There is no raised tram track
// bed: each piece sits on the asphalt ground deck, or on a curb island's 0.22 m paving, and its heads stay flush.
function layoutTrackRails(tracks, decks = []) {
  const pieces = [];
  for (const tr of tracks) {
    const count = Math.max(1, Math.ceil(tr.len / PIECE));
    for (let i = 0; i < count; i++) {
      const s0 = (i * tr.len) / count;
      const A = pointAt(tr, s0);
      const B = pointAt(tr, ((i + 1) * tr.len) / count);
      const mx = (A.x + B.x) / 2;
      const mz = (A.z + B.z) / 2;
      const len = Math.hypot(B.x - A.x, B.z - A.z);
      if (len < 0.01) continue;
      if (!trackGround(mx, mz) && (tr.street !== 1 || !isWater(mx, mz))) {
        if (!outsideBox(mx, mz)) continue;
        decks.push({ ax: A.x, az: A.z, bx: B.x, bz: B.z });
      }
      const ground = tr.street === 1 ? 0 : (blockAt(mx, mz) ? SW_TOP : 0);
      pieces.push({ railIndex: tr.railIndex, s0, ax: A.x, az: A.z, bx: B.x, bz: B.z, ground });
    }
  }
  return pieces;
}

/**
 * Placement of the tram infrastructure against a built road network (road-network.js buildRoadNetwork; only its
 * paintEdges / edges lanes are read). Returns
 * { tracks, stops, poles, spans, arms, rosettes, droppers, bufferStops }:
 * - stops: [{ name, x, z, heading, railIndex, s, dir, side, kind: 'island'|'curb', platform, shelter, sign, machine }]
 *   x, z, s: the stop point on the track (s = arc length along GEO.rail[railIndex].pts), dir: +1 when trams run along
 *   the points, heading: their travel heading (0 = +z), side: +1 when the platform is right of the points' direction.
 *   platform: { s0, s1, o0, o1 } (o = lateral offsets right of the points' direction; null on a curb stop).
 * - poles: [{ x, z, h }], spans: [{ ax, az, bx, bz }] (wires at SPAN_Y), arms: cantilevers, droppers: [{ x, z, y0 }]
 * - bufferStops: [{ x, z, dx, dz, railIndex }] at every dead end outside the detail box (the OSM data edge), with
 *   (dx, dz) pointing outward along the track.
 */
function layoutTramInfrastructure(network, grid = null) {
  const extraKeepouts = tramLayoutInputs(grid);
  const tracks = loadTracks();
  const trackGrid = segmentGrid();
  for (const tr of tracks) {
    for (let k = 0; k + 1 < tr.n; k++) {
      trackGrid.add(tr.p[2 * k], tr.p[2 * k + 1], tr.p[2 * k + 2], tr.p[2 * k + 3], { tr, k });
    }
  }
  const laneDist = laneDistance(network);
  const trackDist = (x, z, r = 4, except = null) =>
    trackGrid.nearestDist(x, z, r, except ? (sg) => sg.data.tr !== except : null);
  const trackWithin = (x, z, r = 4, except = null) =>
    trackGrid.within(x, z, r, except ? (sg) => sg.data.tr !== except : null);

  // --- Data-edge buffer stops ---------------------------------------------------------------------------------------
  // The OSM extract keeps whole tram chains that touch the detail box, so their far ends lie outside it (Starołęka at
  // z 3125, Franowo, Junikowo, Górczyn, Dębiec, Miłostowo; 24 outside-box endpoints on the 2026-11-17 data). Two of
  // them are not ends at all: rails 848 and 1013 meet at (4468.2, 2884.4), a switch the geodata cut into two chains.
  // The remaining 22 are dead ends where trams.js stops and respawns a tram; their rails just stop at the snapshot
  // edge. Give each the buffer stop the real line would have, 0.5 m past the last rail piece.
  const bufferStops = [];
  {
    const ends = [];
    for (const tr of tracks) {
      const a = pointAt(tr, 0);
      const b = pointAt(tr, tr.len);
      ends.push({ tr, x: a.x, z: a.z, dx: -a.dx, dz: -a.dz },
        { tr, x: b.x, z: b.z, dx: b.dx, dz: b.dz });
    }
    for (const e of ends) {
      if (!outsideBox(e.x, e.z)) continue;
      // a switch or crossing, not a dead end
      if (ends.some((o) => o !== e && Math.hypot(o.x - e.x, o.z - e.z) < BUFFER_JOIN)) continue;
      bufferStops.push({ x: e.x + e.dx * BUFFER_SETBACK, z: e.z + e.dz * BUFFER_SETBACK,
        dx: e.dx, dz: e.dz, railIndex: e.tr.railIndex });
    }
  }

  // Poles keep 2 m from a lane centreline: the road network tests obstacles by box overlap, so a pole is clear of its
  // 1.2 m only beyond 1.2 + 0.16 m along both axes (up to 1.92 m diagonally)
  const clearSpot = (x, z, keep = TRACK_KEEP) => trackGround(x, z) && !laneDist.within(x, z, 2.0) && !trackWithin(x, z, keep);
  const onCurb = (x, z) => {
    const b = blockAt(x, z);
    return !!(b && !b.median);
  };
  // A platform that is part sidewalk (block) and part tram reservation: at Rondo Rataje the stop platform ends in
  // the shared tram/bus strip. Its shelter belongs on the sidewalk part, not the strip.
  const platformMixed = (tr, platform) => {
    if (!platform) return false;
    let blocks = 0, samples = 0;
    for (let s = platform.s0; s <= platform.s1 + 1e-6; s += 1) {
      const p = pointAt(tr, s);
      for (const o of [platform.o0, (platform.o0 + platform.o1) / 2, platform.o1]) {
        samples++;
        if (blockAt(p.x - p.dz * o, p.z + p.dx * o)) blocks++;
      }
    }
    return blocks > 0.05 * samples && blocks < 0.95 * samples;
  };
  const sheltersMoved = [];
  const sheltersDropped = [];

  // --- Overhead line supports ---------------------------------------------------------------------------------------
  const canopyKeepout = createCanopyKeepout(GEO.canopies);
  const tramDecks = GEO.canopies.filter((c) => c.kind === 'tram');
  const treeDecks = GEO.canopies.filter((c) => c.kind === 'tram' || (c.kind === 'roof' && tramDecks.some((t) =>
    obbOverlap(makeObb(c.cx, c.cz, c.w / 2, c.d / 2, -c.ang),
      makeObb(t.cx, t.cz, t.w / 2, t.d / 2, -t.ang)))));
  const treeCanopyKeepout = createCanopyKeepout(treeDecks);
  const poles = [];
  const spans = [];
  const arms = [];
  const rosettes = [];
  const droppers = [];
  const supported = segmentGrid(32, true); // short marks across each track where a support already carries its wire
  // Poles by 4 m cell. poleAt used to scan the whole pole list (4,490 poles in the 2026-11-11 tram layout) for every
  // placement; a 1.2 m match window spans at most two cells per axis, and the lowest index among the hits is the pole
  // the linear scan found first.
  const poleCells = new Map();
  const poleCellKey = (ix, iz) => ix * 100003 + iz;
  const poleAt = (x, z, h) => {
    let best = -1;
    for (let ix = Math.floor((x - 1.2) / 4); ix <= Math.floor((x + 1.2) / 4); ix++) {
      for (let iz = Math.floor((z - 1.2) / 4); iz <= Math.floor((z + 1.2) / 4); iz++) {
        for (const i of poleCells.get(poleCellKey(ix, iz)) || []) {
          if (best >= 0 && i > best) continue;
          const q = poles[i];
          if (Math.abs(q.x - x) < 1.2 && Math.abs(q.z - z) < 1.2) best = i;
        }
      }
    }
    if (best >= 0) return poles[best];
    const q = { x, z, h };
    poles.push(q);
    const k = poleCellKey(Math.floor(x / 4), Math.floor(z / 4));
    const list = poleCells.get(k);
    if (list) list.push(poles.length - 1);
    else poleCells.set(k, [poles.length - 1]);
    return q;
  };
  // March out from the track (x, z) along (nx, nz) to the first curb a pole can stand on (0.6 m behind the curb edge),
  // else the first clear spot on the way (a reservation, or a street with no car lane on that side)
  const march = (x, z, nx, nz, maxO) => {
    let first = null;
    for (let o = TRACK_KEEP; o <= maxO; o += 0.25) {
      const px = x + nx * o;
      const pz = z + nz * o;
      if (!trackGround(px, pz) || !canopyKeepout.isClear(px, pz, 0.2, SPAN_Y)) break;
      if (!clearSpot(px, pz)) continue;
      if (onCurb(px, pz)) {
        const ix = px + nx * 0.6;
        const iz = pz + nz * 0.6;
        if (onCurb(ix, iz) && clearSpot(ix, iz)) return { x: ix, z: iz, o: o + 0.6, curb: true };
      }
      if (!first) first = { x: px, z: pz, o, curb: false };
    }
    return first;
  };
  // Mark the wire as carried where a support line a-b crosses the tracks
  const markCrossings = (ax, az, bx, bz) => {
    for (const c of trackGrid.crossing(ax, az, bx, bz)) {
      droppers.push({ x: c.x, z: c.z, y0: SPAN_Y });
      supported.add(c.x - 0.1, c.z, c.x + 0.1, c.z, c.seg.data.tr);
    }
  };
  for (const tr of tracks) {
    if (tr.len < 14) continue;
    const count = Math.max(1, Math.round(tr.len / STATION));
    for (let i = 0; i < count; i++) {
      const s = (i + 0.5) * tr.len / count;
      const P = pointAt(tr, s);
      if (supported.within(P.x, P.z, STATION * 0.4, (sg) => sg.data === tr)) continue;
      // Covered contact wire hangs directly from the underside at the same spacing, with no mast above the roof.
      const canopy = canopyKeepout.at(P.x, P.z, 0.001, SPAN_Y);
      if (canopy && canopy.clearance > WIRE_Y) {
        droppers.push({ x: P.x, z: P.z, y0: canopy.clearance - 0.15, canopy: true });
        supported.add(P.x - 0.1, P.z, P.x + 0.1, P.z, tr);
        continue;
      }
      const nx = -P.dz;
      const nz = P.dx;
      const street = tr.street === 1;
      const R = march(P.x, P.z, nx, nz, street ? 16 : 5);
      const L = march(P.x, P.z, -nx, -nz, street ? 16 : 5);
      // Narrow Old Town streets: span wires anchored on the house fronts (lots stand ~4.6 m behind the curb)
      if (street && R && L && R.curb && L.curb && R.o + L.o < 15 && Math.hypot(P.x, P.z) < OLD_TOWN_R) {
        const ra = { x: R.x + nx * 3.8, z: R.z + nz * 3.8 };
        const la = { x: L.x - nx * 3.8, z: L.z - nz * 3.8 };
        if (onCurb(ra.x, ra.z) && onCurb(la.x, la.z)) {
          rosettes.push({ x: ra.x, z: ra.z, nx: -nx, nz: -nz }, { x: la.x, z: la.z, nx, nz });
          spans.push({ ax: la.x, az: la.z, bx: ra.x, bz: ra.z });
          markCrossings(la.x, la.z, ra.x, ra.z);
          continue;
        }
      }
      // A short span beside a deck can use one cantilever: keep its full crossing, but avoid a redundant pole
      // on the deck side. The unused endpoint stays in place so every wire support crossing remains identical.
      if (street && R && L && R.o + L.o <= 4) {
        const leftNear = !canopyKeepout.isClear(L.x, L.z, 5, SPAN_Y);
        const rightNear = !canopyKeepout.isClear(R.x, R.z, 5, SPAN_Y);
        if (leftNear !== rightNear) {
          const from = leftNear ? R : L, to = leftNear ? L : R;
          const q = poleAt(from.x, from.z, 7.6);
          arms.push({ ax: q.x, az: q.z, bx: to.x, bz: to.z });
          markCrossings(q.x, q.z, to.x, to.z);
          continue;
        }
      }
      if (street && R && L && R.o + L.o <= 32) {
        const a = poleAt(L.x, L.z, 7.6);
        const b = poleAt(R.x, R.z, 7.6);
        spans.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z });
        markCrossings(a.x, a.z, b.x, b.z);
        continue;
      }
      // One-sided: a pole with a cantilever arm reaching 0.4 m past the track
      const side = R && (!L || R.o <= L.o) ? R : L;
      if (!side || side.o > 9) continue;
      const q = poleAt(side.x, side.z, street ? 7.6 : 7.0);
      const ux = (P.x - q.x) / side.o;
      const uz = (P.z - q.z) / side.o;
      const ex = P.x + ux * 0.4;
      const ez = P.z + uz * 0.4;
      arms.push({ ax: q.x, az: q.z, bx: ex, bz: ez });
      markCrossings(q.x, q.z, ex, ez);
    }
  }

  // --- Tram stops ---------------------------------------------------------------------------------------------------
  const stops = [];
  const skipped = []; // [{ name, x, z, why }] stop nodes left without a stop
  // A catenary pole centre inside the roof footprint (plus POLE_KEEP) would put the mast through the shelter. Use the
  // pole cell index so a search candidate only looks at the few poles in its 4 m cells.
  const extraCells = new Map();
  const stopZoneCells = new Map();
  const extraKey = (ix, iz) => ix * 100003 + iz;
  const stopNearCells = new Set();
  for (const st of GEO.tramStops) {
    const sx = Math.floor(st.x / 32), sz = Math.floor(st.z / 32);
    for (let ix = sx - 2; ix <= sx + 2; ix++) for (let iz = sz - 2; iz <= sz + 2; iz++) stopNearCells.add(extraKey(ix, iz));
  }
  const nearAnyStop = (x, z) => stopNearCells.has(extraKey(Math.floor(x / 32), Math.floor(z / 32)));
  const fileInCell = (map, x, z, r, item) => {
    for (let ix = Math.floor((x - r) / 16); ix <= Math.floor((x + r) / 16); ix++) {
      for (let iz = Math.floor((z - r) / 16); iz <= Math.floor((z + r) / 16); iz++) {
        const k = extraKey(ix, iz);
        const list = map.get(k);
        if (list) list.push(item);
        else map.set(k, [item]);
      }
    }
  };
  for (const c of extraKeepouts?.propColliders || []) {
    const cx = c.obb ? (c.obb.cx ?? c.obb.x ?? (c.minX + c.maxX) * 0.5) : (c.minX + c.maxX) * 0.5;
    const cz = c.obb ? (c.obb.cz ?? c.obb.z ?? (c.minZ + c.maxZ) * 0.5) : (c.minZ + c.maxZ) * 0.5;
    if (!nearAnyStop(cx, cz)) continue;
    if (c.obb) {
      fileInCell(extraCells, cx, cz, Math.hypot(c.obb.hx, c.obb.hz),
        { x: cx, z: cz, obb: { x: cx, z: cz, hx: c.obb.hx, hz: c.obb.hz, ux: c.obb.cs, uz: -c.obb.sn, vx: c.obb.sn, vz: c.obb.cs } });
    } else {
      const hx = (c.maxX - c.minX) * 0.5, hz = (c.maxZ - c.minZ) * 0.5;
      fileInCell(extraCells, cx, cz, Math.hypot(hx, hz), { x: cx, z: cz, obb: makeObb(cx, cz, hx, hz, 0) });
    }
  }
  const promenadeIndex = TEATR_POLSKI_PROMENADE ? createPolygonIndex(TEATR_POLSKI_PROMENADE) : null;
  const reserveMappedTree = (t) => {
    if (!nearAnyStop(t.x, t.z)) return;
    const b = blockAt(t.x, t.z);
    let best = Infinity, edge = null;
    const promenade = !!TEATR_POLSKI_PROMENADE && pointInPolyIndexed(TEATR_POLSKI_PROMENADE, promenadeIndex, t.x, t.z);
    const pts = promenade ? TEATR_POLSKI_SITE.paths[0].pts : b?.poly;
    if (pts) for (let i = 0; i < pts.length - (promenade ? 1 : 0); i++) {
      const a = pts[i], c = pts[(i + 1) % pts.length];
      const dx = c.x - a.x, dz = c.z - a.z, len = Math.hypot(dx, dz);
      if (len < 1e-6) continue;
      const u = Math.max(0, Math.min(1, ((t.x - a.x) * dx + (t.z - a.z) * dz) / (len * len)));
      const d = Math.hypot(a.x + u * dx - t.x, a.z + u * dz - t.z);
      if (d < best) { best = d; edge = { a, c, dx, dz, len }; }
    }
    // Match the street placer: back-garden trees have trunks only; curb-row and promenade trees have oriented pits.
    if (!edge || (!promenade && (best > 6 || b.park > 0.6))) {
      fileInCell(extraCells, t.x, t.z, 0.35, { x: t.x, z: t.z, r: 0.35 });
      return;
    }
    const { a, c, dx, dz, len } = edge;
    let inx = -dz / len, inz = dx / len;
    const mx = (a.x + c.x) * 0.5, mz = (a.z + c.z) * 0.5;
    if (blockAt(mx + inx * 1.6, mz + inz * 1.6) !== b) { inx = -inx; inz = -inz; }
    const ps = !promenade && blockAt(mx - inx * 14, mz - inz * 14) ? 0.7 : 1;
    fileInCell(extraCells, t.x, t.z, Math.hypot(0.85, 1.3) * ps,
      { obb: makeObb(t.x, t.z, 0.85 * ps, 1.3 * ps, Math.atan2(dx, dz)) });
  };
  for (const t of extraKeepouts.osmTrees || []) reserveMappedTree(t);
  for (const t of extraKeepouts.gardenTrees || []) reserveMappedTree(t);
  let shelterPoles = [];
  const poleInShelter = (rect, footMargin, accessZone, strict = true) => {
    for (const p of shelterPoles) {
      if (poleInShelterRect(rect, p) || (strict && (obbCircleOverlap(footMargin, p.x, p.z, POLE_RADIUS) ||
          obbCircleOverlap(accessZone, p.x, p.z, POLE_RADIUS)))) return true;
    }
    return false;
  };
  let extraQuery = 0;
  const shelterHitsStopsOrExtras = (rect, footMargin, accessZone) => {
    const q = ++extraQuery;
    const ex = Math.abs(rect.ux) * footMargin.hx + Math.abs(rect.vx) * (rect.hz + SHELTER_ACCESS);
    const ez = Math.abs(rect.uz) * footMargin.hx + Math.abs(rect.vz) * (rect.hz + SHELTER_ACCESS);
    const ix0 = Math.floor((rect.x - ex) / 16), ix1 = Math.floor((rect.x + ex) / 16);
    const iz0 = Math.floor((rect.z - ez) / 16), iz1 = Math.floor((rect.z + ez) / 16);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const k = extraKey(ix, iz);
      for (const s of stopZoneCells.get(k) || []) {
        if (s._visit === q) continue;
        s._visit = q;
        if (s.obb ? (obbOverlap(footMargin, s.obb) || obbOverlap(accessZone, s.obb))
          : (obbCircleOverlap(footMargin, s.x, s.z, s.r) || obbCircleOverlap(accessZone, s.x, s.z, s.r))) return true;
      }
      for (const e of extraCells.get(k) || []) {
        if (e._visit === q) continue;
        e._visit = q;
        if (e.obb ? (obbOverlap(footMargin, e.obb) || obbOverlap(accessZone, e.obb))
          : (obbCircleOverlap(footMargin, e.x, e.z, e.r) || obbCircleOverlap(accessZone, e.x, e.z, e.r))) return true;
      }
    }
    return false;
  };
  // The roof/advert footprint must stand entirely on raised ground: one of the stop platform's rendered pieces (islands
  // in the tram reservation included) or a raised sidewalk block. This replaces the old "not inside a road rectangle"
  // test, which could not see junction interiors, roundabout rings, bays or the notch between two platform pieces.
  // `edge` is the perimeter sampling step: the search's cheap pre-check uses 0.4 m, the accepted candidate 0.05 m.
  let sampleNeedBlock = false, samplePieces = null;
  const clearSample = (x, z) => (!sampleNeedBlock || !!blockAt(x, z)) &&
    shelterRaisedAt(x, z, samplePieces) && !laneDist.within(x, z, LANE_HALF - 1e-6) &&
    !trackWithin(x, z, TRACK_KEEP - 1e-6);
  const shelterClear = (x, z, yaw, len, needBlock, pieces, edge = SHELTER_EDGE, strict = true) => {
    const rect = shelterRect(x, z, yaw, len);
    const { footMargin, accessZone } = shelterZones(rect);
    if (poleInShelter(rect, footMargin, accessZone, strict)) return false;
    if (shelterHitsStopsOrExtras(rect, footMargin, accessZone)) return false;
    // Stream the same perimeter/interior samples as shelterSamples: rejected candidates need no point arrays.
    const cs = rect.ux, sn = rect.vx, hx = rect.hx, hz = rect.hz;
    sampleNeedBlock = needBlock;
    samplePieces = pieces;
    const nx = Math.max(1, Math.ceil(2 * hx / edge)), nz = Math.max(1, Math.ceil(2 * hz / edge));
    for (let i = 0; i <= nx; i++) {
      const lx = -hx + 2 * hx * i / nx;
      if (!clearSample(x + cs * lx - sn * hz, z - sn * lx - cs * hz) ||
          !clearSample(x + cs * lx + sn * hz, z - sn * lx + cs * hz)) return false;
    }
    for (let j = 1; j < nz; j++) {
      const lz = -hz + 2 * hz * j / nz;
      if (!clearSample(x - cs * hx + sn * lz, z + sn * hx + cs * lz) ||
          !clearSample(x + cs * hx + sn * lz, z - sn * hx + cs * lz)) return false;
    }
    const gx = Math.max(1, Math.ceil(2 * hx / SHELTER_GRID)), gz = Math.max(1, Math.ceil(2 * hz / SHELTER_GRID));
    for (let i = 1; i < gx; i++) for (let j = 1; j < gz; j++) {
      const lx = -hx + 2 * hx * i / gx, lz = -hz + 2 * hz * j / gz;
      if (!clearSample(x + cs * lx + sn * lz, z - sn * lx + cs * lz)) return false;
    }
    return true;
  };
  const platformClear = (tr, s0, s1, o0, o1) => {
    for (let s = s0; s <= s1 + 1e-6; s += 1) {
      const P = pointAt(tr, s);
      for (const o of [o0, (o0 * 3 + o1) / 4, (o0 + o1) / 2, (o0 + o1 * 3) / 4, o1]) {
        const x = P.x - P.dz * o;
        const z = P.z + P.dx * o;
        if (!isLand(x, z) || laneDist.within(x, z, LANE_KEEP)) return false;
        // ...and clear of the other tracks (not tested at the track-side edge, which the chain continuing the
        // platform's own track past a switch passes as close as its own track)
        if (o !== o0 && trackWithin(x, z, PLATFORM_EDGE, tr)) return false;
      }
    }
    return true;
  };
  for (const st of GEO.tramStops) {
    const hit = trackGrid.nearest(st.x, st.z, 25);
    if (!hit) {
      skipped.push({ ...st, why: 'no track' });
      continue;
    }
    const { tr, k } = hit.seg.data;
    const s = tr.cum[k] + hit.t * (tr.cum[k + 1] - tr.cum[k]);
    // Several nodes for one stop position on one track
    if (stops.some((o) => o.railIndex === tr.railIndex && Math.abs(o.s - s) < 20)) continue;
    const P = pointAt(tr, s);
    const nx = -P.dz;
    const nz = P.dx;
    // The paired track of a two-track line: the nearest other, roughly parallel track 2–8 m to one side
    let pairSide = 0;
    for (const o of [3, 4.5, 6, 2.5, 7.5]) {
      for (const sg of [1, -1]) {
        const h = trackGrid.nearest(P.x + nx * o * sg, P.z + nz * o * sg, 1.2, (seg) => seg.data.tr !== tr);
        if (!h) continue;
        const ex = h.seg.bx - h.seg.ax;
        const ez = h.seg.bz - h.seg.az;
        if (Math.abs(ex * P.dx + ez * P.dz) / (Math.hypot(ex, ez) || 1) > 0.9) {
          pairSide = sg;
          break;
        }
      }
      if (pairSide) break;
    }
    // One-way track: the platform is on the right; two-way: away from the paired track (both sides tried if alone)
    const sides = tr.oneway ? [1] : pairSide ? [-pairSide] : [1, -1];
    let stop = null;
    for (const side of sides) {
      const dir = tr.oneway ? 1 : side; // travel direction with the platform on the right
      const half = Math.min(PLATFORM_L / 2, tr.len / 2);
      const sc = Math.max(half, Math.min(tr.len - half, s));
      for (const w of [PLATFORM_W, 2.0, 1.5]) {
        const o0 = side * PLATFORM_EDGE;
        const o1 = side * (PLATFORM_EDGE + w);
        if (half >= 9 && platformClear(tr, sc - half, sc + half, Math.min(o0, o1), Math.max(o0, o1))) {
          stop = { side, dir, kind: 'island', platform: { s0: sc - half, s1: sc + half, o0, o1 }, sc };
          break;
        }
      }
      if (stop) break;
      // No room for an island: the stop stands on the sidewalk if one runs within 12 m of the track (passengers cross
      // the traffic lane to board, as at the Poznań stops with no island)
      for (let o = PLATFORM_EDGE; o <= 12; o += 0.25) {
        const x = P.x + nx * o * side;
        const z = P.z + nz * o * side;
        if (!onCurb(x, z)) continue;
        let depth = 0;
        while (depth < 4.5 && onCurb(x + nx * (depth + 0.25) * side, z + nz * (depth + 0.25) * side)) depth += 0.25;
        const along = [-3, 3].every((d) => onCurb(x + nx * 0.6 * side + P.dx * d, z + nz * 0.6 * side + P.dz * d));
        if (depth >= 1.0 && along) stop = { side, dir, kind: 'curb', platform: null, curbO: o, depth, sc: s };
        break;
      }
      if (stop) break;
    }
    if (!stop) {
      skipped.push({ ...st, why: 'no room' });
      continue;
    }
    // Furniture in the stop's frame: f along the travel direction, r away from the track
    const C = pointAt(tr, stop.sc);
    const fx = C.dx * stop.dir;
    const fz = C.dz * stop.dir;
    const rx = -C.dz * stop.side;
    const rz = C.dx * stop.side;
    const base = stop.kind === 'island' ? PLATFORM_EDGE : stop.curbO;
    // usable depth: the island, or the sidewalk up to 3.4 m behind the curb (shops and gardens beyond)
    const width = stop.kind === 'island' ? Math.abs(stop.platform.o1 - stop.platform.o0) : Math.min(stop.depth, 3.4);
    const y = stop.kind === 'island' ? PLATFORM_H : SW_TOP;
    const at = (f, r) => ({ x: C.x + fx * f + rx * r, z: C.z + fz * f + rz * r });
    const yaw = Math.atan2(rx, rz); // local +z (the shelter's open front) faces the track: rotate by yaw then flip
    stop.machine = { ...at(2.2, base + width - 0.45), y, yaw: yaw + Math.PI };
    // A shelter (1.6 m roof) needs 2 m; try the old spot first, then slide it along the platform/sidewalk until its
    // real footprint (roof, advert, track and lane envelopes, raised ground, poles) is clear, else leave the stop
    // without a shelter.
    if (width >= 2.0) {
      // A 33 m island or the ±6 m curb search, its lateral offset and roof/access zone all fit within 28 m of C.
      // Resolve these few poles once per stop rather than probing 4 m cells for every search candidate.
      shelterPoles = [];
      for (let ix = Math.floor((C.x - 28) / 4); ix <= Math.floor((C.x + 28) / 4); ix++) {
        for (let iz = Math.floor((C.z - 28) / 4); iz <= Math.floor((C.z + 28) / 4); iz++) {
          for (const i of poleCells.get(poleCellKey(ix, iz)) || []) shelterPoles.push(poles[i]);
        }
      }
      let len = width >= 2.4 ? 4.4 : 3.2;
      const mixed = stop.kind === 'island' && platformMixed(tr, stop.platform);
      const current = { ...at(-2, base + width - 0.85), y, yaw: yaw + Math.PI, len };
      const pieceRects = platformPieceRects(tr, stop.platform);
      // A mixed platform (sidewalk then tram/bus reservation) keeps its shelter on the sidewalk part; a pure island
      // in the reservation is allowed when its platform, lane, track and pole clearances pass.
      const needBlock = stop.kind === 'curb' || mixed;
      if (shelterClear(current.x, current.z, current.yaw, current.len, needBlock, pieceRects)) {
        stop.shelter = current;
      } else {
        let half = SHELTER_HALF_LEN * len / 4.4;
        const search = (step, reach = 6) => {
          // Search outward from the old fixed spot (-2, r0) so the first valid candidate is near-optimal and
          // bestD immediately prunes the remaining grid without allocating or sorting a candidate array.
          const r0 = base + width - 0.85;
          const rLo = base + SHELTER_HALF_DEPTH, rHi = base + width - SHELTER_HALF_DEPTH + 1e-9;
          let sLo = -reach, sHi = reach;
          if (stop.kind === 'island') {
            const fA = (stop.platform.s0 + half - stop.sc) / stop.dir;
            const fB = (stop.platform.s1 - half - stop.sc) / stop.dir;
            sLo = Math.min(fA, fB);
            sHi = Math.max(fA, fB);
          }
          let best = null, bestD = Infinity, fallback = null, fallbackD = Infinity;
          const tryF = (f) => {
            if (f < sLo - 1e-9 || f > sHi + 1e-9) return;
            const df2 = (f + 2) * (f + 2);
            if (df2 >= bestD) return;
            for (let dr = 0; r0 + dr <= rHi || r0 - dr >= rLo; dr += 0.05) {
              if (dr * dr + df2 >= bestD) break;
              for (const sign of dr === 0 ? [0] : [1, -1]) {
                const r = r0 + sign * dr;
                if (r < rLo || r > rHi) continue;
                const d = df2 + dr * dr;
                if (d >= bestD) continue;
                const x = C.x + fx * f + rx * r;
                const z = C.z + fz * f + rz * r;
                const rect = shelterRect(x, z, current.yaw, len);
                const zones = shelterZones(rect);
                const strictPoleBlocked = poleInShelter(rect, zones.footMargin, zones.accessZone, true);
                if (strictPoleBlocked && d >= fallbackD) continue;
                if (!shelterClear(x, z, current.yaw, len, needBlock, pieceRects, 0.4, false)) continue;
                if (!shelterClear(x, z, current.yaw, len, needBlock, pieceRects, SHELTER_EDGE, false)) continue;
                if (d < fallbackD) { fallback = { f, r, x, z }; fallbackD = d; }
                if (strictPoleBlocked) continue;
                best = { f, r, x, z };
                bestD = d;
              }
            }
          };
          const fCenter = Math.max(sLo, Math.min(sHi, -2));
          const maxSpan = Math.max(fCenter - sLo, sHi - fCenter);
          tryF(fCenter);
          for (let off = step; off <= maxSpan + step; off += step) {
            if (off * off >= bestD && Math.abs(fCenter + off + 2) > Math.sqrt(bestD) && Math.abs(fCenter - off + 2) > Math.sqrt(bestD)) break;
            tryF(fCenter - off);
            tryF(fCenter + off);
          }
          return { best, fallback };
        };
        // Search geometry once per candidate. Keep the nearest pole-rule fallback during the strict search rather
        // than repeating every failed geometry test in two further passes.
        const coarse = search(0.5);
        let best = coarse.best;
        if (!best && !coarse.fallback && len > 3.2) {
          // The existing short model can fit between mapped pits and benches where the wide roof cannot.
          len = 3.2;
          half = SHELTER_HALF_LEN * len / 4.4;
          const shorter = search(0.5);
          best = shorter.best || shorter.fallback;
          if (!best) { len = current.len; half = SHELTER_HALF_LEN * len / 4.4; }
        }
        if (!best) {
          const fine = search(0.1);
          best = fine.best || coarse.fallback || fine.fallback;
        }
        if (best) {
          stop.shelter = { x: best.x, z: best.z, y, yaw: current.yaw, len };
          // Move the machine with the shelter, keeping its 4.2 m / 0.4 m offset; the sign marks the stop and stays.
          if (stop.machine) {
            const df = best.f + 2, dr = best.r - (base + width - 0.85);
            stop.machine.x += fx * df + rx * dr;
            stop.machine.z += fz * df + rz * dr;
          }
          sheltersMoved.push({ name: st.name, x: P.x, z: P.z, shelterX: stop.shelter.x, shelterZ: stop.shelter.z });
        } else {
          stop.shelter = null;
          sheltersDropped.push({ name: st.name, x: P.x, z: P.z });
        }
      }
    } else {
      stop.shelter = null;
    }
    // Place the stop sign by stepping along the curved track rather than extrapolating the centre tangent;
    // keep it clear of this stop's and any earlier stop's shelter footprint + margin + access zone.
    const sRaw = stop.sc + stop.dir * (stop.kind === 'island' ? 12 : 9);
    const sMin = stop.kind === 'island' ? stop.platform.s0 + 0.5 : 0;
    const sMax = stop.kind === 'island' ? stop.platform.s1 - 0.5 : tr.len;
    const sBase = Math.max(sMin, Math.min(sMax, sRaw));
    const signAtS = (sCand) => {
      const SP = pointAt(tr, sCand);
      const srx = -SP.dz * stop.side;
      const srz = SP.dx * stop.side;
      return {
        x: SP.x + srx * (base + 0.55),
        z: SP.z + srz * (base + 0.55),
        y,
        yaw: Math.atan2(SP.dx * stop.dir, SP.dz * stop.dir)
      };
    };
    const ownZones = stop.shelter ? shelterZones(shelterRect(stop.shelter.x, stop.shelter.z, stop.shelter.yaw, stop.shelter.len)) : null;
    const signHitsShelter = (sg) => {
      if (ownZones && (obbCircleOverlap(ownZones.footMargin, sg.x, sg.z, 0.08) ||
          obbCircleOverlap(ownZones.accessZone, sg.x, sg.z, 0.08))) return true;
      for (let ix = Math.floor((sg.x - 6) / 16); ix <= Math.floor((sg.x + 6) / 16); ix++) {
        for (let iz = Math.floor((sg.z - 6) / 16); iz <= Math.floor((sg.z + 6) / 16); iz++) {
          for (const s of stopZoneCells.get(extraKey(ix, iz)) || []) {
            if (!s.isShelter) continue;
            if (obbCircleOverlap(s.footMargin, sg.x, sg.z, 0.08) || obbCircleOverlap(s.accessZone, sg.x, sg.z, 0.08)) return true;
          }
        }
      }
      return false;
    };
    stop.sign = signAtS(sBase);
    if (signHitsShelter(stop.sign)) {
      for (let step = 1; step <= 18; step++) {
        let found = null;
        for (const dir of [-1, 1]) {
          const sCand = sBase + dir * step;
          if (sCand < sMin || sCand > sMax) continue;
          const cand = signAtS(sCand);
          if ((stop.kind !== 'curb' || onCurb(cand.x, cand.z)) && !signHitsShelter(cand)) { found = cand; break; }
        }
        if (found) { stop.sign = found; break; }
      }
    }
    if (stop.machine) {
      const machineHits = (m) => {
        const mObb = makeObb(m.x, m.z, 0.31, 0.24, m.yaw || 0);
        if (ownZones && (obbOverlap(ownZones.footMargin, mObb) || obbOverlap(ownZones.accessZone, mObb))) return true;
        for (let ix = Math.floor((m.x - 6) / 16); ix <= Math.floor((m.x + 6) / 16); ix++) {
          for (let iz = Math.floor((m.z - 6) / 16); iz <= Math.floor((m.z + 6) / 16); iz++) {
            for (const s of stopZoneCells.get(extraKey(ix, iz)) || []) {
              if (!s.isShelter) continue;
              if (obbOverlap(s.footMargin, mObb) || obbOverlap(s.accessZone, mObb)) return true;
            }
            for (const e of extraCells.get(extraKey(ix, iz)) || []) {
              if (e.obb ? obbOverlap(mObb, e.obb) : obbCircleOverlap(mObb, e.x, e.z, e.r)) return true;
            }
          }
        }
        return false;
      };
      if (machineHits(stop.machine)) {
        let movedM = null;
        const rM = base + width - 0.45;
        const fMin = stop.kind === 'island' ? Math.min((stop.platform.s0 + 0.5 - stop.sc) / stop.dir, (stop.platform.s1 - 0.5 - stop.sc) / stop.dir) : -12;
        const fMax = stop.kind === 'island' ? Math.max((stop.platform.s0 + 0.5 - stop.sc) / stop.dir, (stop.platform.s1 - 0.5 - stop.sc) / stop.dir) : 12;
        for (const fCand of [-6.2, 2.2, ...Array.from({ length: 25 }, (_, i) => (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1))]) {
          if (fCand < fMin || fCand > fMax) continue;
          const cand = { ...at(fCand, rM), y, yaw: yaw + Math.PI };
          if ((stop.kind !== 'curb' || onCurb(cand.x, cand.z)) && clearSpot(cand.x, cand.z) && !machineHits(cand)) {
            movedM = cand;
            break;
          }
        }
        stop.machine = movedM;
      }
    }
    // Curb stops keep their furniture on the sidewalk and off the tracks
    if (stop.kind === 'curb' && ![stop.shelter, stop.sign, stop.machine].every((p) => !p || onCurb(p.x, p.z))) {
      if (!onCurb(stop.sign.x, stop.sign.z)) {
        skipped.push({ ...st, why: 'no sign spot' });
        continue;
      }
      if (stop.shelter && !onCurb(stop.shelter.x, stop.shelter.z)) stop.shelter = null;
      if (stop.machine && !onCurb(stop.machine.x, stop.machine.z)) stop.machine = null;
    }
    if (stop.shelter) {
      const shRect = shelterRect(stop.shelter.x, stop.shelter.z, stop.shelter.yaw, stop.shelter.len);
      const zones = shelterZones(shRect);
      const rSh = Math.hypot(shRect.hx + SHELTER_MARGIN, shRect.hz + SHELTER_MARGIN + SHELTER_ACCESS) + 0.5;
      fileInCell(stopZoneCells, shRect.x, shRect.z, rSh, { isShelter: true, obb: shRect, ...zones });
    }
    if (stop.sign) fileInCell(stopZoneCells, stop.sign.x, stop.sign.z, 0.2, { x: stop.sign.x, z: stop.sign.z, r: 0.08 });
    if (stop.machine) {
      fileInCell(stopZoneCells, stop.machine.x, stop.machine.z, 0.5, { obb: makeObb(stop.machine.x, stop.machine.z, 0.31, 0.24, stop.machine.yaw || 0) });
    }
    stops.push({
      name: st.name,
      x: P.x,
      z: P.z,
      heading: Math.atan2(P.dx * stop.dir, P.dz * stop.dir),
      railIndex: tr.railIndex,
      s,
      dir: stop.dir,
      side: stop.side,
      kind: stop.kind,
      platform: stop.platform,
      shelter: stop.shelter,
      sign: stop.sign,
      machine: stop.machine
    });
  }

  const decks = [];
  const pieces = layoutTrackRails(tracks, decks);

  // Ground footprints of everything placed, as small axis-aligned boxes (platforms sampled every 1.5 m): none goes to
  // the road network (built before this), but tests/tram-infra.test.cjs feeds them to it to prove no lane is crowded
  const footprints = [];
  const box = (x, z, h) => footprints.push({ minX: x - h, maxX: x + h, minZ: z - h, maxZ: z + h });
  for (const q of poles) box(q.x, q.z, 0.16);
  for (const st of stops) {
    for (const f of [st.shelter, st.sign, st.machine]) if (f) box(f.x, f.z, 0.4);
    if (!st.platform) continue;
    const tr = tracks.find((t) => t.railIndex === st.railIndex);
    const { s0, s1, o0, o1 } = st.platform;
    for (let s = s0; s <= s1 + 1e-6; s += 1.5) {
      const P = pointAt(tr, s);
      for (let k = 0; k <= 4; k++) {
        const o = o0 + (o1 - o0) * (0.08 + (0.84 * k) / 4);
        box(P.x - P.dz * o, P.z + P.dx * o, 0.2);
      }
    }
  }

  return {
    tracks, pieces, decks, stops, skipped, poles, spans, arms, rosettes, droppers, footprints, laneDist, trackDist,
    bufferStops, sheltersMoved, sheltersDropped, shelterKeepout: createShelterKeepout(stops), canopyKeepout, treeCanopyKeepout
  };
}

/**
 * Placement of the mainline railway (GEO.rail kind 'rail') against a built road network. The world is flat and the
 * railway crosses the streets and tram lines on bridges and in underpasses, so a track is cut wherever its bed would
 * touch a roadway or a tram track; each cut end gets an end wall, as at the edge of a bridge. Returns
 * { tracks, pieces, dropped, ends, masts, arms, portals, droppers, footprints, laneDist, roadDist, tramDist }:
 * - pieces: [{ railIndex, s0, ax, az, bx, bz, ground }] straight pieces up to RAIL_PIECE long (s0 = arc length of a)
 * - dropped: { offLand, water, road, tram } pieces left out: outside the detail box, over open water (rail bridges have
 *   no deck), on or within RAIL_ROAD_KEEP of a roadway (or under a road bridge), within RAIL_TRAM_KEEP of a tram track
 * - level: [{ railIndex, ax, az, bx, bz, ground }] the road-cut pieces of a level crossing, laid as flush rails (counted
 *   in dropped.road)
 * - ends: [{ x, z, dx, dz, ground, s, inward, tr }] end walls where a kept piece meets a dropped one (d: pointing into
 *   the gap; s: arc length of the end, inward: +1 when the kept bed lies at larger s)
 * - runs: corridor boundary runs [{ railIndex, side, pts: [{ x, z }], solid: [0|1 per segment], s0 }] RAIL_FENCE_O out
 *   on the side (+1 right of the points' direction) facing away from the bundle; solid: the wall under the fence
 *   (stub: true on the short runs that close a gap between two run ends or a run end and an end wall)
 * - corridor: { has(x, z), cells, bands } the player keep-out raster (see RAIL_KEEPOUT)
 * - masts: [{ x, z, h }], arms: cantilevers [{ ax, az, bx, bz }] (mast to 0.3 m past the track), portals: cross beams
 *   [{ ax, az, bx, bz }] between two masts, droppers: [{ x, z }] where a portal beam carries a track's wires
 */
function layoutRailInfrastructure(network) {
  const tracks = loadTracks('rail');
  const laneDist = laneDistance(network);
  // Road bridge decks: the BRIDGES links' corridors (half width + 1.5 m); a track under one runs beneath the flat deck
  // 128 m cells: underDeck asks with r = 25, so 32 m cells meant 4-9 empty Map lookups for almost every one of the
  // 645 k queries (0.56 s of the 2026-11-11 headless rail layout); a 128 m cell needs one or two, and the deck
  // segments are long, so the few occupied cells cost little.
  const deckGrid = segmentGrid(128, true);
  const deckBox = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const br of BRIDGES) {
    if (br.name === 'Most Teatralny' || br.name === 'Most Uniwersytecki' || br.name === 'Most Dworcowy' || br.name === 'Franklina Roosevelta' || br.name === 'Dworcowa') continue;
    for (const l of br.links) {
      for (let k = 0; k + 1 < l.pts.length; k++) {
        const a = l.pts[k], b = l.pts[k + 1];
        deckGrid.add(a.x, a.z, b.x, b.z, Math.max(l.width / 2 + 4.5, 12));
        if (Math.min(a.x, b.x) < deckBox.x0) deckBox.x0 = Math.min(a.x, b.x);
        if (Math.max(a.x, b.x) > deckBox.x1) deckBox.x1 = Math.max(a.x, b.x);
        if (Math.min(a.z, b.z) < deckBox.z0) deckBox.z0 = Math.min(a.z, b.z);
        if (Math.max(a.z, b.z) > deckBox.z1) deckBox.z1 = Math.max(a.z, b.z);
      }
    }
  }
  // Deeper than 25 m outside every deck segment no query can hit: the rail build asks `underDeck` 645 k times for its
  // 13,609 pieces and the keep-out bands (2026-11-11 headless rail layout), almost all nowhere near a bridge. roadDist
  // and tramDist ask it again for the same point, so the last answer is kept.
  let lastDeckX = NaN, lastDeckZ = NaN, lastDeck = false;
  const underDeck = (x, z) => {
    if (x === lastDeckX && z === lastDeckZ) return lastDeck;
    lastDeckX = x;
    lastDeckZ = z;
    if (x < deckBox.x0 - 25 || x > deckBox.x1 + 25 || z < deckBox.z0 - 25 || z > deckBox.z1 + 25) {
      lastDeck = false;
      return false;
    }
    const h = deckGrid.nearest(x, z, 25);
    lastDeck = !!h && h.d <= h.seg.data;
    return lastDeck;
  };
  // Distance outside the nearest roadway: the LANE_GUIDE carriageways (junction to junction, so junction boxes too),
  // and the network's lane centrelines less a 1.75 m half lane; RAIL_ROAD_KEEP + 1 where nothing is that near
  const roadDist = (x, z) => {
    if (underDeck(x, z)) return Infinity;
    const g = roadClearance(x, z);
    // a lane farther than g + 1.75 cannot lower the minimum, so the lane query stops there (exact: a capped answer
    // returns g itself rather than the re-rounded (g + 1.75) - 1.75)
    if (g <= -1.75) return g;
    const r = Number.isFinite(g) ? Math.min(RAIL_ROAD_KEEP + 3, g + 1.75) : RAIL_ROAD_KEEP + 3;
    const lane = laneDist(x, z, r);
    if (r < RAIL_ROAD_KEEP + 3 && lane >= r) return g;
    return Math.min(Number.isFinite(g) ? g : RAIL_ROAD_KEEP + 1, lane - 1.75);
  };
  const roadWithin = (x, z, thresh) => {
    if (underDeck(x, z)) return false;
    const g = roadClearance(x, z);
    if (g < thresh) return true;
    const r = thresh + 1.75;
    return r > 0 && laneDist.within(x, z, r);
  };
  const railGrid = segmentGrid();
  for (const tr of tracks) {
    for (let k = 0; k + 1 < tr.n; k++) railGrid.add(tr.p[2 * k], tr.p[2 * k + 1], tr.p[2 * k + 2], tr.p[2 * k + 3], tr);
  }
  const canopyKeepout = createCanopyKeepout(GEO.canopies);
  const tramGrid = segmentGrid(24, true);
  for (const tr of loadTracks('tram')) {
    for (let k = 0; k + 1 < tr.n; k++) tramGrid.add(tr.p[2 * k], tr.p[2 * k + 1], tr.p[2 * k + 2], tr.p[2 * k + 3], tr);
  }
  const railDist = (x, z, r = 4) => railGrid.nearestDist(x, z, r);
  const railWithin = (x, z, r) => railGrid.within(x, z, r);
  const tramDist = (x, z, r = RAIL_TRAM_KEEP + 1) => {
    if (underDeck(x, z)) return r;
    return tramGrid.nearestDist(x, z, r);
  };
  const tramWithin = (x, z, r) => !underDeck(x, z) && tramGrid.within(x, z, r);
  const levelGrid = segmentGrid(32, true);
  const lx = GEO.levelCrossings || [];
  for (let k = 0; k + 1 < lx.length; k += 2) levelGrid.add(lx[k], lx[k + 1], lx[k], lx[k + 1] + 0.001, k / 2);
  const segNear = (A, B, r) => {
    for (let t = 0; t <= 1; t += 0.125) if (levelGrid.within(A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t, r)) return true;
    return false;
  };

  // --- Track pieces -------------------------------------------------------------------------------------------------
  const pieces = [];
  const ends = [];
  const dropped = { offLand: 0, water: 0, road: 0, tram: 0 };
  const level = []; // [{ railIndex, ax, az, bx, bz, ground }] flush pieces over level crossings
  const viaducts = []; // [{ railIndex, ax, az, bx, bz, pieces, spanLen, mx, mz, hasTram, yClearance, deckY }]
  const keptAt = new Map(); // railIndex -> Uint8Array: 1 for every kept piece
  const trackGeo = new Map(); // railIndex -> { geo: [{ s0, A, B }] per piece, kept }
  for (const tr of tracks) {
    const count = Math.max(1, Math.ceil(tr.len / RAIL_PIECE));
    const kept = new Uint8Array(count);
    const why = new Array(count).fill(null);
    const geo = [];
    for (let i = 0; i < count; i++) {
      const s0 = (i * tr.len) / count;
      const A = pointAt(tr, s0);
      const B = pointAt(tr, ((i + 1) * tr.len) / count);
      geo.push({ s0, A, B });
      const mx = (A.x + B.x) / 2;
      const mz = (A.z + B.z) / 2;
      if (!isLand(mx, mz)) {
        why[i] = isWater(mx, mz) ? 'water' : 'offLand';
        continue;
      }
      // the bed's centreline at both ends, the quarters and the middle
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const x = A.x + (B.x - A.x) * t;
        const z = A.z + (B.z - A.z) * t;
        if (roadWithin(x, z, RAIL_ROAD_KEEP)) why[i] = 'road';
        else if (!underDeck(x, z) && tramWithin(x, z, RAIL_TRAM_KEEP)) why[i] = why[i] || 'tram';
        if (why[i] === 'road') break;
      }
      if (why[i]) continue;
      kept[i] = 1;
      pieces.push({ railIndex: tr.railIndex, s0, ax: A.x, az: A.z, bx: B.x, bz: B.z, ground: blockAt(mx, mz) ? SW_TOP : 0 });
    }
    for (let i = 0; i < count; i++) if (why[i]) dropped[why[i]]++;
    // Railway crossings over roadways: all cuts across road corridors (including Libelta and former level crossings)
    // are bridged overhead by elevated viaduct spans (rail.viaducts), leaving roadways 100% unobstructed below
    for (let i = 0; i < count;) {
      if (why[i] !== 'road' && why[i] !== 'tram') { i++; continue; }
      let j = i;
      while (j < count && (why[j] === 'road' || why[j] === 'tram')) j++;
      // Railway viaduct over a roadway: bridge cut tracks overhead across the underpass
      let vi = i;
      let vj = j;
      let ax = vi > 0 ? geo[vi - 1].B.x : geo[0].A.x;
      let az = vi > 0 ? geo[vi - 1].B.z : geo[0].A.z;
      let bx = vj < count ? geo[vj].A.x : geo[count - 1].B.x;
      let bz = vj < count ? geo[vj].A.z : geo[count - 1].B.z;
      let d = Math.hypot(bx - ax, bz - az);
      if (d < 10) {
        if (vi > 0 && Math.hypot(bx - geo[vi - 1].A.x, bz - geo[vi - 1].A.z) >= 10) {
          vi--;
          ax = vi > 0 ? geo[vi - 1].B.x : geo[0].A.x;
          az = vi > 0 ? geo[vi - 1].B.z : geo[0].A.z;
          d = Math.hypot(bx - ax, bz - az);
        } else if (vj < count && Math.hypot(geo[vj].B.x - ax, geo[vj].B.z - az) >= 10) {
          vj++;
          bx = vj < count ? geo[vj].A.x : geo[count - 1].B.x;
          bz = vj < count ? geo[vj].A.z : geo[count - 1].B.z;
          d = Math.hypot(bx - ax, bz - az);
        }
      }
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      const isBridgeCorridor = (mz < -150 && mz > -230 && mx > -1380 && mx < -1265) ||
                               (mz > 40 && mz < 160 && mx > -1460 && mx < -1310) ||
                               (mz > 490 && mz < 640 && mx > -1575 && mx < -1330) ||
                               (mx >= -1285 && mx <= -1170 && mz >= -590 && mz <= -500);
      const isRoadOverpass = !isBridgeCorridor && (underDeck(mx, mz) || BRIDGES.some((br) => !br.footbridge &&
        br.name !== 'Most Teatralny' && br.name !== 'Most Uniwersytecki' && br.name !== 'Most Dworcowy' &&
        br.name !== 'Franklina Roosevelta' && br.name !== 'Dworcowa' && br.links && br.links.some((l) => {
        for (let k = 0; k + 1 < l.pts.length; k++) {
          const lax = l.pts[k].x, laz = l.pts[k].z, lbx = l.pts[k + 1].x, lbz = l.pts[k + 1].z;
          const ldx = lbx - lax, ldz = lbz - laz, L2 = ldx * ldx + ldz * ldz || 1e-9;
          const t = Math.max(0, Math.min(1, ((mx - lax) * ldx + (mz - laz) * ldz) / L2));
          if (Math.hypot(lax + t * ldx - mx, laz + t * ldz - mz) < l.width / 2 + 15) return true;
        }
        return false;
      })));
        if (isRoadOverpass) {
          for (let k = i; k < j; k++) {
            const { s0, A, B } = geo[k];
            if (why[k]) dropped[why[k]]--;
            why[k] = null;
            kept[k] = 1;
            pieces.push({ railIndex: tr.railIndex, s0, ax: A.x, az: A.z, bx: B.x, bz: B.z, ground: 0 });
          }
        } else if (d < 120 && d >= 10) {
          const spanPieces = [];
          for (let k = vi; k < vj; k++) {
            why[k] = why[k] || 'viaduct';
            kept[k] = 0;
            spanPieces.push({ ax: geo[k].A.x, az: geo[k].A.z, bx: geo[k].B.x, bz: geo[k].B.z, s0: geo[k].s0 });
          }
          const isBridgeTram = (mz < -150 && mz > -230 && mx > -1380 && mx < -1265) ||
                               (mz > 50 && mz < 150 && mx > -1450 && mx < -1320) ||
                               (mz > 500 && mz < 630 && mx > -1565 && mx < -1335);
          const hasTram = isBridgeTram || spanPieces.some((p) => tramWithin((p.ax + p.bx) / 2, (p.az + p.bz) / 2, 4.5));
          const yClearance = hasTram ? 6.0 : 4.8;
          const deckY = yClearance + 0.35;
          viaducts.push({
            railIndex: tr.railIndex,
            ax, az,
            bx, bz,
            pieces: spanPieces,
            spanLen: d,
            mx, mz,
            hasTram,
            yClearance,
            deckY
          });
        }
      i = vj;
    }
    // End walls where the bed meets a gap (not at the edge of the detail box, nor a level crossing)
    for (let i = 0; i < count; i++) {
      if (!kept[i]) continue;
      const { A, B } = geo[i];
      const len = Math.hypot(B.x - A.x, B.z - A.z) || 1;
      const dx = (B.x - A.x) / len;
      const dz = (B.z - A.z) / len;
      const ground = blockAt((A.x + B.x) / 2, (A.z + B.z) / 2) ? SW_TOP : 0;
      if (i > 0 && why[i - 1] && why[i - 1] !== 'offLand' && why[i - 1] !== 'level') {
        const viaduct = viaducts.find((v) => v.railIndex === tr.railIndex && Math.hypot(v.bx - A.x, v.bz - A.z) < 0.1);
        ends.push({ x: A.x, z: A.z, dx: -dx, dz: -dz, ground, s: geo[i].s0, inward: 1, tr, viaduct: !!viaduct,
          deckY: viaduct ? viaduct.deckY : null, yClearance: viaduct ? viaduct.yClearance : null });
      }
      if (i + 1 < count && why[i + 1] && why[i + 1] !== 'offLand' && why[i + 1] !== 'level') {
        const viaduct = viaducts.find((v) => v.railIndex === tr.railIndex && Math.hypot(v.ax - B.x, v.az - B.z) < 0.1);
        ends.push({ x: B.x, z: B.z, dx, dz, ground, s: geo[i + 1].s0, inward: -1, tr, viaduct: !!viaduct,
          deckY: viaduct ? viaduct.deckY : null, yClearance: viaduct ? viaduct.yClearance : null });
      }
    }
    keptAt.set(tr.railIndex, kept);
    trackGeo.set(tr.railIndex, { geo, kept });
  }

  for (let pIdx = pieces.length - 1; pIdx >= 0; pIdx--) {
    const pc = pieces[pIdx];
    if (viaducts.some((v) => v.railIndex === pc.railIndex && v.pieces.some((sp) => Math.hypot(sp.ax - pc.ax, sp.az - pc.az) < 0.01))) {
      pieces.splice(pIdx, 1);
    }
  }

  // --- Approach ramps (railway embankments) before and after viaducts ----------------------------------------------
  // Smoothly elevate tracks to viaduct deck height (deckY) over RAMP_LEN (max slope < 6%), preventing 90-degree cliffs
  const viaductsByTrack = new Map();
  for (const v of viaducts) {
    if (!viaductsByTrack.has(v.railIndex)) viaductsByTrack.set(v.railIndex, []);
    viaductsByTrack.get(v.railIndex).push(v);
  }

  const elevationAt = (x, z) => {
    let maxElev = 0;
    for (const v of viaducts) {
      const dist = Math.min(Math.hypot(x - v.ax, z - v.az), Math.hypot(x - v.bx, z - v.bz));
      if (dist < RAMP_LEN) {
        const u = 1 - dist / RAMP_LEN;
        const s = u * u * (3 - 2 * u);
        const elev = v.deckY * s;
        if (elev > maxElev) maxElev = elev;
      }
    }
    return maxElev;
  };

  for (const pc of pieces) {
    const len = Math.hypot(pc.bx - pc.ax, pc.bz - pc.az) || 1;
    const dx = (pc.bx - pc.ax) / len;
    const dz = (pc.bz - pc.az) / len;
    const mx = (pc.ax + pc.bx) / 2;
    const mz = (pc.az + pc.bz) / 2;

    const candidates = [];
    const myV = viaductsByTrack.get(pc.railIndex);
    if (myV) {
      for (const v of myV) {
        const dA = Math.hypot(mx - v.ax, mz - v.az);
        const dB = Math.hypot(mx - v.bx, mz - v.bz);
        if (Math.min(dA, dB) < RAMP_LEN) candidates.push({ v, weight: 1.0 });
      }
    }
    // Only a viaduct whose end box (grown by the ramp) holds the midpoint can have an end within the ramp: the 99
    // viaducts were tested for all 13,609 pieces, two hypots each.
    for (const v of viaducts) {
      if (myV && myV.includes(v)) continue;
      if (mx < Math.min(v.ax, v.bx) - RAMP_LEN || mx > Math.max(v.ax, v.bx) + RAMP_LEN ||
        mz < Math.min(v.az, v.bz) - RAMP_LEN || mz > Math.max(v.az, v.bz) + RAMP_LEN) continue;
      const dA = Math.hypot(mx - v.ax, mz - v.az);
      const dB = Math.hypot(mx - v.bx, mz - v.bz);
      const d = Math.min(dA, dB);
      if (d < RAMP_LEN) {
        const vlen = Math.hypot(v.bx - v.ax, v.bz - v.az) || 1;
        const vdx = (v.bx - v.ax) / vlen;
        const vdz = (v.bz - v.az) / vlen;
        const dot = Math.abs(dx * vdx + dz * vdz);
        if (dot >= 0.7) {
          const refP = dA < dB ? { x: v.ax, z: v.az } : { x: v.bx, z: v.bz };
          const latDist = Math.abs((mx - refP.x) * (-vdz) + (mz - refP.z) * vdx);
          if (latDist <= 25) {
            const sLat = 1 - (latDist / 25) * (latDist / 25);
            const sDot = (dot - 0.7) / 0.3;
            candidates.push({ v, weight: sLat * sDot });
          }
        }
      }
    }

    const elevAt = (x, z) => {
      let maxElev = 0;
      for (const { v, weight } of candidates) {
        const dist = Math.min(Math.hypot(x - v.ax, z - v.az), Math.hypot(x - v.bx, z - v.bz));
        if (dist < RAMP_LEN) {
          const u = 1 - dist / RAMP_LEN;
          const s = u * u * (3 - 2 * u);
          const elev = (v.deckY - pc.ground) * s * weight;
          if (elev > maxElev) maxElev = elev;
        }
      }
      return pc.ground + maxElev;
    };

    pc.yA = elevAt(pc.ax, pc.az);
    pc.yB = elevAt(pc.bx, pc.bz);
    pc.yMid = (pc.yA + pc.yB) / 2;
  }
  const keptOn = (tr, s) => {
    const kept = keptAt.get(tr.railIndex);
    return !!kept[Math.min(kept.length - 1, Math.max(0, Math.floor((s / tr.len) * kept.length)))];
  };

  // --- Corridor boundary --------------------------------------------------------------------------------------------
  // For each side of each track: a vertex RAIL_FENCE_O out at every piece joint (mitred on the averaged normal), and a
  // segment over every kept piece whose side is an outer edge (no other track within ~6 m beyond the fence) and whose
  // samples all keep clear: on land, RAIL_FENCE_ROAD outside every roadway (and off road decks), RAIL_MAST_TRAM from
  // every tram track, off every rail bed (3 m from any track centreline, so 0.5 m past a bed's foot)
  const plazaBoxes = PLAZAS.map((pl) => {
    const xs = pl.ring.map((q) => q.x);
    const zs = pl.ring.map((q) => q.z);
    return { pl, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });
  const inPlaza = (x, z) => plazaBoxes.some(({ pl, x0, x1, z0, z1 }) => {
    if (x < x0 || x > x1 || z < z0 || z > z1) return false;
    let inside = false;
    const r = pl.ring;
    for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
      if ((r[i].z > z) !== (r[k].z > z) && x < r[k].x + ((z - r[k].z) * (r[i].x - r[k].x)) / (r[i].z - r[k].z)) inside = !inside;
    }
    return inside;
  });
  const fenceClear = (x, z) => isLand(x, z) && !underDeck(x, z) && !roadWithin(x, z, RAIL_FENCE_ROAD) && !tramWithin(x, z, RAIL_MAST_TRAM) &&
    !railWithin(x, z, 3);
  const runs = []; // [{ railIndex, side, pts: [{ x, z }], solid: [0|1 per segment], s0 }]
  for (const tr of tracks) {
    const { geo, kept } = trackGeo.get(tr.railIndex);
    const n = geo.length;
    const dirs = geo.map(({ A, B }) => {
      const L = Math.hypot(B.x - A.x, B.z - A.z) || 1;
      return { dx: (B.x - A.x) / L, dz: (B.z - A.z) / L };
    });
    for (const side of [1, -1]) {
      // vertex k is the joint before piece k (k = n: the end of the last piece)
      const vert = (k) => {
        const a = dirs[Math.max(0, k - 1)];
        const b = dirs[Math.min(n - 1, k)];
        let nx = -(a.dz + b.dz);
        let nz = a.dx + b.dx;
        const L = Math.hypot(nx, nz) || 1;
        nx /= L;
        nz /= L;
        const mitre = Math.max(0.7, nx * -b.dz + nz * b.dx);
        const P = k < n ? geo[k].A : geo[n - 1].B;
        return { x: P.x + (nx * side * RAIL_FENCE_O) / mitre, z: P.z + (nz * side * RAIL_FENCE_O) / mitre };
      };
      let run = null;
      for (let i = 0; i < n; i++) {
        let ok = !!kept[i];
        let solid = 0;
        if (ok) {
          const a = run ? run.pts[run.pts.length - 1] : vert(i);
          const b = vert(i + 1);
          const nx = -dirs[i].dz * side;
          const nz = dirs[i].dx * side;
          // outer edge: no track centre within 5.5 m of a point 3 m beyond the fence (tested first: it rejects most)
          for (const t of [0.5, 0, 1]) {
            const x = a.x + (b.x - a.x) * t + nx * 3;
            const z = a.z + (b.z - a.z) * t + nz * 3;
            if (railWithin(x, z, 5.5)) ok = false;
            if (!ok) break;
          }
          for (const t of [0, 0.25, 0.5, 0.75, 1]) {
            if (!ok || !fenceClear(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) ok = false;
            if (!ok) break;
          }
          if (ok) {
            // a street, a block, a plaza or open land (the station car parks are unmapped ground) within 12 m beyond:
            // the solid wall; the fence alone between parallel track bundles and along the water
            const mx = (a.x + b.x) / 2;
            const mz = (a.z + b.z) / 2;
            for (const d of [3, 6, 9, 12]) {
              const x = mx + nx * d;
              const z = mz + nz * d;
              if (!isLand(x, z)) continue;
              if (roadWithin(x, z, 0) || blockAt(x, z) || inPlaza(x, z) || (d >= 6 && !railWithin(x, z, 6))) solid = 1;
              if (solid) break;
            }
            if (!run) {
              run = { railIndex: tr.railIndex, side, pts: [a], solid: [], s0: geo[i].s0 };
              runs.push(run);
            }
            run.pts.push(b);
            run.solid.push(solid);
          }
        }
        if (!ok) run = null;
      }
    }
  }
  // Runs meeting end to end across a switch (another track chain) are joined at the midpoint of their ends
  const runEnds = [];
  for (const r of runs) runEnds.push(r.pts[0], r.pts[r.pts.length - 1]);
  const endGrid = segmentGrid(16, true);
  runEnds.forEach((p, i) => endGrid.add(p.x, p.z, p.x, p.z, i));
  for (let i = 0; i < runEnds.length; i++) {
    const p = runEnds[i];
    const h = endGrid.nearest(p.x, p.z, 2, (sg) => sg.data !== i && sg.data !== (i ^ 1));
    if (!h || h.seg.data < i) continue;
    const q = runEnds[h.seg.data];
    const mx = (p.x + q.x) / 2;
    const mz = (p.z + q.z) / 2;
    p.x = q.x = mx;
    p.z = q.z = mz;
  }
  // Close the visible gaps: a stub from each run end to the nearest other run end or end-wall corner within RAIL_STUB
  // (a switch the snap above missed, a run stopping short of a cut), when the stub itself keeps the boundary's
  // clearances
  const targets = []; // { x, z, run }: run ends (run: the run's index) and end-wall corners (run: -1)
  runs.forEach((r, i) => targets.push({ ...r.pts[0], run: i }, { ...r.pts[r.pts.length - 1], run: i }));
  for (const e of ends) {
    for (const sg of [1, -1]) targets.push({ x: e.x - e.dz * sg * (RAIL_FENCE_O + 0.15), z: e.z + e.dx * sg * (RAIL_FENCE_O + 0.15), run: -1 });
  }
  const targetGrid = segmentGrid(16, true);
  targets.forEach((t, i) => targetGrid.add(t.x, t.z, t.x, t.z, i));
  const stubRuns = [];
  const stubbed = new Set();
  for (let i = 0; i < targets.length; i++) {
    const a = targets[i];
    if (a.run < 0) continue;
    const h = targetGrid.nearest(a.x, a.z, RAIL_STUB, (sg) => targets[sg.data].run !== a.run);
    if (!h || h.d < 0.3) continue;
    const j = h.seg.data;
    const b = targets[j];
    const pair = Math.min(i, j) * 1e6 + Math.max(i, j);
    if (stubbed.has(pair)) continue;
    let ok = true;
    for (let t = 0; t <= 1 + 1e-9 && ok; t += 0.25 / Math.max(1, h.d)) {
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      // the stub may touch its own ends' beds only as close as the runs themselves do
      ok = isLand(x, z) && !roadWithin(x, z, RAIL_FENCE_ROAD) && !tramWithin(x, z, RAIL_MAST_TRAM) && !railWithin(x, z, 3);
    }
    if (!ok) continue;
    stubbed.add(pair);
    const ra = runs[a.run];
    stubRuns.push({ railIndex: ra.railIndex, side: ra.side, pts: [{ x: a.x, z: a.z }, { x: b.x, z: b.z }], solid: [ra.solid[0]], s0: 0, stub: true });
  }
  runs.push(...stubRuns);

  const fenceGrid = segmentGrid(32, true);
  for (const r of runs) {
    for (let k = 0; k + 1 < r.pts.length; k++) fenceGrid.add(r.pts[k].x, r.pts[k].z, r.pts[k + 1].x, r.pts[k + 1].z, r);
  }
  const fenceDist = (x, z, r = 2) => {
    const h = fenceGrid.nearest(x, z, r);
    return h ? h.d : r;
  };

  // --- Overhead line supports ---------------------------------------------------------------------------------------
  // Every track is taken as electrified (PKP 3 kV DC; GEO.rail has no electrified tag)
  const masts = [];
  const arms = [];
  const portals = [];
  const droppers = [];
  const supported = segmentGrid(32, true);
  const mastAt = (x, z, h) => {
    for (const q of masts) if (Math.abs(q.x - x) < 1.5 && Math.abs(q.z - z) < 1.5) return q;
    const q = { x, z, h };
    masts.push(q);
    return q;
  };
  // On a block only within 3.5 m of its curb: the lots (and their buildings) stand 4.6 m behind it
  const offLots = (x, z) => !blockAt(x, z) || [0, 1, 2, 3, 4, 5, 6, 7].some((k) => {
    const a = (k * Math.PI) / 4;
    return !blockAt(x + Math.cos(a) * 3.5, z + Math.sin(a) * 3.5);
  });
  // A mast outside a canopy deck must clear the roof edge by its 0.2 m footprint; interior roof openings remain valid.
  const clear = (x, z) => isLand(x, z) && !underDeck(x, z) && !roadWithin(x, z, RAIL_MAST_ROAD) && !tramWithin(x, z, RAIL_MAST_TRAM) &&
    !railWithin(x, z, RAIL_KEEP) && !fenceGrid.within(x, z, 0.4) && offLots(x, z) &&
    (!!canopyKeepout.at(x, z, 0.001, 8.2) || canopyKeepout.isClear(x, z, 0.2, 8.2));
  // A support line a-b must not reach over a roadway or a tram track
  const spanClear = (ax, az, bx, bz) => {
    if (tramGrid.crossing(ax, az, bx, bz).length) return false;
    const L = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d <= L; d += 1) {
      const t = d / (L || 1);
      if (roadWithin(ax + (bx - ax) * t, az + (bz - az) * t, 0.5)) return false;
    }
    return true;
  };
  const march = (x, z, nx, nz, maxO) => {
    for (let o = RAIL_KEEP; o <= maxO; o += 0.25) {
      const px = x + nx * o;
      const pz = z + nz * o;
      if (!isLand(px, pz)) return null;
      if (clear(px, pz)) return { x: px, z: pz, o };
    }
    return null;
  };
  const mark = (x, z, tr) => supported.add(x - 0.1, z, x + 0.1, z, tr);
  // A cantilever mast beside the track at P, else a portal over the yard; false when neither fits
  const support = (tr, P) => {
    const nx = -P.dz;
    const nz = P.dx;
    const sides = [march(P.x, P.z, nx, nz, RAIL_ARM_REACH), march(P.x, P.z, -nx, -nz, RAIL_ARM_REACH)]
      .filter((sd) => sd && spanClear(sd.x, sd.z, P.x, P.z)).sort((a, b) => a.o - b.o);
    if (sides.length) {
      const side = sides[0];
      const q = mastAt(side.x, side.z, 8.2);
      const ux = (P.x - q.x) / side.o;
      const uz = (P.z - q.z) / side.o;
      const arm = { ax: q.x, az: q.z, bx: P.x + ux * 0.3, bz: P.z + uz * 0.3 };
      arms.push(arm);
      for (const c of railGrid.crossing(arm.ax, arm.az, arm.bx, arm.bz)) mark(c.x, c.z, c.seg.data);
      mark(P.x, P.z, tr);
      return true;
    }
    // In a yard: a portal from the first clear spot on each side, its beam carrying every track it crosses
    const PR = march(P.x, P.z, nx, nz, RAIL_PORTAL_REACH);
    const PL = march(P.x, P.z, -nx, -nz, RAIL_PORTAL_REACH);
    if (!PR || !PL || !spanClear(PL.x, PL.z, PR.x, PR.z)) return false;
    const a = mastAt(PL.x, PL.z, 9.6);
    const b = mastAt(PR.x, PR.z, 9.6);
    portals.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z });
    for (const c of railGrid.crossing(a.x, a.z, b.x, b.z)) {
      droppers.push({ x: c.x, z: c.z });
      mark(c.x, c.z, c.seg.data);
    }
    return true;
  };
  // The wire ends at every cut end: a support 1.5 m back from it (or further in, up to 8 m, if none fits there)
  for (const e of ends) {
    if (supported.within(e.x, e.z, 3, (sg) => sg.data === e.tr)) continue;
    for (const inset of [1.5, 4, 8]) {
      const s = e.s + e.inward * inset;
      if (!keptOn(e.tr, s)) continue;
      if (support(e.tr, pointAt(e.tr, s))) break;
    }
  }
  for (const tr of tracks) {
    if (tr.len < 30) continue;
    const count = Math.max(1, Math.round(tr.len / RAIL_STATION));
    for (let i = 0; i < count; i++) {
      const s = ((i + 0.5) * tr.len) / count;
      if (!keptOn(tr, s)) continue;
      const P = pointAt(tr, s);
      if (supported.within(P.x, P.z, RAIL_STATION * 0.4, (sg) => sg.data === tr)) continue;
      support(tr, P);
    }
  }
  // --- Player keep-out ----------------------------------------------------------------------------------------------
  // A 1 m raster in 64 m tiles: each kept piece's rectangle RAIL_KEEPOUT either side (0.25 m past its ends, under the
  // end walls), and on a side that is not an outer edge (so has no boundary), the ground out to the other track when
  // the way across stays clear of roads and tram tracks (the strips between bundles that are fenced on neither side)
  const tiles = new Map();
  const tileKey = (tx, tz) => (tx + 512) * 1024 + (tz + 512); // small integers (±32 km): fast Map keys
  let corridorCells = 0;
  const fillRect = (ax, az, dx, dz, len, o0, o1) => {
    const nx = -dz;
    const nz = dx;
    // The rotated rectangle's four corners, without the temporary arrays: the scan below only needs their bounds.
    const x0 = ax + nx * o0 - dx * 0.25, z0 = az + nz * o0 - dz * 0.25;
    const x1 = ax + nx * o1 - dx * 0.25, z1 = az + nz * o1 - dz * 0.25;
    const x2 = ax + nx * o0 + dx * (len + 0.25), z2 = az + nz * o0 + dz * (len + 0.25);
    const x3 = ax + nx * o1 + dx * (len + 0.25), z3 = az + nz * o1 + dz * (len + 0.25);
    const minX = Math.min(x0, x1, x2, x3), maxX = Math.max(x0, x1, x2, x3);
    const minZ = Math.min(z0, z1, z2, z3), maxZ = Math.max(z0, z1, z2, z3);
    const ix0 = Math.floor(minX), ix1 = Math.floor(maxX);
    const iz0 = Math.floor(minZ), iz1 = Math.floor(maxZ);
    const cellInside = (ix, iz) => {
      const cx = ix + 0.5 - ax;
      const cz = iz + 0.5 - az;
      const u = cx * dx + cz * dz;
      const o = cx * nx + cz * nz;
      return !(u < -0.25 || u > len + 0.25 || o < o0 || o > o1);
    };
    const bound = (slope, off, lo, hi, out) => {
      if (slope > 0) { out[0] = (lo - off) / slope; out[1] = (hi - off) / slope; }
      else if (slope < 0) { out[0] = (hi - off) / slope; out[1] = (lo - off) / slope; }
      else if (off < lo || off > hi) return false;
      else { out[0] = -Infinity; out[1] = Infinity; }
      return true;
    };
    const uB = [0, 0], oB = [0, 0];
    for (let iz = iz0; iz <= iz1; iz++) {
      const cz = iz + 0.5 - az;
      // along = ix*dx + U0 and across = ix*nx + O0 on this row; each is monotone in ix, so the true cells form one run
      const U0 = (0.5 - ax) * dx + cz * dz;
      const O0 = (0.5 - ax) * nx + cz * nz;
      if (!bound(dx, U0, -0.25, len + 0.25, uB) || !bound(nx, O0, o0, o1, oB)) continue;
      let lo = Math.ceil(Math.max(uB[0], oB[0])) - 2;
      let hi = Math.floor(Math.min(uB[1], oB[1])) + 2;
      if (lo < ix0) lo = ix0;
      if (hi > ix1) hi = ix1;
      if (lo > hi) continue;
      while (lo <= hi && !cellInside(lo, iz)) lo++;
      if (lo > hi) continue;
      while (hi > lo && !cellInside(hi, iz)) hi--;
      for (let ix = lo; ix <= hi;) {
        const tx = ix >> 6;
        const end = Math.min(hi, (tx + 1) * 64 - 1);
        const k = tileKey(tx, iz >> 6);
        let tile = tiles.get(k);
        if (!tile) tiles.set(k, (tile = new Uint8Array(KEEPOUT_TILE * KEEPOUT_TILE)));
        const base = (iz & 63) << 6;
        for (; ix <= end; ix++) {
          const c = (ix & 63) + base;
          if (!tile[c]) corridorCells++;
          tile[c] = 1;
        }
      }
    }
  };
  let bands = 0;
  for (const pc of pieces) {
    const len = Math.hypot(pc.bx - pc.ax, pc.bz - pc.az);
    const dx = (pc.bx - pc.ax) / len;
    const dz = (pc.bz - pc.az) / len;
    fillRect(pc.ax, pc.az, dx, dz, len, -RAIL_KEEPOUT, RAIL_KEEPOUT);
    // In 2 m steps, so a band follows a neighbour that converges or diverges instead of overshooting it
    const steps = Math.max(1, Math.round(len / 2));
    for (const sg of [1, -1]) {
      const nx = -dz * sg;
      const nz = dx * sg;
      for (let q = 0; q < steps; q++) {
        const s0 = (q * len) / steps;
        const s1 = ((q + 1) * len) / steps;
        const px = pc.ax + dx * (s0 + s1) / 2;
        const pz = pc.az + dz * (s0 + s1) / 2;
        // The other track that keeps this side from being an outer edge (the boundary's own test: a track centre
        // within 5.5 m of a point 3 m beyond the fence line), if any
        const h = railGrid.nearest(px + nx * (RAIL_FENCE_O + 3), pz + nz * (RAIL_FENCE_O + 3), 5.5);
        if (!h) continue;
        const reach = (h.qx - px) * nx + (h.qz - pz) * nz;
        // tracks up to 2 × RAIL_KEEPOUT apart already close up (most of a yard)
        if (reach <= 2 * RAIL_KEEPOUT) continue;
        let ok = true;
        for (let o = RAIL_KEEPOUT; o <= reach && ok; o += 1) {
          const x = px + nx * o;
          const z = pz + nz * o;
          ok = isLand(x, z) && !roadWithin(x, z, 3) && !tramWithin(x, z, 2.5);
        }
        if (!ok) continue;
        bands++;
        // the strip between the two rectangles (with 0.5 m of overlap)
        const o0 = RAIL_KEEPOUT - 0.5;
        const o1 = reach - RAIL_KEEPOUT + 0.5;
        fillRect(pc.ax + dx * s0, pc.az + dz * s0, dx, dz, s1 - s0, sg > 0 ? o0 : -o1, sg > 0 ? o1 : -o0);
      }
    }
  }
  const corridor = {
    cells: corridorCells,
    bands,
    // Is (x, z) inside the railway corridor? (allocation-free; ground players may not enter)
    has: createRailCorridorTest(tiles)
  };
  // --- Grade-separated railway crossings -----------------------------------------------------------------------------
  // All railway-roadway intersections (including Św. Michała, Krańcowa, Bałtycka, Gdyńska, Wrzesińska, Libelta)
  // are elevated on viaducts (rail.viaducts). Level crossing barriers and warning signals have been liquidated,
  // making road surfaces 100% collision-free and unobstructed.
  const crossingSites = [];
  const crossings = [];
  const barriers = [];
  const signals = [];

  // Clear corridor keep-out raster cells at level crossings so ground vehicles can pass smoothly:
  const clearCell = (ix, iz) => {
    const k = tileKey(ix >> 6, iz >> 6);
    const tile = tiles.get(k);
    if (!tile) return;
    const c = (ix & 63) + ((iz & 63) << 6);
    if (tile[c]) {
      tile[c] = 0;
      corridorCells--;
    }
  };

  // Clear cells around GEO.levelCrossings points on the roadway
  for (let k = 0; k + 1 < lx.length; k += 2) {
    const cx = lx[k];
    const cz = lx[k + 1];
    for (let iz = Math.floor(cz - 10); iz <= Math.floor(cz + 10); iz++) {
      for (let ix = Math.floor(cx - 10); ix <= Math.floor(cx + 10); ix++) {
        const x = ix + 0.5;
        const z = iz + 0.5;
        if (Math.hypot(x - cx, z - cz) <= 10 && roadWithin(x, z, 3.0)) {
          clearCell(ix, iz);
        }
      }
    }
  }

  corridor.cells = corridorCells;

  // Ground footprints (masts, barriers, signals and the boundary sampled every 2 m) for tests/tram-infra.test.cjs's network check
  const footprints = masts.map((q) => ({ minX: q.x - 0.25, maxX: q.x + 0.25, minZ: q.z - 0.25, maxZ: q.z + 0.25 }));
  for (const b of barriers) footprints.push({ minX: b.x - 0.25, maxX: b.x + 0.25, minZ: b.z - 0.25, maxZ: b.z + 0.25 });
  for (const s of signals) footprints.push({ minX: s.x - 0.15, maxX: s.x + 0.15, minZ: s.z - 0.15, maxZ: s.z + 0.15 });
  for (const r of runs) {
    for (let k = 0; k + 1 < r.pts.length; k++) {
      const a = r.pts[k];
      const b = r.pts[k + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2));
      for (let j = 0; j <= steps; j++) {
        const x = a.x + ((b.x - a.x) * j) / steps;
        const z = a.z + ((b.z - a.z) * j) / steps;
        footprints.push({ minX: x - 0.15, maxX: x + 0.15, minZ: z - 0.15, maxZ: z + 0.15 });
      }
    }
  }
  return { tracks, pieces, dropped, level, ends, runs, corridor, masts, arms, portals, droppers, footprints, laneDist, roadDist,
    tramDist, railDist, crossings, barriers, signals, viaducts, elevationAt };
}

// --- Rendering ---------------------------------------------------------------------------------------------------------
// Name plate atlas: one 128 x 64 cell per stop name (a yellow "TRAMWAJ" band over the name in white on ZTM green).
// A 0.8 x 0.4 m plate at 128 px is 6.25 mm per texel, well under the 1-2 cm the screen resolves from the pavement; the
// old 256 x 128 cells cost 17.3 MB of GPU texture for a sign most players read at 2-5 m.
const PLATE_CELL = [128, 64];
function createPlateAtlas(names) {
  const cols = 8;
  const rows = Math.max(1, Math.ceil(names.length / cols));
  const c = document.createElement('canvas');
  c.width = cols * PLATE_CELL[0];
  c.height = rows * PLATE_CELL[1];
  const ctx = c.getContext('2d');
  names.forEach((name, i) => {
    const x0 = (i % cols) * PLATE_CELL[0];
    const y0 = Math.floor(i / cols) * PLATE_CELL[1];
    ctx.fillStyle = '#0d6b3f';
    ctx.fillRect(x0, y0, PLATE_CELL[0], PLATE_CELL[1]);
    ctx.fillStyle = '#f2c230';
    ctx.fillRect(x0 + 3, y0 + 3, PLATE_CELL[0] - 6, 17);
    ctx.fillStyle = '#0d3b24';
    ctx.font = '800 12px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TRAMWAJ', x0 + PLATE_CELL[0] / 2, y0 + 12);
    ctx.fillStyle = '#ffffff';
    let size = 17;
    ctx.font = `700 ${size}px Inter, Arial, sans-serif`;
    while (size > 7 && ctx.measureText(name).width > PLATE_CELL[0] - 10) {
      size -= 1;
      ctx.font = `700 ${size}px Inter, Arial, sans-serif`;
    }
    ctx.fillText(name, x0 + PLATE_CELL[0] / 2, y0 + 42);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, cols, rows };
}

// Instanced mesh from a list of matrices (and optional per-instance attributes), or null when the list is empty
function instanced(name, geo, mat, matrices, attrs = {}, shadow = true) {
  if (!matrices.length) return null;
  const g = geo.clone();
  for (const [key, { size, data }] of Object.entries(attrs)) {
    g.setAttribute(key, new THREE.InstancedBufferAttribute(new Float32Array(data), size));
  }
  const mesh = new THREE.InstancedMesh(g, mat, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.name = name;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

// Ballast from different mapped tracks can overlap. Keep one height offset per track so the box-filtered sleeper
// patterns do not fight in the overlap, including where both tracks use the same material.
function railBallastLayers(rail) {
  const tracks = new Map();
  const add = (id, piece) => {
    if (!tracks.has(id)) tracks.set(id, []);
    tracks.get(id).push(piece);
  };
  for (const piece of rail.pieces) add(piece.railIndex, piece);
  for (const span of rail.viaducts || []) {
    for (const piece of span.pieces) add(span.railIndex, piece);
  }

  const cells = new Map();
  const layers = new Map();
  const cellSize = 16;
  const pad = RAIL_BED_TOP_W / 2 + 0.025; // conservative box including rendered end extension
  for (const [id, pieces] of tracks) {
    const taken = new Set();
    const bounds = [];
    for (const { ax, az, bx, bz } of pieces) {
      const x0 = Math.min(ax, bx) - pad, x1 = Math.max(ax, bx) + pad;
      const z0 = Math.min(az, bz) - pad, z1 = Math.max(az, bz) + pad;
      const box = { x0, x1, z0, z1, layer: -1 };
      bounds.push(box);
      for (let ix = Math.floor(x0 / cellSize); ix <= Math.floor(x1 / cellSize); ix++) {
        for (let iz = Math.floor(z0 / cellSize); iz <= Math.floor(z1 / cellSize); iz++) {
          const key = ix * 100003 + iz;
          if (!cells.has(key)) cells.set(key, []);
          const list = cells.get(key);
          for (const other of list) {
            if (other.layer >= 0 && x0 < other.x1 && x1 > other.x0 && z0 < other.z1 && z1 > other.z0) {
              taken.add(other.layer);
            }
          }
          list.push(box);
        }
      }
    }
    let layer = id % 5;
    if (taken.has(layer)) {
      layer = 0;
      while (taken.has(layer)) layer++;
    }
    layers.set(id, layer * RAIL_BALLAST_LAYER);
    for (const box of bounds) box.layer = layer;
  }
  return layers;
}

// Player colliders for the stop furniture. The shelter, sign and machine stand turned with the track, so each is an
// oriented box: the old world AABB flattened the shelter's local depth to hx + hz at 45°, reaching up to 2.28 m past
// the glass on the real stops, and a single solid shelter box blocked the open front. Each shelter now gets four OBBs
// matching its ground-level visuals (back glass + back posts, left end glass + posts, right advert + posts, and the
// bench), leaving the open front (+z) enterable under the 2.5 m roof.
function stopFurnitureColliders(stops) {
  const colliders = [];
  const box = (x, z, hx, hz, yaw, maxY) => {
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const ex = Math.abs(cs) * hx + Math.abs(sn) * hz;
    const ez = Math.abs(sn) * hx + Math.abs(cs) * hz;
    colliders.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, maxY, obb: { cx: x, cz: z, hx, hz, cs, sn } });
  };
  for (const st of stops) {
    if (st.shelter) {
      const { x, y, z, yaw, len } = st.shelter;
      const s = len / 4.4;
      const cs = Math.cos(yaw);
      const sn = Math.sin(yaw);
      const part = (lx, lz, hx, hz, maxY) => box(x + lx * cs + lz * sn, z - lx * sn + lz * cs, hx, hz, yaw, maxY);
      part(0, -0.62, 2.185 * s, 0.035, y + 2.6); // back glass + back posts
      part(-2.15 * s, 0, 0.035 * s, 0.655, y + 2.6); // left end glass + left posts
      part(2.15 * s, 0, 0.05 * s, 0.655, y + 2.6); // right advert box + right posts
      part(0, -0.38, 1.2 * s, 0.2, y + 0.5); // bench
    }
    if (st.sign) {
      const { x, y, z } = st.sign;
      box(x, z, 0.08, 0.08, 0, y + 3);
    }
    if (st.machine) {
      const { x, y, z, yaw } = st.machine;
      box(x, z, 0.31, 0.24, yaw, y + 1.8);
    }
  }
  return colliders;
}

/**
 * Builds the rails, overhead line and stops into a `TramInfrastructure` group (a scene-culling root, main.js) and
 * returns { group, colliders, stops, railCorridor } (colliders: poles, masts, shelters, signs, machines, end walls and
 * the corridor boundary, for the player only; built after the road network, so nothing here closes a lane;
 * railCorridor(x, z): true inside the railway corridor, which ground players may not enter).
 */
function buildTramInfrastructure(scene, network, layouts = null) {
  const layout = layouts?.tram || layoutTramInfrastructure(network);
  const {
    tracks, pieces: tramPieces, decks, stops, poles, spans, arms, rosettes, droppers, bufferStops, sheltersMoved,
    sheltersDropped
  } = layout;
  const group = new THREE.Group();
  group.name = 'TramInfrastructure';
  const colliders = [];
  const dummy = new THREE.Object3D();
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const M = () => {
    dummy.updateMatrix();
    return dummy.matrix.clone();
  };
  // Unit box along local x from a to b, w wide (z) and h tall (y), its centre at height y
  const beam = (ax, ay, az, bx, by, bz, w, h, ext = 0) => {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const L = Math.hypot(dx, dy, dz) + ext;
    dummy.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    dummy.rotation.set(0, Math.atan2(-dz, dx), Math.atan2(dy, Math.hypot(dx, dz)), 'YZX');
    dummy.scale.set(L, h, w);
    return M();
  };

  // --- Materials ----------------------------------------------------------------------------------------------------
  // Rail heads: polished running surface on top, dark weathered steel on the sides. Widen top roughness as pixel
  // footprint exceeds rail width so distant rails do not break into sub-pixel specular dots.
  const railMat = new THREE.MeshStandardNodeMaterial();
  const top = step(0.5, normalGeometry.y);
  const railFw = fwidth(positionWorld.xz);
  const railTopRough = mix(float(0.32), float(0.78), smoothstep(0.03, 0.12, max(abs(railFw.x), abs(railFw.y))));
  railMat.colorNode = mix(color(0x3d332c), color(0xa9aaa6), top);
  railMat.metalnessNode = mix(float(0.35), float(0.9), top);
  railMat.roughnessNode = mix(float(0.8), railTopRough, top);
  const grooveMat = new THREE.MeshStandardNodeMaterial({ color: 0x141414, roughness: 0.95 });
  // Mainline bed: grey granite with the sleepers' 2.6 m on its 4 m top (RAIL_BED_W at the foot), slopes below
  const createBallastMaterial = (sleeperZ, topNy, side, topStone, sleeperColor) => {
    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 });
    mat.colorNode = Fn(() => {
      const tie = attribute('tie', 'vec2');
      const along = positionGeometry.x.add(0.5).mul(tie.x).add(tie.y).div(0.6);
      const fw = max(fwidth(along), 0.0001);
      // box-filtered 40% duty sleepers, fading to their mean coverage once a period is under a couple of pixels
      const pulse = clamp(float(0.2).sub(abs(fract(along).sub(0.5))).div(fw).add(0.5), 0.0, 1.0);
      const sleeper = mix(pulse, float(0.4), smoothstep(0.25, 0.6, fw))
        .mul(step(abs(positionGeometry.z), sleeperZ)).mul(step(topNy, normalGeometry.y));
      const stone = mix(color(side), color(topStone), step(topNy, normalGeometry.y));
      return mix(stone, color(sleeperColor), sleeper);
    })();
    return mat;
  };
  const railBallastMat = createBallastMaterial(RAIL_SLEEPER / 2 / RAIL_BED_W, 0.95, 0x605c57, 0x7a756e, 0xa3a199);
  const endWallMat = new THREE.MeshStandardNodeMaterial({ color: 0x9a958c, roughness: 0.9 }); // concrete end walls
  const steelMat = new THREE.MeshStandardNodeMaterial({ color: 0x4f5650, roughness: 0.55, metalness: 0.7 });
  // Data-edge buffer stop: a red/white striped beam on a dark steel frame. The box-filtered pulse fades the 0.4 m bands
  // to their mean once one is under a pixel, like the ballast sleepers, so they do not shimmer from the air. The 0.25
  // half-width spans 0.5 of the phase period (50% duty): three red and three white bands across the 2.4 m beam.
  const bufferBeamMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.5, metalness: 0.2 });
  bufferBeamMat.colorNode = Fn(() => {
    const phase = positionGeometry.x.mul(1.25); // one red/white pair per 0.8 m
    const fw = max(fwidth(phase), 0.0001);
    const pulse = clamp(float(0.25).sub(abs(fract(phase).sub(0.5))).div(fw).add(0.5), 0.0, 1.0);
    return mix(color(0xc42026), color(0xf1eee6), mix(pulse, float(0.5), smoothstep(0.25, 0.6, fw)));
  })();
  // 2.4 m beam spans the rails; the frame's 0.9 m posts stand 1.8 m apart, clear of the 1.435 m gauge.
  const bufferBeamGeo = new THREE.BoxGeometry(2.4, 0.4, 0.16).translate(0, 0.74, 0);
  const bufferFrameGeo = mergeGeometries([
    new THREE.BoxGeometry(0.14, 0.9, 0.14).translate(0.9, 0.45, 0),
    new THREE.BoxGeometry(0.14, 0.9, 0.14).translate(-0.9, 0.45, 0),
    new THREE.BoxGeometry(0.34, 0.08, 0.44).translate(0.9, 0.04, 0),
    new THREE.BoxGeometry(0.34, 0.08, 0.44).translate(-0.9, 0.04, 0)
  ].map((g) => g.toNonIndexed()));
  const wireMat = new THREE.MeshStandardNodeMaterial({ color: 0x3b3027, roughness: 0.5, metalness: 0.8 });
  const platformMat = createCurbMaterial();
  const edgeMat = new THREE.MeshStandardNodeMaterial({ color: 0xd8c55a, roughness: 0.7 }); // tactile edge strip
  const frameMat = new THREE.MeshStandardNodeMaterial({ color: 0x2c3330, roughness: 0.45, metalness: 0.6 });
  const glassMat = new THREE.MeshStandardNodeMaterial({
    color: 0xb8d0d4, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false,
    side: THREE.DoubleSide
  });
  glassMat.mrtNode = transparentEffectMRT;
  // Back-lit advert panel in the shelter's end wall: a pale print by day, lit after dusk (street-details.js lamps'
  // smoothstep on uInteriorGlow)
  const adMat = new THREE.MeshBasicNodeMaterial();
  adMat.colorNode = mix(color(0x6f8c9a), color(0xe8f2ff).mul(1.6), smoothstep(0.4, 1.1, cityUniforms.uInteriorGlow));
  const machineMat = new THREE.MeshStandardNodeMaterial({ color: 0xf0c419, roughness: 0.45, metalness: 0.3 });
  const screenMat = new THREE.MeshBasicNodeMaterial();
  screenMat.colorNode = mix(color(0x1d2a30), color(0x9fd4ff).mul(1.2), smoothstep(0.4, 1.1, cityUniforms.uInteriorGlow));

  // --- 1. Rails -----------------------------------------------------------------------------------------------------
  // There is no tram track bed: each piece lies on the asphalt (head top 0.016, above the 0.012 m road paint) or on a
  // curb island's 0.22 m paving. The 0.05 m rail is centred 0.025 m below that top, so its foot stays buried in the
  // ground instead of floating; the 0.014 m groove top sits 2 mm under the head so the two do not z-fight.
  const railM = [];
  const grooveM = [];
  for (const { ax, az, bx, bz, ground } of tramPieces) {
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    const len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    const headTop = ground + 0.016;
    for (const sg of [1, -1]) {
      const o = sg * (GAUGE / 2 + HEAD_W / 2);
      dummy.position.set(mx - dz * o, headTop - 0.025, mz + dx * o);
      dummy.rotation.set(0, Math.atan2(-dz, dx), 0);
      dummy.scale.set(len + 0.03, 0.05, HEAD_W);
      railM.push(M());
      const og = sg * (GAUGE / 2 - GROOVE_W / 2);
      dummy.position.set(mx - dz * og, headTop - 0.022, mz + dx * og);
      dummy.scale.set(len + 0.03, 0.04, GROOVE_W);
      grooveM.push(M());
    }
  }

  // --- 1b. Data-edge buffer stops -----------------------------------------------------------------------------------
  // The rails end at the OSM snapshot edge; the beam (2.4 m) stays inside the 1.5 m building keep-off the outskirts
  // generator applies to every tram track. No colliders: the data-edge ends all lie outside the detail box, where
  // ground modes never go.
  const bufferBeamM = [];
  const bufferFrameM = [];
  for (const b of bufferStops || []) {
    dummy.position.set(b.x, 0, b.z);
    dummy.rotation.set(0, Math.atan2(b.dx, b.dz), 0); // local +z faces outward along the track
    dummy.scale.set(1, 1, 1);
    bufferBeamM.push(M());
    bufferFrameM.push(M());
  }

  // --- 2. Overhead line ---------------------------------------------------------------------------------------------
  const poleM = [];
  const wireM = [];
  const spanM = [];
  const armM = [];
  const rosetteM = [];
  for (const q of poles) {
    dummy.position.set(q.x, q.h / 2, q.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, q.h, 1);
    poleM.push(M());
    colliders.push({ minX: q.x - 0.16, maxX: q.x + 0.16, minZ: q.z - 0.16, maxZ: q.z + 0.16, maxY: q.h });
  }
  for (const sp of spans) spanM.push(beam(sp.ax, SPAN_Y + 0.15, sp.az, sp.bx, SPAN_Y + 0.15, sp.bz, 0.018, 0.018));
  for (const a of arms) {
    armM.push(beam(a.ax, SPAN_Y, a.az, a.bx, SPAN_Y, a.bz, 0.07, 0.07));
    // diagonal stay from higher up the pole to the arm's middle
    armM.push(beam(a.ax, SPAN_Y + 0.9, a.az, (a.ax + a.bx) / 2, SPAN_Y, (a.az + a.bz) / 2, 0.035, 0.035));
  }
  for (const r of rosettes) {
    dummy.position.set(r.x, SPAN_Y + 0.15, r.z);
    dummy.rotation.set(0, Math.atan2(r.nx, r.nz), 0);
    dummy.scale.set(1, 1, 1);
    rosetteM.push(M());
  }
  for (const d of droppers) wireM.push(beam(d.x, WIRE_Y, d.z, d.x, d.y0 + 0.15, d.z + 0.0001, 0.012, 0.012));
  // Contact wire: straight runs along each track, one piece per polyline segment (split at ~STATION)
  for (const tr of tracks) {
    for (let k = 0; k + 1 < tr.n; k++) {
      const ax = tr.p[2 * k];
      const az = tr.p[2 * k + 1];
      const bx = tr.p[2 * k + 2];
      const bz = tr.p[2 * k + 3];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.05) continue;
      const parts = Math.max(1, Math.ceil(L / STATION));
      for (let j = 0; j < parts; j++) {
        const t0 = j / parts;
        const t1 = (j + 1) / parts;
        const tm = (t0 + t1) / 2;
        const wx = ax + (bx - ax) * tm, wz = az + (bz - az) * tm;
        if (!trackGround(wx, wz) && !outsideBox(wx, wz)) continue;
        wireM.push(beam(ax + (bx - ax) * t0, WIRE_Y, az + (bz - az) * t0, ax + (bx - ax) * t1, WIRE_Y, az + (bz - az) * t1, 0.022, 0.022));
      }
    }
  }
  // Outskirts river spans (`decks`): a plain 6.5 m concrete slab at the flat world's road level under each
  // rail piece, 2 m longer at both ends to overlap its neighbours, with a steel side girder each side
  const deckM = [];
  const girderM = [];
  for (const d of decks) {
    const L = Math.hypot(d.bx - d.ax, d.bz - d.az);
    if (L < 0.01) continue;
    const ux = (d.bx - d.ax) / L, uz = (d.bz - d.az) / L;
    deckM.push(beam(d.ax - ux, -0.31, d.az - uz, d.bx + ux, -0.31, d.bz + uz, TRAM_DECK_W, 0.6));
    for (const sg of [-1, 1]) {
      const ox = -uz * sg * (TRAM_DECK_W / 2 - 0.12), oz = ux * sg * (TRAM_DECK_W / 2 - 0.12);
      girderM.push(beam(d.ax - ux + ox, 0.2, d.az - uz + oz, d.bx + ux + ox, 0.2, d.bz + uz + oz, 0.24, 1.0));
    }
  }

  // --- 2b. Mainline railway ----------------------------------------------------------------------------------------
  // Rail heads, wires, masts and arms join the tram meshes above (same geometry and material, no extra draw calls);
  // only the beds and the end walls are meshes of their own
  const rail = layouts?.rail || layoutRailInfrastructure(network);
  const ballastLayers = railBallastLayers(rail);
  const railBedM = [];
  const railTies = [];
  const endWallM = [];
  const viaductGirderM = [];
  for (const pc of rail.pieces) {
    const len = Math.hypot(pc.bx - pc.ax, pc.bz - pc.az);
    const dx = (pc.bx - pc.ax) / len;
    const dz = (pc.bz - pc.az) / len;
    const mx = (pc.ax + pc.bx) / 2;
    const mz = (pc.az + pc.bz) / 2;
    const dy = pc.yB - pc.yA;
    const len3D = Math.hypot(len, dy);
    const pitch = Math.atan2(dy, len);
    dummy.rotation.set(0, Math.atan2(-dz, dx), pitch, 'YZX');
    const bedTop = pc.yMid + RAIL_BED_TOP + ballastLayers.get(pc.railIndex);
    const bedBottom = pc.ground - 0.06;
    const bedH = bedTop - bedBottom;
    dummy.position.set(mx, (bedBottom + bedTop) / 2, mz);
    dummy.scale.set(len3D + 0.02, bedH, RAIL_BED_W);
    railBedM.push(M());
    railTies.push(len3D, pc.s0);
    const isRiverBridge = RAIL_BRIDGES.some((br) => br.links.some((l) => {
      for (let s = 0; s + 1 < l.pts.length; s++) {
        const a = l.pts[s], b = l.pts[s + 1];
        const ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1e-9;
        const t = Math.max(0, Math.min(1, ((mx - a.x) * ex + (mz - a.z) * ez) / L2));
        if (Math.hypot(a.x + t * ex - mx, a.z + t * ez - mz) <= l.width * 0.5 + 2) return true;
      }
      return false;
    }));
    if (isRiverBridge) {
      dummy.rotation.set(0, Math.atan2(-dz, dx), 0);
      // Keep the deck slab's top 1 cm below y = 0 (matching bridges.js DECK_Y = -0.01) so bridge approaches never
      // sit coplanar with city-grid's land deck.
      dummy.position.set(mx, -0.185, mz);
      dummy.scale.set(len + 0.05, 0.35, RAIL_BED_W);
      endWallM.push(M());
      for (const sg of [1, -1]) {
        const o = sg * (RAIL_BED_W / 2 + 0.1);
        dummy.position.set(mx - dz * o, 0.6, mz + dx * o);
        dummy.scale.set(len + 0.05, 1.2, 0.22);
        viaductGirderM.push(M());
      }
      if (Math.floor(pc.s0 / 16) !== Math.floor((pc.s0 + len) / 16)) {
        const pierH = 3.0 - 0.35;
        dummy.position.set(mx, -3.0 + pierH / 2, mz);
        dummy.scale.set(2.4, pierH, RAIL_BED_W + 0.6);
        endWallM.push(M());
      }
    }
    const topA = pc.yA + RAIL_BED_TOP + (pc.railIndex % 5) * RAIL_BALLAST_LAYER;
    const topB = pc.yB + RAIL_BED_TOP + (pc.railIndex % 5) * RAIL_BALLAST_LAYER;
    for (const sg of [1, -1]) {
      const o = sg * (GAUGE / 2 + HEAD_W / 2);
      const ax = pc.ax - dz * o;
      const az = pc.az + dx * o;
      const bx = pc.bx - dz * o;
      const bz = pc.bz + dx * o;
      railM.push(beam(ax, topA + RAIL_HEAD_H / 2, az, bx, topB + RAIL_HEAD_H / 2, bz, HEAD_W, RAIL_HEAD_H, 0.02));
    }
  }
  // Level crossings: the heads flush with the road (or the sidewalk) and a flangeway groove inside each, as on the
  // street-running tram track; no bed
  for (const pc of rail.level) {
    const len = Math.hypot(pc.bx - pc.ax, pc.bz - pc.az);
    const dx = (pc.bx - pc.ax) / len;
    const dz = (pc.bz - pc.az) / len;
    const mx = (pc.ax + pc.bx) / 2;
    const mz = (pc.az + pc.bz) / 2;
    const top = pc.ground + RAIL_LEVEL_TOP;
    dummy.rotation.set(0, Math.atan2(-dz, dx), 0);
    for (const sg of [1, -1]) {
      const o = sg * (GAUGE / 2 + HEAD_W / 2);
      dummy.position.set(mx - dz * o, top - 0.025, mz + dx * o);
      dummy.scale.set(len + 0.03, 0.05, HEAD_W);
      railM.push(M());
      const og = sg * (GAUGE / 2 - GROOVE_W / 2);
      dummy.position.set(mx - dz * og, top - 0.022, mz + dx * og);
      dummy.scale.set(len + 0.03, 0.04, GROOVE_W);
      grooveM.push(M());
    }
  }
  // End walls: a 0.5 m concrete wall across the corridor (bed and boundary) at each cut, standing just into the gap.
  // At viaducts the abutment wall stands under the deck (from ground to yClearance), acting as the retaining wall
  // of the ramp embankment, while overhead the tracks and trains run unobstructed across the underpass
  for (const e of rail.ends) {
    const cx = e.x + e.dx * 0.25;
    const cz = e.z + e.dz * 0.25;
    const w = 2 * (RAIL_FENCE_O + 0.15); // reaching the corridor boundary on both sides
    const h = e.viaduct ? e.yClearance : e.ground + RAIL_END_H;
    dummy.position.set(cx, (h - 0.1) / 2, cz);
    dummy.rotation.set(0, Math.atan2(-e.dz, e.dx), 0);
    dummy.scale.set(0.5, h + 0.1, w);
    endWallM.push(M());
    // buildingContact's frame: lx = dx·cs - dz·sn along the track, lz across it
    const ex = Math.abs(e.dx) * 0.25 + Math.abs(e.dz) * w / 2;
    const ez = Math.abs(e.dz) * 0.25 + Math.abs(e.dx) * w / 2;
    colliders.push({ minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, maxY: h,
      obb: { cx, cz, hx: 0.25, hz: w / 2, cs: e.dx, sn: -e.dz } });
  }
  // Viaduct spans: raised steel plate girders, deck slab and tracks bridging cut tracks over roadways
  for (const v of rail.viaducts || []) {
    for (const p of v.pieces) {
      const len = Math.hypot(p.bx - p.ax, p.bz - p.az);
      if (len < 0.01) continue;
      const dx = (p.bx - p.ax) / len;
      const dz = (p.bz - p.az) / len;
      const mx = (p.ax + p.bx) / 2;
      const mz = (p.az + p.bz) / 2;
      const rotY = Math.atan2(-dz, dx);

      // Deck slab (concrete/steel deck carrying ballast)
      dummy.rotation.set(0, rotY, 0);
      dummy.position.set(mx, v.yClearance + 0.175, mz);
      dummy.scale.set(len + 0.05, 0.35, RAIL_BED_W);
      endWallM.push(M());

      // Side plate girders (through-plate girders flanking the track on both sides)
      for (const sg of [1, -1]) {
        const o = sg * (RAIL_BED_W / 2 + 0.1);
        dummy.position.set(mx - dz * o, v.yClearance + 0.6, mz + dx * o);
        dummy.scale.set(len + 0.05, 1.2, 0.22);
        viaductGirderM.push(M());
      }

      // Ballast and rails across the deck, matching approach ramp top height
      const ballastHeight = RAIL_BED_TOP + ballastLayers.get(v.railIndex);
      const topBallast = v.deckY + ballastHeight;
      dummy.position.set(mx, (v.deckY + topBallast) / 2, mz);
      dummy.scale.set(len + 0.05, ballastHeight, RAIL_BED_TOP_W);
      railBedM.push(M());
      railTies.push(len, p.s0 ?? 0);

      // Two steel rails
      const topRail = v.deckY + RAIL_BED_TOP;
      for (const sg of [1, -1]) {
        const o = sg * (GAUGE / 2 + HEAD_W / 2);
        dummy.position.set(mx - dz * o, topRail + RAIL_HEAD_H / 2, mz + dx * o);
        dummy.scale.set(len + 0.05, RAIL_HEAD_H, HEAD_W);
        railM.push(M());
      }

      // Overhead collider for the bridge span: clearance under it for cars/pedestrians, solid deck overhead
      const hx = len / 2;
      const hz = RAIL_BED_W / 2 + 0.2;
      const ex = Math.abs(dx) * hx + Math.abs(dz) * hz;
      const ez = Math.abs(dz) * hx + Math.abs(dx) * hz;
      colliders.push({
        minX: mx - ex, maxX: mx + ex, minZ: mz - ez, maxZ: mz + ez,
        minY: v.yClearance, maxY: v.yClearance + 2.5,
        obb: { cx: mx, cz: mz, hx, hz, cs: dx, sn: -dz }
      });
    }
  }
  // Corridor boundary: per segment a concrete plinth (or the solid wall) in the end walls' mesh and a masked fence plane
  // on top; one oriented collider per segment up to the fence top
  const fenceM = [];
  const fenceAttr = [];
  for (const r of rail.runs) {
    let s = r.s0;
    for (let k = 0; k + 1 < r.pts.length; k++) {
      const a = r.pts[k];
      const b = r.pts[k + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 0.01) continue;
      const dx = (b.x - a.x) / len;
      const dz = (b.z - a.z) / len;
      const mx = (a.x + b.x) / 2;
      const mz = (a.z + b.z) / 2;
      const ground = blockAt(mx, mz) ? SW_TOP : 0;
      const h = r.solid[k] ? RAIL_WALL_H : RAIL_PLINTH_H;
      const t = r.solid[k] ? 0.3 : 0.22;
      dummy.rotation.set(0, Math.atan2(-dz, dx), 0);
      dummy.position.set(mx, ground + (h - 0.1) / 2, mz);
      dummy.scale.set(len + 0.04, h + 0.1, t);
      endWallM.push(M());
      dummy.position.set(mx, ground + h + RAIL_FENCE_H / 2, mz);
      dummy.scale.set(len, RAIL_FENCE_H, 1);
      fenceM.push(M());
      fenceAttr.push(len, s);
      s += len;
      const hx = len / 2;
      const hz = t / 2;
      const ex = Math.abs(dx) * hx + Math.abs(dz) * hz;
      const ez = Math.abs(dz) * hx + Math.abs(dx) * hz;
      colliders.push({ minX: mx - ex, maxX: mx + ex, minZ: mz - ez, maxZ: mz + ez, maxY: ground + h + RAIL_FENCE_H,
        obb: { cx: mx, cz: mz, hx, hz, cs: dx, sn: -dz } });
    }
  }
  // Welded-mesh panels (vertical wires every 5 cm, horizontal every 20 cm) between posts every 2.5 m, with a top and a
  // bottom rail. Wires under a pixel's footprint give way to an ordered 2x2 screen-door at ~25% cover, so far fences
  // read as a grey veil instead of shimmering or filling in solid. Per-instance `fence` = (segment length, arc length
  // along its run) keeps the posts' rhythm across segments.
  const fenceMat = new THREE.MeshStandardNodeMaterial({ color: 0x506157, roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide });
  fenceMat.maskNode = Fn(() => {
    const f = attribute('fence', 'vec2');
    const along = positionGeometry.x.add(0.5).mul(f.x).add(f.y);
    const up = positionGeometry.y.add(0.5).mul(RAIL_FENCE_H);
    const fa = max(fwidth(along), 0.0001);
    const fu = max(fwidth(up), 0.0001);
    const bar = (d, half, fw) => step(d, max(half, fw.mul(0.5)));
    const post = bar(abs(fract(along.div(2.5).add(0.5)).sub(0.5)).mul(2.5), 0.03, fa);
    const rails = max(bar(abs(up.sub(RAIL_FENCE_H - 0.03)), 0.025, fu), bar(abs(up.sub(0.05)), 0.02, fu));
    const wires = max(
      step(abs(fract(along.div(0.05).add(0.5)).sub(0.5)).mul(0.05), 0.002),
      step(abs(fract(up.div(0.2).add(0.5)).sub(0.5)).mul(0.2), 0.0025)
    );
    const far = smoothstep(0.004, 0.012, fa);
    // 2x2 ordered thresholds 0.125, 0.375, 0.625, 0.875
    const door = fract(floor(screenCoordinate.x).mul(0.5)).add(fract(floor(screenCoordinate.y).mul(0.5)).mul(0.5)).add(0.125);
    const cover = mix(wires, step(door, 0.25), far);
    return max(max(post, rails), cover).greaterThan(0.5);
  })();
  // Contact and messenger wires: straight runs over up to three consecutive pieces of a track (supports stand ~55 m
  // apart, so the real wire is a polygon too), broken where a piece was dropped
  for (let i = 0; i < rail.pieces.length;) {
    let j = i;
    while (j + 1 < rail.pieces.length && j - i < 2 && rail.pieces[j + 1].railIndex === rail.pieces[i].railIndex &&
      Math.hypot(rail.pieces[j + 1].ax - rail.pieces[j].bx, rail.pieces[j + 1].az - rail.pieces[j].bz) < 0.05) j++;
    const a = rail.pieces[i];
    const b = rail.pieces[j];
    for (const y of [RAIL_WIRE_Y, RAIL_MESSENGER_Y]) wireM.push(beam(a.ax, a.yA + y, a.az, b.bx, b.yB + y, b.bz, 0.02, 0.02));
    i = j + 1;
  }
  // Catenary wires across viaduct spans
  for (const v of rail.viaducts || []) {
    for (const p of v.pieces) {
      for (const y of [RAIL_WIRE_Y, RAIL_MESSENGER_Y]) {
        wireM.push(beam(p.ax, v.deckY + y, p.az, p.bx, v.deckY + y, p.bz, 0.02, 0.02));
      }
    }
  }
  // Masts: 0.3 m steel box sections (0.45 m under portals), joining the tram arms' mesh
  for (const q of rail.masts) {
    const yElev = rail.elevationAt ? rail.elevationAt(q.x, q.z) : 0;
    const h = q.h + yElev;
    const w = q.h > 9 ? 0.45 : 0.3;
    dummy.position.set(q.x, h / 2, q.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(w, h, w);
    armM.push(M());
    colliders.push({ minX: q.x - w / 2, maxX: q.x + w / 2, minZ: q.z - w / 2, maxZ: q.z + w / 2, maxY: h });
  }
  for (const a of rail.arms) {
    // a sloping tube from high on the mast to the messenger over the track, a registration arm to the contact wire
    // below it, and a dropper between the two wires
    const yElev = rail.elevationAt ? rail.elevationAt(a.bx, a.bz) : 0;
    armM.push(beam(a.ax, yElev + RAIL_MESSENGER_Y + 0.6, a.az, a.bx, yElev + RAIL_MESSENGER_Y, a.bz, 0.06, 0.06));
    armM.push(beam(a.ax, yElev + RAIL_WIRE_Y - 0.3, a.az, a.bx, yElev + RAIL_WIRE_Y, a.bz, 0.05, 0.05));
    wireM.push(beam(a.bx, yElev + RAIL_WIRE_Y, a.bz, a.bx, yElev + RAIL_MESSENGER_Y, a.bz + 0.0001, 0.012, 0.012));
  }
  for (const p of rail.portals) {
    const yElev = rail.elevationAt ? Math.max(rail.elevationAt(p.ax, p.az), rail.elevationAt(p.bx, p.bz)) : 0;
    armM.push(beam(p.ax, yElev + 8.9, p.az, p.bx, yElev + 8.9, p.bz, 0.35, 0.5));
  }
  for (const d of rail.droppers) {
    const yElev = rail.elevationAt ? rail.elevationAt(d.x, d.z) : 0;
    wireM.push(beam(d.x, yElev + RAIL_WIRE_Y, d.z, d.x, yElev + 8.65, d.z + 0.0001, 0.015, 0.015));
  }
  const railBedGeo = unitBox.clone();
  {
    // trapezoid: the top face narrowed to RAIL_BED_TOP_W, flat normals per face (BoxGeometry shares no vertices)
    const pos = railBedGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) pos.setZ(i, pos.getZ(i) * RAIL_BED_TOP_W / RAIL_BED_W);
    railBedGeo.computeVertexNormals();
  }
  for (const mesh of [
    instanced('TramRails', unitBox, railMat, railM, {}, false),
    instanced('TramRailGrooves', unitBox, grooveMat, grooveM, {}, false),
    instanced('TramBufferStops', bufferBeamGeo, bufferBeamMat, bufferBeamM),
    instanced('TramBufferStopFrames', bufferFrameGeo, steelMat, bufferFrameM)
  ]) if (mesh) group.add(mesh);
  const poleGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.1, 0.15, 1, 10).toNonIndexed(),
    new THREE.CylinderGeometry(0.12, 0.12, 0.06, 10).translate(0, 0.5, 0).toNonIndexed()
  ]);
  const rosetteGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10).rotateX(Math.PI / 2).translate(0, 0, 0.04);
  for (const mesh of [
    instanced('CatenaryPoles', poleGeo, steelMat, poleM),
    instanced('CatenaryWires', unitBox, wireMat, wireM, {}, false),
    instanced('CatenarySpans', unitBox, wireMat, spanM, {}, false),
    instanced('CatenaryArms', unitBox, steelMat, armM),
    instanced('CatenaryRosettes', rosetteGeo, steelMat, rosetteM, {}, false),
    instanced('TramRiverDecks', unitBox, endWallMat, deckM),
    instanced('TramRiverGirders', unitBox, steelMat, girderM)
  ]) if (mesh) group.add(mesh);
  for (const mesh of [
    instanced('RailBallast', railBedGeo, railBallastMat, railBedM, { tie: { size: 2, data: railTies } }, false),
    instanced('RailEndWalls', unitBox, endWallMat, endWallM),
    instanced('RailFence', new THREE.PlaneGeometry(1, 1), fenceMat, fenceM, { fence: { size: 2, data: fenceAttr } }, false),
    instanced('RailViaductGirders', unitBox, steelMat, viaductGirderM)
  ]) if (mesh) group.add(mesh);

  // --- 2c. Level crossings (barriers & warning signals) -------------------------------------------------------------
  const barrierCabinetM = [];
  const barrierBoomM = [];
  const boomLens = [];
  const signalMastM = [];
  const stAndrewCrossM = [];
  const signalLampM = [];

  const barrierCabinetMat = new THREE.MeshStandardNodeMaterial({ color: 0x82888c, roughness: 0.5, metalness: 0.4 });
  const barrierBoomMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.4, metalness: 0.1 });
  barrierBoomMat.colorNode = Fn(() => {
    const along = positionGeometry.x.mul(attribute('armLen', 'float'));
    const stripe = step(0.5, fract(along.div(0.6)));
    return mix(color(0xf5f5f5), color(0xd41111), stripe);
  })();
  const stAndrewMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.4 });
  stAndrewMat.colorNode = Fn(() => {
    const edgeY = step(0.042, abs(positionGeometry.y));
    const edgeX = step(0.48, abs(positionGeometry.x));
    const border = max(edgeY, edgeX);
    return mix(color(0xf5f5f5), color(0xd41111), border);
  })();
  const signalLampMat = new THREE.MeshBasicNodeMaterial({ color: 0xee1515 });

  const barrierCabinetGeo = mergeGeometries([
    new THREE.BoxGeometry(0.44, 1.15, 0.4).translate(0, 0.575, 0),
    new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10).rotateZ(Math.PI / 2).translate(0, 0.95, 0.2),
    new THREE.BoxGeometry(0.32, 0.22, 0.28).translate(0, 0.95, -0.2)
  ].map((g) => g.toNonIndexed()));

  const barrierBoomGeo = new THREE.BoxGeometry(1, 0.12, 0.07).translate(0.5, 0, 0);

  const signalMastGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.045, 0.05, 2.9, 10).translate(0, 1.45, 0),
    new THREE.BoxGeometry(0.58, 0.05, 0.05).translate(0, 2.05, 0.02),
    new THREE.CylinderGeometry(0.105, 0.105, 0.08, 12).rotateX(Math.PI / 2).translate(-0.22, 2.05, 0.04),
    new THREE.CylinderGeometry(0.105, 0.105, 0.08, 12).rotateX(Math.PI / 2).translate(0.22, 2.05, 0.04)
  ].map((g) => g.toNonIndexed()));

  const stAndrewCrossGeo = mergeGeometries([
    new THREE.BoxGeometry(1.1, 0.11, 0.02).rotateZ(0.61).translate(0, 2.5, 0.03),
    new THREE.BoxGeometry(1.1, 0.11, 0.02).rotateZ(-0.61).translate(0, 2.5, 0.03)
  ].map((g) => g.toNonIndexed()));

  const signalLampGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.09, 0.09, 0.02, 12).rotateX(Math.PI / 2).translate(-0.22, 2.05, 0.05),
    new THREE.CylinderGeometry(0.09, 0.09, 0.02, 12).rotateX(Math.PI / 2).translate(0.22, 2.05, 0.05)
  ]);

  for (const b of rail.barriers) {
    const y0 = b.y ?? (blockAt(b.x, b.z) ? SW_TOP : 0);
    dummy.position.set(b.x, y0, b.z);
    dummy.rotation.set(0, b.yaw, 0);
    dummy.scale.set(1, 1, 1);
    barrierCabinetM.push(M());

    dummy.position.set(b.x, y0 + 0.95, b.z);
    dummy.rotation.set(0, b.armYaw, 1.43, 'YXZ');
    dummy.scale.set(b.armLen, 1, 1);
    barrierBoomM.push(M());
    boomLens.push(b.armLen);

    colliders.push({ minX: b.x - 0.25, maxX: b.x + 0.25, minZ: b.z - 0.25, maxZ: b.z + 0.25, maxY: y0 + 1.2 });
  }

  for (const s of rail.signals) {
    const y0 = s.y ?? (blockAt(s.x, s.z) ? SW_TOP : 0);
    dummy.position.set(s.x, y0, s.z);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.scale.set(1, 1, 1);
    const m = M();
    signalMastM.push(m);
    stAndrewCrossM.push(m);
    signalLampM.push(m);

    colliders.push({ minX: s.x - 0.15, maxX: s.x + 0.15, minZ: s.z - 0.15, maxZ: s.z + 0.15, maxY: y0 + 2.9 });
  }

  for (const mesh of [
    instanced('CrossingBarrierCabinets', barrierCabinetGeo, barrierCabinetMat, barrierCabinetM),
    instanced('CrossingBarrierBooms', barrierBoomGeo, barrierBoomMat, barrierBoomM, { armLen: { size: 1, data: boomLens } }),
    instanced('CrossingSignalMasts', signalMastGeo, steelMat, signalMastM),
    instanced('CrossingStAndrewCrosses', stAndrewCrossGeo, stAndrewMat, stAndrewCrossM),
    instanced('CrossingSignalLamps', signalLampGeo, signalLampMat, signalLampM, {}, false)
  ]) if (mesh) group.add(mesh);

  // --- 3. Stops -----------------------------------------------------------------------------------------------------
  const platformM = [];
  const edgeM = [];
  const frameM = [];
  const glassM = [];
  const adM = [];
  const signPoleM = [];
  const plateM = [];
  const plateCells = [];
  const machineM = [];
  const screenM = [];
  const names = [...new Set(stops.map((s) => s.name))].sort();
  const atlas = createPlateAtlas(names);
  const trackByRail = new Map(tracks.map((tr) => [tr.railIndex, tr]));
  for (const st of stops) {
    if (st.platform) {
      const tr = trackByRail.get(st.railIndex);
      const { s0, s1, o0, o1 } = st.platform;
      const n = Math.max(1, Math.ceil((s1 - s0) / 3));
      const om = (o0 + o1) / 2;
      const w = Math.abs(o1 - o0);
      const oe = o0 + Math.sign(o1 - o0) * 0.25; // tactile strip along the track-side edge
      for (let i = 0; i < n; i++) {
        const A = pointAt(tr, s0 + ((s1 - s0) * i) / n);
        const B = pointAt(tr, s0 + ((s1 - s0) * (i + 1)) / n);
        const len = Math.hypot(B.x - A.x, B.z - A.z);
        const dx = (B.x - A.x) / len;
        const dz = (B.z - A.z) / len;
        const mx = (A.x + B.x) / 2;
        const mz = (A.z + B.z) / 2;
        dummy.rotation.set(0, Math.atan2(-dz, dx), 0);
        dummy.position.set(mx - dz * om, PLATFORM_H / 2 - 0.05, mz + dx * om);
        dummy.scale.set(len + 0.05, PLATFORM_H + 0.1, w);
        platformM.push(M());
        dummy.position.set(mx - dz * oe, PLATFORM_H + 0.002, mz + dx * oe);
        dummy.scale.set(len + 0.05, 0.006, 0.4);
        edgeM.push(M());
      }
    }
    if (st.shelter) {
      const { x, y, z, yaw, len } = st.shelter;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(len / 4.4, 1, 1);
      const m = M();
      frameM.push(m);
      glassM.push(m);
      adM.push(m);
    }
    if (st.sign) {
      const { x, y, z, yaw } = st.sign;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      const m = M();
      signPoleM.push(m);
      plateM.push(m);
      const i = names.indexOf(st.name);
      plateCells.push(i % atlas.cols, Math.floor(i / atlas.cols));
    }
    if (st.machine) {
      const { x, y, z, yaw } = st.machine;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      const m = M();
      machineM.push(m);
      screenM.push(m);
    }
  }
  colliders.push(...stopFurnitureColliders(stops));
  // Shelter (local: 4.4 m along x, open front facing +z, back wall at z = -0.6): four posts, a roof slab, a glass back
  // wall and end panels, one end holding a lit advert, and a bench
  const shelterFrameGeo = mergeGeometries([
    ...[-2.15, 2.15].flatMap((x) => [-0.62, 0.62].map((z) => new THREE.BoxGeometry(0.07, 2.45, 0.07).translate(x, 1.225, z))),
    new THREE.BoxGeometry(4.6, 0.1, 1.6).translate(0, 2.5, 0),
    new THREE.BoxGeometry(2.4, 0.06, 0.4).translate(0, 0.46, -0.38),
    new THREE.BoxGeometry(0.06, 0.4, 0.06).translate(-1, 0.23, -0.38),
    new THREE.BoxGeometry(0.06, 0.4, 0.06).translate(1, 0.23, -0.38)
  ].map((g) => g.toNonIndexed()));
  const shelterGlassGeo = mergeGeometries([
    new THREE.PlaneGeometry(4.2, 2.1).translate(0, 1.2, -0.62),
    new THREE.PlaneGeometry(1.2, 2.1).rotateY(Math.PI / 2).translate(-2.15, 1.2, 0)
  ]);
  const shelterAdGeo = new THREE.BoxGeometry(0.1, 1.75, 1.2).translate(2.15, 1.15, 0);
  // Stop sign: a pole with the name plate across the top (both faces), standing along the track
  const signPoleGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.9, 8).translate(0, 1.45, 0);
  const plateGeo = mergeGeometries([
    new THREE.PlaneGeometry(0.8, 0.4).translate(0, 2.65, 0.035),
    new THREE.PlaneGeometry(0.8, 0.4).rotateY(Math.PI).translate(0, 2.65, -0.035)
  ]);
  const plateMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.4 });
  const cell = attribute('plateCell', 'vec2');
  // canvas row 0 is the texture's top (flipY)
  plateMat.colorNode = texture(atlas.tex, uv().add(vec2(cell.x, float(atlas.rows - 1).sub(cell.y))).div(vec2(atlas.cols, atlas.rows)));
  const plateBackGeo = new THREE.BoxGeometry(0.82, 0.42, 0.06).translate(0, 2.65, 0);
  const machineGeo = mergeGeometries([
    new THREE.BoxGeometry(0.55, 1.6, 0.4).translate(0, 0.8, 0).toNonIndexed(),
    new THREE.BoxGeometry(0.62, 0.08, 0.48).translate(0, 1.64, 0).toNonIndexed()
  ]);
  const screenGeo = new THREE.PlaneGeometry(0.34, 0.26).translate(0, 1.3, 0.201);
  for (const mesh of [
    instanced('TramPlatforms', unitBox, platformMat, platformM),
    instanced('TramPlatformEdges', unitBox, edgeMat, edgeM, {}, false),
    instanced('TramShelterFrames', shelterFrameGeo, frameMat, frameM),
    instanced('TramShelterGlass', shelterGlassGeo, glassMat, glassM, {}, false),
    instanced('TramShelterAdverts', shelterAdGeo, adMat, adM, {}, false),
    instanced('TramStopSignPoles', signPoleGeo, frameMat, signPoleM),
    instanced('TramStopPlateBacks', plateBackGeo, frameMat, plateM),
    instanced('TramStopPlates', plateGeo, plateMat, plateM, { plateCell: { size: 2, data: plateCells } }, false),
    instanced('TicketMachines', machineGeo, machineMat, machineM),
    instanced('TicketMachineScreens', screenGeo, screenMat, screenM, {}, false)
  ]) if (mesh) group.add(mesh);

  scene.add(group);
  const publicStops = stops.map(({ name, x, z, heading, railIndex, s, dir, side, kind }) => ({ name, x, z, heading, railIndex, s, dir, side, kind }));
  console.info(`[tram-infra] ${tracks.length} tracks, ${poles.length} poles, ${spans.length} span wires, ${arms.length} arms, ` +
    `${rosettes.length} rosettes; ${stops.length} stops (${stops.filter((s) => s.kind === 'island').length} islands) ` +
    `of ${GEO.tramStops.length} stop nodes; ${sheltersMoved.length} stop shelters moved, ${sheltersDropped.length} dropped; ` +
    `rail: ${rail.tracks.length} tracks, ${railBedM.length} bed pieces, ` +
    `${rail.ends.length} end walls, ${fenceM.length} boundary segments, ${rail.masts.length} masts, ${rail.arms.length} cantilevers, ${rail.portals.length} portals, ` +
    `${rail.viaducts.length} viaduct spans (${rail.crossings.length} level crossings)`);
  // railCorridor(x, z): the ground players' keep-out (controllers.js), true inside the railway corridor
  return { group, colliders, stops: publicStops, railCorridor: rail.corridor.has };
}

export {
  layoutTramInfrastructure, layoutRailInfrastructure, buildTramInfrastructure, stopFurnitureColliders,
  platformPieceRects, pointInRect, shelterRect, shelterSamples, shelterRaisedAt, poleInShelterRect,
  createShelterKeepout, tramLayoutInputs
};
