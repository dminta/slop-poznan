import * as THREE from 'three/webgpu';
import { addMesh, box, cylinder, prism, collider, fitToSite, site } from './landmark-kit.js';
import { createPitchTurfMaterial } from './tsl-materials.js';

// js/landmarks-stadium.js
// Enea Stadion (Stadion Miejski w Poznaniu, ul. Bułgarska 17), the home ground of Lech Poznań. The new stadium was
// rebuilt in 2003–2010 by Modern Construction Systems (Wojciech Ryżyński): four two/three-tier stands around a
// 105 × 68 m pitch, covered by a pale membrane roof carried on four steel lattice trusses anchored in the corners,
// with the highest truss point at 56 m (the OSM relation 2240375 tags height 56). The facade is the contemporary
// Poznań version: a dark glazed band behind close-set white vertical louvres, with a 450 m promenade at +6.6 m and a
// concrete corner core under each truss (mconstructions.pl, inzynierbudownictwa.pl, stadiumdb.com).
//
// The model is authored unrotated around the pitch; the site in city-config.js carries the OSM outline's minimum-area
// orientation (ang ≈ -0.5605 rad, 32.1°) and fitToSite turns the model and its colliders onto the real lot. The
// outer boundary is an octagon (207.5 × 219.0 m with 43 m corner chamfers) rather than the full rectangle, because
// the real outline has the same rounded-square corners: the full rectangle would overhang its OSM box once turned.
//
// `fitToSite` would silently skip a missing site. This fallback is the data city-config.js adds when the OSM landmark
// snapshot does not carry the stadium, so the model never disappears from the world.

const ENEA_STADIUM = { x: -5160.2, z: 1211.7, w: 250.9, d: 251.0, h: 56, ang: -0.5605 };

const OUTER_X = 103.75;
const OUTER_Z = 109.5;
const CHAMFER = 43;
const INNER_X = 56.5;
const INNER_Z = 40;
const PITCH_X = 52.5;
const PITCH_Z = 34;
const TIERS = 10;
const TIER_H = 2.7;
const ROOF_Y = 39.2;
const APEX_Y = 55.0;
const PYLON_X = 80;
const PYLON_Z = 86;

const UP = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();

// A thin round member from a to b: 4-sided and open-ended, so the four lattice trusses stay cheap.
function strut(parent, a, b, r, material) {
  _dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _dir.length();
  const m = addMesh(parent, new THREE.CylinderGeometry(r, r, len, 4, 1, true), material,
    (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  m.quaternion.setFromUnitVectors(UP, _dir.normalize());
  return m;
}

// Half-width of the outer octagon at |z|: full width up to the chamfer, then 45° in.
function outerHalfX(z) {
  const a = Math.abs(z);
  const corner = OUTER_Z - CHAMFER;
  return a <= corner ? OUTER_X : OUTER_X - (a - corner);
}

// A vertical louvre run from a to b ([x, z]); `gapAt` skips the entrance bay.
function louvreRun(parent, a, b, material, gapAt) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(len / 3.6));
  const ry = -Math.atan2(dz, dx);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a[0] + dx * t;
    const z = a[1] + dz * t;
    if (gapAt && gapAt(x, z)) continue;
    box(parent, 0.35, 39.2, 1.3, material, x, 0, z, ry);
  }
}

// The four outer edges of the stadium octagon, clockwise from the north-east corner.
const OCTAGON = [
  [60.75, 109.5], [103.75, 66.5], [103.75, -66.5], [60.75, -109.5],
  [-60.75, -109.5], [-103.75, -66.5], [-103.75, 66.5], [-60.75, 109.5]
];

function buildStadiumLandmarks({ group, colliders, M }) {
  const c0 = colliders.length;
  const obj = new THREE.Group();

  // ---------------------------------------------------------------------------------------------------------------
  // Pitch and its markings: 105 × 68 m, the OSM/league dimensions, on a 121 × 84 m turf apron.
  // The apron's top is at the park lawn's 0.26 m (city-grid.js PARK_Y), not at the ground: the stadium lot is one of
  // city-grid's curb islands, whose sidewalk slab tops out at 0.22 m and its curb at 0.18 m, and the old 0.12 m apron
  // lay under both (a raycast down the pitch centre hit the slab at 0.22, the curb at 0.18, then the apron), so the
  // bowl showed pale paving with no grass or lines. The pitch turf has the park lawn's detail and mown stripes that run
  // along the pitch; the markings stand on it.
  // ---------------------------------------------------------------------------------------------------------------
  const TURF_TOP = 0.26;
  box(obj, 121, TURF_TOP, 84, createPitchTurfMaterial(), 0, 0, 0);
  const LINE = TURF_TOP + 0.01;
  const lineX = (len, x, z) => box(obj, len, 0.035, 0.12, M.plasterWhite, x, LINE, z);
  const lineZ = (len, x, z) => box(obj, 0.12, 0.035, len, M.plasterWhite, x, LINE, z);
  lineX(2 * PITCH_X, 0, -PITCH_Z);
  lineX(2 * PITCH_X, 0, PITCH_Z);
  lineZ(2 * PITCH_Z, -PITCH_X, 0);
  lineZ(2 * PITCH_Z, PITCH_X, 0);
  lineZ(2 * PITCH_Z, 0, 0);
  // Centre circle: 24 short tangent strips on a 9.15 m radius.
  const SEG = 24;
  for (let i = 0; i < SEG; i++) {
    const a0 = (i / SEG) * Math.PI * 2;
    const a1 = ((i + 1) / SEG) * Math.PI * 2;
    const x0 = Math.cos(a0) * 9.15;
    const z0 = Math.sin(a0) * 9.15;
    const x1 = Math.cos(a1) * 9.15;
    const z1 = Math.sin(a1) * 9.15;
    box(obj, Math.hypot(x1 - x0, z1 - z0), 0.035, 0.12, M.plasterWhite, (x0 + x1) / 2, LINE, (z0 + z1) / 2,
      -Math.atan2(z1 - z0, x1 - x0));
  }
  // Centre spot, penalty and goal areas, penalty spots and arcs, corner arcs, goals, corner flags.
  box(obj, 0.36, 0.035, 0.36, M.plasterWhite, 0, LINE, 0);
  // An arc of `r` about (cx, cz) from angle a0 to a1 in short tangent strips (the centre circle's trick)
  const arc = (cx, cz, r, a0, a1, n) => {
    for (let i = 0; i < n; i++) {
      const t0 = a0 + ((a1 - a0) * i) / n;
      const t1 = a0 + ((a1 - a0) * (i + 1)) / n;
      const x0 = cx + Math.cos(t0) * r;
      const z0 = cz + Math.sin(t0) * r;
      const x1 = cx + Math.cos(t1) * r;
      const z1 = cz + Math.sin(t1) * r;
      box(obj, Math.hypot(x1 - x0, z1 - z0) + 0.04, 0.035, 0.12, M.plasterWhite, (x0 + x1) / 2, LINE, (z0 + z1) / 2,
        -Math.atan2(z1 - z0, x1 - x0));
    }
  };
  const D_HALF = Math.acos(5.5 / 9.15); // the penalty arc leaves the area 5.5 m beyond the spot's line
  for (const s of [-1, 1]) {
    lineX(16.5, s * (PITCH_X - 8.25), -20.16);
    lineX(16.5, s * (PITCH_X - 8.25), 20.16);
    lineZ(40.32, s * (PITCH_X - 16.5), 0);
    lineX(5.5, s * (PITCH_X - 2.75), -9.16);
    lineX(5.5, s * (PITCH_X - 2.75), 9.16);
    lineZ(18.32, s * (PITCH_X - 5.5), 0);
    box(obj, 0.36, 0.035, 0.36, M.plasterWhite, s * (PITCH_X - 11), LINE, 0);
    // Penalty arc: 9.15 m about the spot, facing the centre circle (angle 0 points to +x, π to -x)
    const facing = s > 0 ? Math.PI : 0;
    arc(s * (PITCH_X - 11), 0, 9.15, facing - D_HALF, facing + D_HALF, 8);
    for (const z of [-3.66, 3.66]) cylinder(obj, 0.08, 0.08, 2.44, 6, M.plasterWhite, s * PITCH_X, TURF_TOP, z);
    box(obj, 0.12, 0.12, 7.32, M.plasterWhite, s * PITCH_X, TURF_TOP + 2.44, 0);
    // The net: a back and two side panels of thin steel-grey boxes, 2 m deep behind the line, with a rear top bar.
    const out = s * (PITCH_X + 1);
    box(obj, 0.03, 2.0, 7.32, M.zinc, s * (PITCH_X + 2), TURF_TOP, 0);
    box(obj, 2, 2.2, 0.03, M.zinc, out, TURF_TOP, -3.66);
    box(obj, 2, 2.2, 0.03, M.zinc, out, TURF_TOP, 3.66);
    box(obj, 0.1, 0.1, 7.32, M.plasterWhite, s * (PITCH_X + 2), TURF_TOP + 2.0, 0);
    for (const z of [-3.66, 3.66]) box(obj, 2, 0.06, 0.06, M.plasterWhite, out, TURF_TOP + 2.44, z);
  }
  // Corner arcs (1 m) and corner flags: a 1.5 m pole with a small red pennant
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * PITCH_X;
      const cz = sz * PITCH_Z;
      const base = Math.atan2(-sz, -sx); // towards the pitch interior
      arc(cx, cz, 1, base - Math.PI / 4, base + Math.PI / 4, 3);
      cylinder(obj, 0.02, 0.02, 1.5, 4, M.plasterWhite, cx, TURF_TOP, cz);
      box(obj, 0.3, 0.25, 0.02, M.tileRed, cx - sx * 0.15, TURF_TOP + 1.2, cz);
    }
  }

  // Both teams' technical areas on the south touchline (+z): a glazed-roof dugout each, 8 m long, 1.5 m deep, over a
  // wooden bench, with its marked technical area on the turf. Boxes of the shared landmark materials,
  // batched with the rest of the stadium: no extra draw.
  for (const cx of [-14, 14]) {
    const z0 = PITCH_Z + 4;
    box(obj, 8, 1.7, 0.1, M.darkMetal, cx, TURF_TOP, z0 + 1.5);
    box(obj, 0.1, 1.7, 1.5, M.darkMetal, cx - 4, TURF_TOP, z0 + 0.75);
    box(obj, 0.1, 1.7, 1.5, M.darkMetal, cx + 4, TURF_TOP, z0 + 0.75);
    box(obj, 8.4, 0.08, 1.9, M.glass, cx, TURF_TOP + 1.7, z0 + 0.7);
    box(obj, 7.4, 0.08, 0.5, M.wood, cx, TURF_TOP + 0.42, z0 + 1.15);
    box(obj, 7.4, 0.42, 0.08, M.wood, cx, TURF_TOP, z0 + 1.15);
    // Technical area outline: 10 m wide, from 1 m off the touchline to just behind the dugout (4.7 m)
    lineX(10, cx, PITCH_Z + 1.2);
    lineX(10, cx, z0 + 1.9);
    lineZ(4.7, cx - 5, PITCH_Z + 3.55);
    lineZ(4.7, cx + 5, PITCH_Z + 3.55);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Stands. The north/south tiers follow the octagon's 45° corner chamfer; the east/west stands fill the two straight
  // sides. Each tier is a solid trapezoid prism, so the terraces read as a stepped bowl from the pitch.
  // ---------------------------------------------------------------------------------------------------------------
  const longStep = (OUTER_Z - INNER_Z) / TIERS;
  for (const s of [-1, 1]) {
    for (let i = 0; i < TIERS; i++) {
      const z0 = INNER_Z + i * longStep;
      const z1 = z0 + longStep;
      const hw0 = outerHalfX(z0);
      const hw1 = outerHalfX(z1);
      const y = i * TIER_H;
      prism(obj, [[-hw0, s * z0], [hw0, s * z0], [hw1, s * z1], [-hw1, s * z1]], TIER_H, M.concrete, 0, y, 0);
      box(obj, 2 * hw0, 0.3, 0.5, M.plasterWhite, 0, y + TIER_H - 0.3, s * (z0 + 0.25));
    }
  }
  const sideStep = (OUTER_X - INNER_X) / TIERS;
  for (const s of [-1, 1]) {
    for (let i = 0; i < TIERS; i++) {
      const x0 = INNER_X + i * sideStep;
      const y = i * TIER_H;
      box(obj, sideStep + 0.1, TIER_H, 2 * INNER_Z, M.concrete, s * (x0 + sideStep / 2), y, 0);
      box(obj, 0.5, 0.3, 2 * INNER_Z, M.plasterWhite, s * (x0 + 0.25), y + TIER_H - 0.3, 0);
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Facade: dark glazing behind close-set white louvres, a promenade at +6.6 m, four entrance portals, and the
  // concrete corner cores that carry the roof trusses.
  // ---------------------------------------------------------------------------------------------------------------
  const shortSide = 2 * (OUTER_X - CHAMFER);
  const longSide = 2 * (OUTER_Z - CHAMFER);
  const chamferLen = Math.hypot(CHAMFER, CHAMFER);
  for (const s of [-1, 1]) {
    box(obj, shortSide, 20, 0.7, M.glass, 0, 7, s * (OUTER_Z + 0.1));
    box(obj, shortSide, 12.2, 0.8, M.glass, 0, 27, s * (OUTER_Z + 0.1));
    box(obj, 0.7, 20, longSide, M.glass, s * (OUTER_X + 0.1), 7, 0);
    box(obj, 0.8, 12.2, longSide, M.glass, s * (OUTER_X + 0.1), 27, 0);
    box(obj, shortSide, 0.5, 2.6, M.plasterWhite, 0, 6.3, s * (OUTER_Z + 0.8));
    box(obj, 2.6, 0.5, longSide, M.plasterWhite, s * (OUTER_X + 0.8), 6.3, 0);
    box(obj, 20, 9, 1.4, M.darkMetal, 0, 0, s * (OUTER_Z + 0.25));
    box(obj, 24, 0.7, 4, M.plasterWhite, 0, 9, s * (OUTER_Z + 1.2));
    box(obj, 1.4, 9, 20, M.darkMetal, s * (OUTER_X + 0.25), 0, 0);
    box(obj, 4, 0.7, 24, M.plasterWhite, s * (OUTER_X + 1.2), 9, 0);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const ry = sx * sz > 0 ? Math.PI / 4 : -Math.PI / 4;
      const cx = sx * (OUTER_X - CHAMFER / 2);
      const cz = sz * (OUTER_Z - CHAMFER / 2);
      box(obj, chamferLen, 20, 0.7, M.glass, cx + sx * 0.1, 7, cz + sz * 0.1, ry);
      box(obj, chamferLen, 12.2, 0.8, M.glass, cx + sx * 0.1, 27, cz + sz * 0.1, ry);
      box(obj, chamferLen, 0.5, 2.6, M.plasterWhite, cx + sx * 0.8, 6.3, cz + sz * 0.8, ry);
      box(obj, 8, 17, 8, M.concrete, sx * PYLON_X, 27, sz * PYLON_Z);
      box(obj, 9, 1.2, 9, M.steel, sx * PYLON_X, 44, sz * PYLON_Z);
      collider(colliders, sx * PYLON_X - 4, sx * PYLON_X + 4, sz * PYLON_Z - 4, sz * PYLON_Z + 4, 56);
    }
  }
  for (let i = 0; i < OCTAGON.length; i++) {
    const a = OCTAGON[i];
    const b = OCTAGON[(i + 1) % OCTAGON.length];
    const gap = (x, z) => (a[1] === b[1] ? Math.abs(x) < 12 : (a[0] === b[0] ? Math.abs(z) < 12 : false));
    louvreRun(obj, a, b, M.plasterWhite, gap);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Roof: a flat pale membrane ring at +39.2 m, its edge beam, the four steel lattice arches to 56 m, and the
  // cantilever struts that carry the inner edge over the top rows.
  // ---------------------------------------------------------------------------------------------------------------
  const northRoof = [
    [-OUTER_X, INNER_Z], [OUTER_X, INNER_Z], [OUTER_X, OUTER_Z - CHAMFER], [OUTER_X - CHAMFER, OUTER_Z],
    [-(OUTER_X - CHAMFER), OUTER_Z], [-OUTER_X, OUTER_Z - CHAMFER]
  ];
  prism(obj, northRoof, 0.6, M.plasterWhite, 0, ROOF_Y, 0);
  prism(obj, northRoof.map(([x, z]) => [x, -z]), 0.6, M.plasterWhite, 0, ROOF_Y, 0);
  for (const s of [-1, 1]) {
    prism(obj, [[s * INNER_X, -INNER_Z], [s * OUTER_X, -INNER_Z], [s * OUTER_X, INNER_Z], [s * INNER_X, INNER_Z]],
      0.6, M.plasterWhite, 0, ROOF_Y, 0);
  }
  // Membrane seams: the real roof is divided into 9 m panels.
  for (let x = -54; x <= 54; x += 9) {
    box(obj, 0.12, 0.1, OUTER_Z - INNER_Z, M.zinc, x, ROOF_Y + 0.62, INNER_Z + (OUTER_Z - INNER_Z) / 2);
    box(obj, 0.12, 0.1, OUTER_Z - INNER_Z, M.zinc, x, ROOF_Y + 0.62, -(INNER_Z + (OUTER_Z - INNER_Z) / 2));
  }
  for (let z = -36; z <= 36; z += 9) {
    box(obj, OUTER_X - INNER_X, 0.1, 0.12, M.zinc, INNER_X + (OUTER_X - INNER_X) / 2, ROOF_Y + 0.62, z);
    box(obj, OUTER_X - INNER_X, 0.1, 0.12, M.zinc, -(INNER_X + (OUTER_X - INNER_X) / 2), ROOF_Y + 0.62, z);
  }
  // Outer edge beam and the fascia round the open pitch.
  for (let i = 0; i < OCTAGON.length; i++) {
    const a = OCTAGON[i];
    const b = OCTAGON[(i + 1) % OCTAGON.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const ry = -Math.atan2(dz, dx);
    box(obj, len, 0.5, 1.2, M.zinc, (a[0] + b[0]) / 2, ROOF_Y - 0.1, (a[1] + b[1]) / 2, ry);
  }
  for (const s of [-1, 1]) {
    box(obj, 2 * INNER_X, 0.5, 0.7, M.zinc, 0, ROOF_Y - 0.1, s * INNER_Z);
    box(obj, 0.7, 0.5, 2 * INNER_Z, M.zinc, s * INNER_X, ROOF_Y - 0.1, 0);
  }
  // Cantilever struts from the back of the stands up to the roof's inner edge.
  for (let x = -54; x <= 54; x += 18) {
    for (const s of [-1, 1]) strut(obj, [x, 27, s * 100], [x, ROOF_Y - 0.2, s * 45], 0.3, M.zinc);
  }
  for (let z = -30; z <= 30; z += 15) {
    for (const s of [-1, 1]) strut(obj, [s * 100, 27, z], [s * 60, ROOF_Y - 0.2, z], 0.3, M.zinc);
  }
  // Four lattice trusses, their ends on the corner cores and their apex floodlight banks at exactly 56 m. The ~360
  // members use M.zinc (a batched metal) rather than the deliberately unbatched M.steel, which stays on the corner
  // caps.
  for (const s of [-1, 1]) {
    archTruss(obj, 'x', s * PYLON_Z, PYLON_X, 45.2, APEX_Y, M);
    archTruss(obj, 'z', s * PYLON_X, PYLON_Z, 45.2, APEX_Y, M);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Colliders: the four stand bands follow the octagon (the chamfered corner bays are not blocked outside the bowl);
  // the corner cores carry the 56 m truss line. The pitch opening stays free between them.
  // ---------------------------------------------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    collider(colliders, -OUTER_X, OUTER_X, s > 0 ? INNER_Z : -(OUTER_Z - CHAMFER),
      s > 0 ? OUTER_Z - CHAMFER : -INNER_Z, 40);
    collider(colliders, -(OUTER_X - CHAMFER), OUTER_X - CHAMFER, s > 0 ? OUTER_Z - CHAMFER : -OUTER_Z,
      s > 0 ? OUTER_Z : -(OUTER_Z - CHAMFER), 40);
  }
  // The four 45° corner walls: a staircase of eight small boxes each, so the barrier follows the chamfer without a
  // single box that would reach past the OSM envelope.
  const chamferStep = CHAMFER / 8;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let k = 0; k < 8; k++) {
        const x0 = sx * (OUTER_X - k * chamferStep);
        const x1 = sx * (OUTER_X - (k + 1) * chamferStep);
        const z0 = sz * (OUTER_Z - CHAMFER + k * chamferStep);
        const z1 = sz * (OUTER_Z - CHAMFER + (k + 1) * chamferStep);
        collider(colliders, Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1), 40);
      }
    }
  }
  collider(colliders, INNER_X, OUTER_X, -INNER_Z, INNER_Z, 40);
  collider(colliders, -OUTER_X, -INNER_X, -INNER_Z, INNER_Z, 40);

  group.add(obj);
  fitToSite([obj], site('Enea Stadion') || ENEA_STADIUM, colliders, c0, { height: 56 });
  buildHalaArena({ group, colliders, M });
}

// -------------------------------------------------------------------------------------------------------------------
// Hala Widowiskowo-Sportowa Arena (ul. Wyspiańskiego 33, Park Kasprowicza, OSM way/279682863): 1972–1974 modernist
// circular sports and concert hall by Jerzy Turzeniecki, inspired by Pier Luigi Nervi's Palazzetto dello Sport.
// Today's state (verified against 2024-09-17 GUGiK NMPT − NMT sheet N-33-130-D-d-1-1, orthophoto and Wikimedia photos):
// - Circular recessed glazed foyer drum (r = 44.5 m, y = 0..5.0 m) with 3 framed public entrances under an overhanging
//   r = 50.0 m concrete gallery terrace (y = 5.0..6.0 m) with perimeter balustrade (6.88 m)
// - 24-bay upper triangular clerestory glazing (r = 40.8 m, y = 6.0..10.8/13.3 m)
// - Iconic 24-fold pleated spherical-cap dome (weathered silvery-aluminium cladding M.steel, apex 26.8 m, zig-zag
//   valleys at r = 41.2 m / y = 10.8 m and peaks at r = 43.8 m / y = 13.3 m)
// - 24 radiating inclined concrete buttresses (spaced 15° at world angles -(13° + k*15°)) from the dome valleys
//   down to grounded anchor pedestals at r = 63.2 m
// - Central crown lantern drum (r = 3.55 m, 28.0 m), circular white ARENA sign ring (29.3 m) and flagpole mast (32.6 m)
// Authored unrotated at local origin so fitToSite keeps exact scale = 1.000 and zero inner rotations.
// -------------------------------------------------------------------------------------------------------------------
function buildHalaArena({ group, colliders, M }) {
  const arenaSite = site('Hala Arena');
  if (!arenaSite) return;
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const siteAng = arenaSite.ang || 0;

  // Per-material non-indexed triangle accumulator (all meshes unrotated at local origin).
  const buckets = new Map();
  const bucket = (mat) => {
    let b = buckets.get(mat);
    if (!b) { b = { pos: [], nrm: [], uv: [] }; buckets.set(mat, b); }
    return b;
  };
  let litSeed = 7001;
  const pushTri = (mat, a, b, c, n, uvA, uvB, uvC) => {
    const t = bucket(mat);
    t.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    t.nrm.push(n[0], n[1], n[2], n[0], n[1], n[2], n[0], n[1], n[2]);
    t.uv.push(uvA[0], uvA[1], uvB[0], uvB[1], uvC[0], uvC[1]);
  };
  const triNrm = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    return [nx / l, ny / l, nz / l];
  };
  const addTri = (mat, a, b, c, uvOverride) => {
    const n = triNrm(a, b, c);
    if (uvOverride) {
      pushTri(mat, a, b, c, n, uvOverride, uvOverride, uvOverride);
    } else {
      pushTri(mat, a, b, c, n, [a[0] * 0.1, a[2] * 0.1], [b[0] * 0.1, b[2] * 0.1], [c[0] * 0.1, c[2] * 0.1]);
    }
  };
  const addQuad = (mat, a, b, c, d, uvOverride) => {
    addTri(mat, a, b, c, uvOverride);
    addTri(mat, a, c, d, uvOverride);
  };
  const addLitQuad = (a, b, c, d, litShare = 0.45) => {
    const uv = [litSeed++, litShare];
    addQuad(M.glassLit, a, b, c, d, uv);
  };
  const addLitTri = (a, b, c, litShare = 0.45) => {
    const uv = [litSeed++, litShare];
    addTri(M.glassLit, a, b, c, uv);
  };

  // Helper: point at local polar (r, phi) and height y
  const pt = (r, phi, y) => [r * Math.cos(phi), y, r * Math.sin(phi)];

  const BAYS = 24;
  const SEGS = 48; // 2 segments per buttress bay (even = buttress valley, odd = mid-bay peak)
  const STEP = (Math.PI * 2) / SEGS;
  // Buttress k=0 lies at world angle -13° (13° CCW from East); local phi = worldTheta + siteAng
  const PHI0 = (-13 * Math.PI) / 180 + siteAng;
  const phiAt = (m) => PHI0 + m * STEP;

  // Helper: oriented radial box beam between two cross-section rects (inner/outer end, half-width hw)
  const addRadialPrism = (mat, phi, r0, y0b, y0t, r1, y1b, y1t, hw, cap0 = true, cap1 = true) => {
    const cx = Math.cos(phi), cz = Math.sin(phi);
    const tx = -cz * hw, tz = cx * hw;
    const p0bl = [r0 * cx - tx, y0b, r0 * cz - tz];
    const p0br = [r0 * cx + tx, y0b, r0 * cz + tz];
    const p0tl = [r0 * cx - tx, y0t, r0 * cz - tz];
    const p0tr = [r0 * cx + tx, y0t, r0 * cz + tz];
    const p1bl = [r1 * cx - tx, y1b, r1 * cz - tz];
    const p1br = [r1 * cx + tx, y1b, r1 * cz + tz];
    const p1tl = [r1 * cx - tx, y1t, r1 * cz - tz];
    const p1tr = [r1 * cx + tx, y1t, r1 * cz + tz];
    addQuad(mat, p0tl, p0tr, p1tr, p1tl); // top
    addQuad(mat, p0br, p0bl, p1bl, p1br); // bottom
    addQuad(mat, p0bl, p0tl, p1tl, p1bl); // left side
    addQuad(mat, p0tr, p0br, p1br, p1tr); // right side
    if (cap0) addQuad(mat, p0br, p0tr, p0tl, p0bl);
    if (cap1) addQuad(mat, p1bl, p1tl, p1tr, p1br);
  };

  // -----------------------------------------------------------------------------------------------------------------
  // 1. Ground-floor recessed circular foyer drum (r = 44.5 m, y = 0..5.0 m) + 4 framed public entrance door banks
  //    World directions (worldTheta = -13° + m * 7.5°, 0° = East, +90° = South, -90° = North):
  //    - South (m = 14, 15: +92°..+107°), North (m = 38, 39: -88°..-73°), SE (m = 6, 7: +32°..+47°),
  //      WSW (m = 22, 23: +152°..+167°), matching the 4 paved park approaches on the GUGiK orthophoto.
  // -----------------------------------------------------------------------------------------------------------------
  const R_FOYER = 44.5;
  const R_PLINTH = 44.72;
  const Y_PLINTH = 0.30;
  const Y_TRANSOM = 2.65;
  const Y_SOFFIT = 5.00;
  const Y_TERRACE = 6.00;
  const R_GALLERY = 50.0;
  const R_PARAPET_IN = 49.70;
  const Y_PARAPET = 6.40;
  const Y_RAIL = 6.88;
  const ENTRANCE_SEGS = new Set([6, 7, 14, 15, 22, 23, 38, 39]);

  for (let m = 0; m < SEGS; m++) {
    const a0 = phiAt(m);
    const a1 = phiAt(m + 1);
    const isEnt = ENTRANCE_SEGS.has(m);
    if (isEnt) {
      // Dark metal threshold slab (y = 0..0.08 m)
      addQuad(M.darkMetal, pt(R_PLINTH + 0.25, a0, 0), pt(R_PLINTH + 0.25, a0, 0.08),
        pt(R_PLINTH + 0.25, a1, 0.08), pt(R_PLINTH + 0.25, a1, 0));
      addQuad(M.darkMetal, pt(R_FOYER, a0, 0.08), pt(R_FOYER, a1, 0.08),
        pt(R_PLINTH + 0.25, a1, 0.08), pt(R_PLINTH + 0.25, a0, 0.08));
      // Subdivide each entrance segment into 4 closely framed glazed door leaves (8 leaves per full 15° bay)
      const LEAVES = 4;
      const Y_RAIL_MID = 1.15;
      const Y_DOOR_TOP = 2.48;
      for (let d = 0; d < LEAVES; d++) {
        const da0 = a0 + ((a1 - a0) * d) / LEAVES;
        const da1 = a0 + ((a1 - a0) * (d + 1)) / LEAVES;
        // Glazed door leaf (M.glassLit, warm interior glow)
        addLitQuad(pt(R_FOYER, da0, 0.22), pt(R_FOYER, da0, Y_DOOR_TOP),
          pt(R_FOYER, da1, Y_DOOR_TOP), pt(R_FOYER, da1, 0.22), 0.72);
        // Kick-plate band at bottom of door leaf (M.stoneGrey, y = 0.08..0.22 m)
        addQuad(M.stoneGrey, pt(R_FOYER + 0.05, da0, 0.08), pt(R_FOYER + 0.05, da0, 0.22),
          pt(R_FOYER + 0.05, da1, 0.22), pt(R_FOYER + 0.05, da1, 0.08));
        // Mid push-bar rail across each door leaf (M.concrete, y = 1.09..1.21 m)
        addQuad(M.concrete, pt(R_FOYER + 0.09, da0, Y_RAIL_MID - 0.06), pt(R_FOYER + 0.09, da0, Y_RAIL_MID + 0.06),
          pt(R_FOYER + 0.09, da1, Y_RAIL_MID + 0.06), pt(R_FOYER + 0.09, da1, Y_RAIL_MID - 0.06));
        // Narrow vertical door jamb between leaves (M.concrete)
        if (d > 0) {
          addRadialPrism(M.concrete, da0, R_FOYER, 0.08, Y_TRANSOM, R_FOYER + 0.14, 0.08, Y_TRANSOM, 0.065, false, true);
        }
      }
      // Projecting pale entrance transom canopy/fascia (r = 44.5..45.20 m, y = 2.48..2.92 m)
      const rHood = R_FOYER + 0.70;
      addQuad(M.concrete, pt(rHood, a0, Y_DOOR_TOP), pt(rHood, a0, Y_TRANSOM + 0.27),
        pt(rHood, a1, Y_TRANSOM + 0.27), pt(rHood, a1, Y_DOOR_TOP));
      addQuad(M.concrete, pt(R_FOYER, a0, Y_TRANSOM + 0.27), pt(R_FOYER, a1, Y_TRANSOM + 0.27),
        pt(rHood, a1, Y_TRANSOM + 0.27), pt(rHood, a0, Y_TRANSOM + 0.27));
      addQuad(M.concrete, pt(R_FOYER, a0, Y_DOOR_TOP), pt(rHood, a0, Y_DOOR_TOP),
        pt(rHood, a1, Y_DOOR_TOP), pt(R_FOYER, a1, Y_DOOR_TOP));
      // Flanking portal jamb piers at entrance ends
      if (!ENTRANCE_SEGS.has((m - 1 + SEGS) % SEGS)) {
        addRadialPrism(M.concrete, a0, R_FOYER, 0.08, Y_SOFFIT, R_FOYER + 0.45, 0.08, Y_SOFFIT, 0.22, false, true);
      }
      if (!ENTRANCE_SEGS.has((m + 1) % SEGS)) {
        addRadialPrism(M.concrete, a1, R_FOYER, 0.08, Y_SOFFIT, R_FOYER + 0.45, 0.08, Y_SOFFIT, 0.22, false, true);
      }
    } else {
      // Base concrete plinth + lower lit curtain wall
      addQuad(M.stoneGrey, pt(R_PLINTH, a0, 0), pt(R_PLINTH, a0, Y_PLINTH), pt(R_PLINTH, a1, Y_PLINTH), pt(R_PLINTH, a1, 0));
      addQuad(M.stoneGrey, pt(R_FOYER, a0, Y_PLINTH), pt(R_FOYER, a1, Y_PLINTH), pt(R_PLINTH, a1, Y_PLINTH), pt(R_PLINTH, a0, Y_PLINTH));
      addLitQuad(pt(R_FOYER, a0, Y_PLINTH), pt(R_FOYER, a0, Y_TRANSOM), pt(R_FOYER, a1, Y_TRANSOM), pt(R_FOYER, a1, Y_PLINTH), 0.45);
    }
    // Upper ground-floor foyer glass + horizontal transom bar
    addLitQuad(pt(R_FOYER, a0, Y_TRANSOM), pt(R_FOYER, a0, Y_SOFFIT), pt(R_FOYER, a1, Y_SOFFIT), pt(R_FOYER, a1, Y_TRANSOM), 0.45);
    if (!isEnt) {
      addQuad(M.concrete, pt(R_FOYER + 0.16, a0, Y_TRANSOM - 0.09), pt(R_FOYER + 0.16, a0, Y_TRANSOM + 0.09),
        pt(R_FOYER + 0.16, a1, Y_TRANSOM + 0.09), pt(R_FOYER + 0.16, a1, Y_TRANSOM - 0.09));
    }
    // Slender vertical foyer mullion
    addRadialPrism(M.concrete, a0, R_FOYER, isEnt ? 0.08 : Y_PLINTH, Y_SOFFIT,
      R_FOYER + 0.22, isEnt ? 0.08 : Y_PLINTH, Y_SOFFIT, 0.12, false, true);
  }

  // -----------------------------------------------------------------------------------------------------------------
  // 2. Overhanging circular concrete gallery / terrace slab (r = 40.8..50.0 m, y = 5.0..6.0 m) + balustrade (6.88 m)
  // -----------------------------------------------------------------------------------------------------------------
  const R_CLERESTORY = 40.8;
  for (let m = 0; m < SEGS; m++) {
    const a0 = phiAt(m);
    const a1 = phiAt(m + 1);
    // Underside soffit (r = 44.5..50.0 m at y = 5.0 m, downward normal -y)
    addQuad(M.concrete, pt(R_FOYER, a0, Y_SOFFIT), pt(R_GALLERY, a0, Y_SOFFIT), pt(R_GALLERY, a1, Y_SOFFIT), pt(R_FOYER, a1, Y_SOFFIT));
    // Outer fascia rim (r = 50.0 m, y = 5.0..6.40 m continuous up to parapet top)
    addQuad(M.concrete, pt(R_GALLERY, a0, Y_SOFFIT), pt(R_GALLERY, a0, Y_PARAPET), pt(R_GALLERY, a1, Y_PARAPET), pt(R_GALLERY, a1, Y_SOFFIT));
    // Unique top terrace deck (r = 40.8..49.70 m at y = 6.0 m, upward normal +y, strictly inside parapet inner face)
    addQuad(M.concrete, pt(R_CLERESTORY, a0, Y_TERRACE), pt(R_CLERESTORY, a1, Y_TERRACE), pt(R_PARAPET_IN, a1, Y_TERRACE), pt(R_PARAPET_IN, a0, Y_TERRACE));
    // Parapet inner face (r = 49.70 m, y = 6.0..6.40 m) and unique parapet top (r = 49.70..50.0 m, y = 6.40 m, +y)
    addQuad(M.concrete, pt(R_PARAPET_IN, a0, Y_PARAPET), pt(R_PARAPET_IN, a0, Y_TERRACE), pt(R_PARAPET_IN, a1, Y_TERRACE), pt(R_PARAPET_IN, a1, Y_PARAPET));
    addQuad(M.concrete, pt(R_PARAPET_IN, a0, Y_PARAPET), pt(R_PARAPET_IN, a1, Y_PARAPET), pt(R_GALLERY, a1, Y_PARAPET), pt(R_GALLERY, a0, Y_PARAPET));
    // Perimeter matte handrail (r = 49.78..49.92 m, y = 6.76..6.88 m) + thin post at each segment
    const rRi = 49.78, rRo = 49.92, yRb = 6.76;
    addQuad(M.stoneGrey, pt(rRo, a0, yRb), pt(rRo, a0, Y_RAIL), pt(rRo, a1, Y_RAIL), pt(rRo, a1, yRb));
    addQuad(M.stoneGrey, pt(rRi, a0, Y_RAIL), pt(rRi, a0, yRb), pt(rRi, a1, yRb), pt(rRi, a1, Y_RAIL));
    addQuad(M.stoneGrey, pt(rRi, a0, Y_RAIL), pt(rRi, a1, Y_RAIL), pt(rRo, a1, Y_RAIL), pt(rRo, a0, Y_RAIL));
    addRadialPrism(M.stoneGrey, a0, rRi, Y_PARAPET, yRb, rRo, Y_PARAPET, yRb, 0.05, true, true);
  }

  // -----------------------------------------------------------------------------------------------------------------
  // 3. Upper 24-bay triangular clerestory glazing (r = 40.8 m, y = 6.0..10.8/13.3 m)
  // -----------------------------------------------------------------------------------------------------------------
  const Y_VALLEY = 10.8;
  const Y_PEAK = 13.3;
  const Y_CLER_MID = 8.4;
  for (let m = 0; m < SEGS; m++) {
    const a0 = phiAt(m);
    const a1 = phiAt(m + 1);
    const yTop0 = (m % 2 === 0) ? Y_VALLEY : Y_PEAK;
    const yTop1 = (m % 2 === 0) ? Y_PEAK : Y_VALLEY;
    // Lower rectangular clerestory band (y = 6.0..8.4 m and 8.4..10.8 m)
    addLitQuad(pt(R_CLERESTORY, a0, Y_TERRACE), pt(R_CLERESTORY, a0, Y_CLER_MID),
      pt(R_CLERESTORY, a1, Y_CLER_MID), pt(R_CLERESTORY, a1, Y_TERRACE), 0.45);
    addLitQuad(pt(R_CLERESTORY, a0, Y_CLER_MID), pt(R_CLERESTORY, a0, Y_VALLEY),
      pt(R_CLERESTORY, a1, Y_VALLEY), pt(R_CLERESTORY, a1, Y_CLER_MID), 0.45);
    // Upper triangular clerestory gable under the zig-zag dome eave
    if (m % 2 === 0) {
      addLitTri(pt(R_CLERESTORY, a0, Y_VALLEY), pt(R_CLERESTORY, a1, Y_PEAK), pt(R_CLERESTORY, a1, Y_VALLEY), 0.45);
    } else {
      addLitTri(pt(R_CLERESTORY, a0, Y_VALLEY), pt(R_CLERESTORY, a0, Y_PEAK), pt(R_CLERESTORY, a1, Y_VALLEY), 0.45);
    }
    // Dark metal clerestory mullions + mid transom
    addRadialPrism(M.darkMetal, a0, R_CLERESTORY, Y_TERRACE, yTop0, R_CLERESTORY + 0.16, Y_TERRACE, yTop0, 0.08, false, true);
    addQuad(M.darkMetal, pt(R_CLERESTORY + 0.14, a0, Y_CLER_MID - 0.07), pt(R_CLERESTORY + 0.14, a0, Y_CLER_MID + 0.07),
      pt(R_CLERESTORY + 0.14, a1, Y_CLER_MID + 0.07), pt(R_CLERESTORY + 0.14, a1, Y_CLER_MID - 0.07));
    addQuad(M.darkMetal, pt(R_CLERESTORY + 0.14, a0, Y_VALLEY - 0.07), pt(R_CLERESTORY + 0.14, a0, Y_VALLEY + 0.07),
      pt(R_CLERESTORY + 0.14, a1, Y_VALLEY + 0.07), pt(R_CLERESTORY + 0.14, a1, Y_VALLEY - 0.07));
  }

  // -----------------------------------------------------------------------------------------------------------------
  // 4. Iconic 24-fold pleated spherical-cap dome (r = 3.55..41.2/43.8 m, M.steel weathered aluminium) + sealed soffit
  // -----------------------------------------------------------------------------------------------------------------
  const R_LANTERN = 3.55;
  const R_VALLEY = 41.2;
  const R_PEAK = 43.8;
  const DOME_RINGS = 8;
  const FASCIA_H = 0.34;
  const domePt = (m, i) => {
    const isPeak = (m % 2 === 1);
    const rOut = isPeak ? R_PEAK : R_VALLEY;
    const t = i / DOME_RINGS;
    const r = R_LANTERN + t * (rOut - R_LANTERN);
    const yBase = 26.85 - 0.00875 * r * r;
    let y = yBase;
    if (r > 20) {
      const p = (r - 20) / (rOut - 20);
      if (isPeak) {
        y += (Y_PEAK - (26.85 - 0.00875 * R_PEAK * R_PEAK)) * Math.pow(p, 2.2);
      } else {
        y += (Y_VALLEY - (26.85 - 0.00875 * R_VALLEY * R_VALLEY)) * Math.pow(p, 1.8);
      }
    }
    return pt(r, phiAt(m), y);
  };

  for (let m = 0; m < SEGS; m++) {
    const mNext = (m + 1) % SEGS;
    for (let i = 0; i < DOME_RINGS; i++) {
      const p00 = domePt(m, i);
      const p01 = domePt(m, i + 1);
      const p11 = domePt(mNext, i + 1);
      const p10 = domePt(mNext, i);
      // Upward-facing quad: (p00 -> p10 -> p11 -> p01) has +y normal; M.stoneGrey (roughness 0.86, batched) gives
      // matte weathered light-grey aluminium without mirror SSR or an extra unbatched M.steel draw call.
      addQuad(M.stoneGrey, p00, p10, p11, p01);
    }
    // Outer zig-zag eave fascia (vertical lip FASCIA_H) + sealed underside soffit (-y) back to clerestory top
    const e0 = domePt(m, DOME_RINGS);
    const e1 = domePt(mNext, DOME_RINGS);
    const e0b = [e0[0], e0[1] - FASCIA_H, e0[2]];
    const e1b = [e1[0], e1[1] - FASCIA_H, e1[2]];
    const yC0 = (m % 2 === 0) ? Y_VALLEY : Y_PEAK;
    const yC1 = (m % 2 === 0) ? Y_PEAK : Y_VALLEY;
    const c0p = pt(R_CLERESTORY, phiAt(m), yC0);
    const c1p = pt(R_CLERESTORY, phiAt(mNext), yC1);
    addQuad(M.concrete, e0b, e0, e1, e1b);
    addQuad(M.stoneGrey, c0p, e0b, e1b, c1p);
  }

  // -----------------------------------------------------------------------------------------------------------------
  // 5. 24 radiating inclined concrete buttresses (r = 40.9..62.5 m) and grounded anchor pedestals (r = 60.4..63.2 m)
  // -----------------------------------------------------------------------------------------------------------------
  for (let k = 0; k < BAYS; k++) {
    const phi = phiAt(k * 2);
    // Inclined concrete beam from dome valley (r=40.9, y=10.8) down to anchor pedestal (r=62.5, y=0.75)
    addRadialPrism(M.concrete, phi, 40.9, 9.95, 10.80, 62.5, 0.0, 0.75, 0.45, false, true);
    // Grounded concrete anchor pedestal wedge (r = 60.4..63.2 m, width 1.45 m, y = 0..0.95 -> 0.35 m)
    addRadialPrism(M.stoneGrey, phi, 60.4, 0.0, 0.95, 63.2, 0.0, 0.35, 0.725, true, true);
  }

  // -----------------------------------------------------------------------------------------------------------------
  // 6. Roof crown: cylindrical lantern drum (28.0 m, sharing exact SEGS=48 ring vertices with dome opening!),
  //    circular white crown sign ring (29.3 m), and flagpole spire (32.6 m)
  // -----------------------------------------------------------------------------------------------------------------
  const Y_DOME_TOP = 26.85 - 0.00875 * R_LANTERN * R_LANTERN; // 26.74 m
  const Y_LANTERN = 28.0;
  const Y_SIGN_B = 28.30;
  const Y_SIGN_T = 29.30;
  const Y_MAST_TOP = 32.60;
  const R_SIGN_IN = 3.22;
  const R_SIGN_OUT = 3.45;
  const centerTop = [0, Y_LANTERN, 0];

  for (let m = 0; m < SEGS; m++) {
    const a0 = phiAt(m);
    const a1 = phiAt(m + 1);
    // Lantern drum wall (M.bronze) shares exact (R_LANTERN, phiAt(m), Y_DOME_TOP) vertices with domePt(m, 0)
    addQuad(M.bronze, pt(R_LANTERN, a0, Y_DOME_TOP), pt(R_LANTERN, a0, Y_LANTERN),
      pt(R_LANTERN, a1, Y_LANTERN), pt(R_LANTERN, a1, Y_DOME_TOP));
    addTri(M.stoneGrey, centerTop, pt(R_LANTERN, a1, Y_LANTERN), pt(R_LANTERN, a0, Y_LANTERN));
  }
  const L_SEGS = 24;
  const L_STEP = (Math.PI * 2) / L_SEGS;
  for (let i = 0; i < L_SEGS; i++) {
    const a0 = PHI0 + i * L_STEP;
    const a1 = PHI0 + (i + 1) * L_STEP;
    // Circular blank white crown ring (outer, inner, top +y, bottom -y)
    addQuad(M.plasterWhite, pt(R_SIGN_OUT, a0, Y_SIGN_B), pt(R_SIGN_OUT, a0, Y_SIGN_T),
      pt(R_SIGN_OUT, a1, Y_SIGN_T), pt(R_SIGN_OUT, a1, Y_SIGN_B));
    addQuad(M.plasterWhite, pt(R_SIGN_IN, a0, Y_SIGN_T), pt(R_SIGN_IN, a0, Y_SIGN_B),
      pt(R_SIGN_IN, a1, Y_SIGN_B), pt(R_SIGN_IN, a1, Y_SIGN_T));
    addQuad(M.plasterWhite, pt(R_SIGN_IN, a0, Y_SIGN_T), pt(R_SIGN_IN, a1, Y_SIGN_T),
      pt(R_SIGN_OUT, a1, Y_SIGN_T), pt(R_SIGN_OUT, a0, Y_SIGN_T));
    addQuad(M.plasterWhite, pt(R_SIGN_IN, a0, Y_SIGN_B), pt(R_SIGN_OUT, a0, Y_SIGN_B),
      pt(R_SIGN_OUT, a1, Y_SIGN_B), pt(R_SIGN_IN, a1, Y_SIGN_B));
    // 12 dark metal support posts under the sign ring
    if (i % 2 === 0) {
      addRadialPrism(M.darkMetal, a0, R_SIGN_IN + 0.04, Y_LANTERN, Y_SIGN_B, R_SIGN_OUT - 0.04, Y_LANTERN, Y_SIGN_B, 0.06, true, true);
    }
  }
  // Slender tapered central flagpole mast (y = 28.0..32.60 m, 8 segments)
  const M_SEGS = 8;
  const M_STEP = (Math.PI * 2) / M_SEGS;
  const mastApex = [0, Y_MAST_TOP, 0];
  for (let i = 0; i < M_SEGS; i++) {
    const a0 = i * M_STEP;
    const a1 = (i + 1) * M_STEP;
    addQuad(M.plasterWhite, pt(0.16, a0, Y_LANTERN), pt(0.05, a0, Y_MAST_TOP),
      pt(0.05, a1, Y_MAST_TOP), pt(0.16, a1, Y_LANTERN));
    addTri(M.plasterWhite, mastApex, pt(0.05, a1, Y_MAST_TOP), pt(0.05, a0, Y_MAST_TOP));
  }

  // Emit one unrotated merged BufferGeometry mesh per material
  for (const [mat, b] of buckets) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    addMesh(obj, g, mat, 0, 0, 0);
  }

  group.add(obj);
  // Fit the unrotated model to exact scale = 1.000 at (arenaSite.x, arenaSite.z), then emit exact world-space
  // circular and buttress-aligned OBB colliders (buildingContact natively supports c.circle and arbitrary OBBs).
  fitToSite([obj], arenaSite, colliders, colliders.length, { height: Y_MAST_TOP, horizontal: 1 });

  const sx = arenaSite.x;
  const sz = arenaSite.z;
  const pushCircle = (r, minY, maxY, extra = null) => {
    const c = { minX: sx - r, maxX: sx + r, minZ: sz - r, maxZ: sz + r, maxY, circle: { cx: sx, cz: sz, r } };
    if (minY > 0) c.minY = minY;
    if (extra) Object.assign(c, extra);
    colliders.push(c);
  };
  const pushOrientedBox = (cx, cz, hx, hz, worldTheta, minY, maxY, extra = null) => {
    // buildingContact maps local (lx, lz) -> world (cx + lx*cs + lz*sn, cz - lx*sn + lz*cs).
    // Setting cs = cos(worldTheta), sn = -sin(worldTheta) aligns local +x along (cos worldTheta, sin worldTheta).
    const cs = Math.cos(worldTheta);
    const sn = -Math.sin(worldTheta);
    const ex = Math.abs(cs) * hx + Math.abs(sn) * hz;
    const ez = Math.abs(sn) * hx + Math.abs(cs) * hz;
    const c = { minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, maxY, obb: { cx, cz, hx, hz, cs, sn } };
    if (minY > 0) c.minY = minY;
    if (extra) Object.assign(c, extra);
    colliders.push(c);
  };

  // Exact round foyer drum (mid-chord r = 44.405 m, vertex r = 44.50 m -> r = 44.45 m, within ±4.5 cm everywhere),
  // leaving the walkway underneath the overhanging r = 50.0 m gallery slab (minY = 5.0 m) FREE.
  pushCircle(44.45, 0, Y_SOFFIT);
  pushCircle(R_GALLERY, Y_SOFFIT, Y_RAIL);
  // Clerestory wall (r = 40.8 m, y = 6.0..10.8 m)
  pushCircle(R_CLERESTORY, Y_TERRACE, Y_VALLEY);

  // Roof bands sampled directly against the rendered valley dome slope yValley(r) in ~1.0 m height steps,
  // so air above the rendered roof stays FREE and space inside the dome is BLOCKED.
  const yValleyAt = (r) => {
    const yBase = 26.85 - 0.00875 * r * r;
    if (r <= 20) return yBase;
    const p = (r - 20) / (R_VALLEY - 20);
    return yBase + (Y_VALLEY - (26.85 - 0.00875 * R_VALLEY * R_VALLEY)) * Math.pow(p, 1.8);
  };
  const rAtValleyY = (targetY) => {
    let lo = R_LANTERN, hi = R_VALLEY;
    for (let it = 0; it < 20; it++) {
      const mid = (lo + hi) * 0.5;
      if (yValleyAt(mid) > targetY) lo = mid; else hi = mid;
    }
    return (lo + hi) * 0.5;
  };
  const ROOF_BANDS = 16;
  for (let i = 0; i < ROOF_BANDS; i++) {
    const y0 = Y_VALLEY + ((Y_DOME_TOP - Y_VALLEY) * i) / ROOF_BANDS;
    const y1 = Y_VALLEY + ((Y_DOME_TOP - Y_VALLEY) * (i + 1)) / ROOF_BANDS;
    // Radius at upper edge y1 (conservative: never protrudes into air above the rendered roof slope)
    const rBand = rAtValleyY(y1);
    if (rBand > R_LANTERN + 0.1) pushCircle(rBand, y0, y1);
  }
  pushCircle(R_LANTERN, Y_DOME_TOP, Y_SIGN_T);
  pushCircle(0.16, Y_SIGN_T, Y_MAST_TOP);

  // 24 radiating inclined concrete buttresses: 8 continuous narrow rotated OBB slices along each beam
  // (r = 40.9..62.5 m, width 0.90 m) + grounded anchor pedestal OBB (r = 60.4..63.2 m, width 1.45 m).
  const R_B0 = 40.9, R_B1 = 62.5;
  const B_SLICES = 8;
  const beamYBot = (r) => 9.95 + ((0.0 - 9.95) * (r - R_B0)) / (R_B1 - R_B0);
  const beamYTop = (r) => 10.80 + ((0.75 - 10.80) * (r - R_B0)) / (R_B1 - R_B0);
  for (let k = 0; k < BAYS; k++) {
    const worldTheta = ((-13 + k * 15) * Math.PI) / 180;
    const dirX = Math.cos(worldTheta);
    const dirZ = Math.sin(worldTheta);
    for (let sIdx = 0; sIdx < B_SLICES; sIdx++) {
      const r0 = R_B0 + ((R_B1 - R_B0) * sIdx) / B_SLICES;
      const r1 = R_B0 + ((R_B1 - R_B0) * (sIdx + 1)) / B_SLICES;
      const rMid = (r0 + r1) * 0.5;
      const hx = (r1 - r0) * 0.5 + 0.05; // 5 cm radial overlap prevents any slice-boundary gap
      const yMin = Math.max(0, beamYBot(r1));
      const yMax = beamYTop(r0);
      pushOrientedBox(sx + rMid * dirX, sz + rMid * dirZ, hx, 0.45, worldTheta, yMin, yMax);
    }
    // Grounded concrete anchor pedestal (r = 60.4..63.2 m, width 1.45 m, y = 0..0.95 m)
    const rAnc = (60.4 + 63.2) * 0.5;
    pushOrientedBox(sx + rAnc * dirX, sz + rAnc * dirZ, 1.40, 0.725, worldTheta, 0, 0.95);
  }
}

// A lattice arch in a vertical plane: upper and lower chords, posts and diagonals. `along` is the span axis.
function archTruss(parent, along, at, halfSpan, baseY, apexY, M) {
  const N = 18;
  const up = [];
  const low = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const s = -halfSpan + 2 * halfSpan * t;
    const y = baseY + (apexY - baseY) * (1 - (s / halfSpan) ** 2);
    up.push(along === 'x' ? [s, y, at] : [at, y, s]);
    low.push(along === 'x' ? [s, y - 3, at] : [at, y - 3, s]);
  }
  for (let i = 0; i < N; i++) {
    strut(parent, up[i], up[i + 1], 0.3, M.zinc);
    strut(parent, low[i], low[i + 1], 0.22, M.zinc);
    strut(parent, up[i], low[i], 0.16, M.zinc);
    if (i < N - 1) strut(parent, up[i], low[i + 1], 0.12, M.zinc);
  }
  if (along === 'x') {
    box(parent, 7, 1, 1.6, M.plasterWhite, 0, apexY, at);
    box(parent, 6, 0.5, 1.8, M.glass, 0, apexY + 0.1, at);
  } else {
    box(parent, 1.6, 1, 7, M.plasterWhite, at, apexY, 0);
    box(parent, 1.8, 0.5, 6, M.glass, at, apexY + 0.1, 0);
  }
}

export { buildStadiumLandmarks };
