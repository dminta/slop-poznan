import * as THREE from 'three/webgpu';
import { addMesh, box, cylinder, prism, collider, fitToSite, site } from './landmark-kit.js';
import { createPitchTurfMaterial, createPoolWaterMaterial } from './tsl-materials.js';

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
  // Each run stops one louvre short: the next run starts on the shared corner, so the corner louvre is built once
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const x = a[0] + dx * t;
    const z = a[1] + dz * t;
    if (gapAt && gapAt(x, z)) continue;
    // 5 cm under the facade glazing's top (39.2), which the roof prism sits on
    box(parent, 0.35, 39.15, 1.3, material, x, 0, z, ry);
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
    // The back panel and the top bar run 9 cm past the side panels, and the side panels 10 cm past the back panel, so
    // no end face lies in a neighbour's plane
    box(obj, 0.03, 2.0, 7.5, M.zinc, s * (PITCH_X + 2), TURF_TOP, 0);
    box(obj, 2.1, 2.2, 0.03, M.zinc, out + s * 0.05, TURF_TOP, -3.66);
    box(obj, 2.1, 2.2, 0.03, M.zinc, out + s * 0.05, TURF_TOP, 3.66);
    box(obj, 0.1, 0.1, 7.5, M.plasterWhite, s * (PITCH_X + 2), TURF_TOP + 2.0, 0);
    for (const z of [-3.66, 3.66]) box(obj, 2, 0.04, 0.06, M.plasterWhite, out, TURF_TOP + 2.48, z);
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
      // The white nosing stands 5 cm proud of the riser, of the tier's end faces and of the terrace (a flush strip
      // z-fought with all three); the side stands' nosings stop 5 cm short of the first tier's, so none overlap
      box(obj, 2 * hw0 + 0.1, 0.3, 0.55, M.plasterWhite, 0, y + TIER_H - 0.25, s * (z0 + 0.225));
    }
  }
  const sideStep = (OUTER_X - INNER_X) / TIERS;
  for (const s of [-1, 1]) {
    for (let i = 0; i < TIERS; i++) {
      const x0 = INNER_X + i * sideStep;
      const y = i * TIER_H;
      box(obj, sideStep + 0.1, TIER_H, 2 * INNER_Z, M.concrete, s * (x0 + sideStep / 2), y, 0);
      box(obj, 0.6, 0.3, 2 * INNER_Z - 0.1, M.plasterWhite, s * (x0 + 0.2), y + TIER_H - 0.25, 0);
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
      // 5 cm slimmer top and bottom than the straight promenade slabs they meet at the octagon's corners
      box(obj, chamferLen, 0.4, 2.6, M.plasterWhite, cx + sx * 0.8, 6.35, cz + sz * 0.8, ry);
      // Starts 5 cm above the upper glazing's bottom, whose 5 cm ledges either side of the lower band are open below
      box(obj, 8, 16.95, 8, M.concrete, sx * PYLON_X, 27.05, sz * PYLON_Z);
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
    // The 45° runs and the pitch-side E/W fascia are 5 cm shallower top and bottom than the straight beams, so they
    // overlap at the octagon's corners without sharing a plane, and every beam runs 5 cm past the glazing's ends
    const diagonal = a[0] !== b[0] && a[1] !== b[1];
    box(obj, len + 0.1, diagonal ? 0.4 : 0.5, 1.2, M.zinc, (a[0] + b[0]) / 2, ROOF_Y - (diagonal ? 0.05 : 0.1), (a[1] + b[1]) / 2, ry);
  }
  for (const s of [-1, 1]) {
    box(obj, 2 * INNER_X, 0.5, 0.7, M.zinc, 0, ROOF_Y - 0.1, s * INNER_Z);
    box(obj, 0.7, 0.4, 2 * INNER_Z, M.zinc, s * INNER_X, ROOF_Y - 0.05, 0); // under the pitch-side fascia's 5 cm lower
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
  buildTermyMaltanskie({ group, colliders, M });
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

// -------------------------------------------------------------------------------------------------------------------
// Termy Maltańskie (ul. Termalna 1, Malta, OSM way/158699450): 2011 aquapark & Olympic swimming complex by ATJ
// Architekci on the north shore of Jezioro Maltańskie.
// Today's state (verified against 2024-09-17 GUGiK NMPT − NMT sheet N-33-130-D-d-2-2, GUGiK orthophoto and Wikimedia
// Commons photographs):
// - North-West Sports Hall (Baseny Sportowe, u = -72.30..+34.04, w = -66.10..-4.65): dark graphite upper metal
//   cladding (M.granite), glazed clerestory band & arched gable crescents (M.glassLit), matte light-grey barrel-vaulted
//   roof (M.concrete, eaves 18.30 m, crown 21.60 m matching NMPT 87.08–87.18 m above interior NMT median 65.56 m).
// - East Entrance & Foyer Block (u = +34.04..+72.25, w = -62.26..+13.66): warm sandstone split-brick 2-storey block
//   (M.sandstone, roof 10.80 m, parapet 11.40 m, south step 6.20 m) with NE glazed stairwell tower (12.20 m), rooftop
//   skylight (12.60 m), and orthophoto-aligned east pedestrian bridge (spanning over the u = 83.1 service road at
//   w = -43.5..-32.5), broad elevated landing, pale-concrete portal gate with plain blue fascia band, 16-riser shallow
//   grand staircase, paved forecourt and a paved approach joining the forecourt to the east access road.
// - West Sauna / Wellness Terrace Wing (u = -64.43..-27.08, w = -4.65..+10.20): two-tier sandstone wing (11.0 / 6.4 m).
// - South-Central Aquapark Hall (u = -27.08..+34.35, w = +5.50..+66.15): sweeping curved/sloped matte light-grey roof
//   (M.concrete, 15.60 m at north sloping gently to 9.40 m at south) over panoramic lake-facing glass curtain walls.
// - Orthophoto-aligned outdoor slides (official site: seasonal "Basen ze zjeżdżalniami zewnętrznymi", 1.15 m deep, and
//   the 166 m "Dzika Rzeka Zewnętrzna" with a 1.40 m braking pool): east launch tower, three open racing chutes and the
//   outward-wound terracotta coil all end in the east pool (u = 39.6..61.5, w = 71..89.5); the west looping Wild River
//   and coiled tubes end in their own braking pool (u = -37.5..-28.2, w = 50..61). Both basins use the shared pool-water
//   material (tsl-materials.js createPoolWaterMaterial) inside a visible pale coping, not a coloured slab.
// Authored unrotated at local origin using only shared batched materials (+1 water material batch, zero M.steel SSR).
// -------------------------------------------------------------------------------------------------------------------
function buildTermyMaltanskie({ group, colliders, M }) {
  const tSite = site('Termy Maltańskie');
  if (!tSite) return;
  const obj = new THREE.Group();
  obj.name = 'Termy Maltańskie';
  // The two outdoor slide pools are real water: one shared, cheap pool material (tsl-materials.js
  // createPoolWaterMaterial) — turquoise and slightly translucent over a pale floor, metalness 0 so SSR leaves it alone.
  const waterMat = createPoolWaterMaterial();

  // Per-material non-indexed triangle accumulator (all meshes unrotated at local origin).
  const buckets = new Map();
  const bucket = (mat) => {
    let b = buckets.get(mat);
    if (!b) { b = { pos: [], nrm: [], uv: [] }; buckets.set(mat, b); }
    return b;
  };
  let litSeed = 8201;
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
  const addLitQuad = (a, b, c, d, litShare = 0.55) => {
    const uv = [litSeed++, litShare];
    addQuad(M.glassLit, a, b, c, d, uv);
  };
  // Axis-aligned box with selectable faces (omits buried/shared faces to avoid coplanar z-fighting)
  const addBox = (mat, x0, x1, y0, y1, z0, z1, faces = { px: 1, nx: 1, py: 1, ny: 0, pz: 1, nz: 1 }) => {
    if (x1 <= x0 || y1 <= y0 || z1 <= z0) return;
    if (faces.py) addQuad(mat, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]);
    if (faces.ny) addQuad(mat, [x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]);
    if (faces.pz) addQuad(mat, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    if (faces.nz) addQuad(mat, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    if (faces.px) addQuad(mat, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    if (faces.nx) addQuad(mat, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
  };
  // Outward-facing quad helpers for windows (offset slightly proud of wall face, zero coplanar overlap)
  const winPx = (x, y0, y1, z0, z1, share = 0.55) => addLitQuad([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], share);
  const winPz = (z, x0, x1, y0, y1, share = 0.55) => addLitQuad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], share);
  const winNz = (z, x0, x1, y0, y1, share = 0.55) => addLitQuad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], share);

  // =================================================================================================================
  // 1. NORTH-WEST SPORTS HALL (Baseny Sportowe: u = -72.30..+34.04, w = -66.10..-4.65)
  // =================================================================================================================
  const SP_X0 = -72.30, SP_X1 = 34.04, SP_Z0 = -66.10, SP_Z1 = -4.65;
  const SP_ZMID = (SP_Z0 + SP_Z1) * 0.5; // -35.375
  const SP_HZ = (SP_Z1 - SP_Z0) * 0.5;   // 30.725
  const SP_EAVE = 18.30;
  const SP_TOP = 21.60;
  const SP_SLAB = 0.35;
  const sportsRoofY = (z) => {
    const q = (z - SP_ZMID) / SP_HZ;
    return SP_EAVE + (SP_TOP - SP_EAVE) * (1 - q * q);
  };

  // Lower stone-grey podium (y = 0..4.80) and upper dark-graphite metal cladding (y = 4.80..15.60).
  // Omit the buried east wall where the East Foyer abuts (w = -62.26..-4.65, y = 0..10.80) and south wall below spine.
  addBox(M.stoneGrey, SP_X0, SP_X1, 0, 4.80, SP_Z0, SP_Z1, { px: 0, nx: 1, py: 0, ny: 0, pz: 0, nz: 1 });
  // Exposed NE corner of Sports Hall east wall (w = -66.10..-62.26, y = 0..15.60)
  addQuad(M.stoneGrey, [SP_X1, 0, -62.26], [SP_X1, 0, SP_Z0], [SP_X1, 4.80, SP_Z0], [SP_X1, 4.80, -62.26]);
  addQuad(M.granite, [SP_X1, 4.80, -62.26], [SP_X1, 4.80, SP_Z0], [SP_X1, 15.60, SP_Z0], [SP_X1, 15.60, -62.26]);
  // Upper dark-graphite cladding (y = 4.80..15.60) on N, W, and above East Foyer (y = 10.80..15.60) & above south spine (y = 10.90..15.60)
  addBox(M.granite, SP_X0, SP_X1, 4.80, 15.60, SP_Z0, SP_Z1, { px: 0, nx: 1, py: 0, ny: 0, pz: 0, nz: 1 });
  // East face above East Foyer roof (w = -62.26..-4.65, y = 10.80..15.60)
  addQuad(M.granite, [SP_X1, 10.80, SP_Z1], [SP_X1, 10.80, -62.26], [SP_X1, 15.60, -62.26], [SP_X1, 15.60, SP_Z1]);
  // South face: exposed westernmost strip (u = -72.30..-64.43, y = 0..15.60) + above connecting spine & sauna wing (u = -64.43..+34.04, y = 10.90..15.60)
  addQuad(M.stoneGrey, [SP_X0, 0, SP_Z1], [-64.43, 0, SP_Z1], [-64.43, 4.80, SP_Z1], [SP_X0, 4.80, SP_Z1]);
  addQuad(M.granite, [SP_X0, 4.80, SP_Z1], [-64.43, 4.80, SP_Z1], [-64.43, 15.60, SP_Z1], [SP_X0, 15.60, SP_Z1]);
  addQuad(M.granite, [-64.43, 10.90, SP_Z1], [SP_X1, 10.90, SP_Z1], [SP_X1, 15.60, SP_Z1], [-64.43, 15.60, SP_Z1]);

  // North & South clerestory glazing band (y = 15.60..17.95) with dark vertical mullions
  const SP_CLER_Y0 = 15.60, SP_CLER_Y1 = SP_EAVE - SP_SLAB;
  const SP_NBAYS = 16;
  const spBayW = (SP_X1 - SP_X0) / SP_NBAYS;
  for (let i = 0; i < SP_NBAYS; i++) {
    const bx0 = SP_X0 + i * spBayW;
    const bx1 = bx0 + spBayW;
    winNz(SP_Z0, bx0 + 0.12, bx1 - 0.12, SP_CLER_Y0, SP_CLER_Y1, 0.55);
    winPz(SP_Z1, bx0 + 0.12, bx1 - 0.12, SP_CLER_Y0, SP_CLER_Y1, 0.55);
    if (i > 0) {
      addBox(M.darkMetal, bx0 - 0.12, bx0 + 0.12, SP_CLER_Y0, SP_CLER_Y1, SP_Z0 - 0.06, SP_Z0 + 0.06, { px: 1, nx: 1, py: 0, ny: 0, pz: 0, nz: 1 });
      addBox(M.darkMetal, bx0 - 0.12, bx0 + 0.12, SP_CLER_Y0, SP_CLER_Y1, SP_Z1 - 0.06, SP_Z1 + 0.06, { px: 1, nx: 1, py: 0, ny: 0, pz: 1, nz: 0 });
    }
  }
  // Corner clerestory piers stand 0.04 m proud of the gable glazing, so their outward face is not coplanar with it.
  addBox(M.darkMetal, SP_X0 - 0.04, SP_X0 + 0.12, SP_CLER_Y0, SP_CLER_Y1, SP_Z0, SP_Z0 + 0.12, { px: 0, nx: 1, py: 0, ny: 0, pz: 0, nz: 1 });
  addBox(M.darkMetal, SP_X1 - 0.12, SP_X1 + 0.04, SP_CLER_Y0, SP_CLER_Y1, SP_Z0, SP_Z0 + 0.12, { px: 1, nx: 0, py: 0, ny: 0, pz: 0, nz: 1 });
  addBox(M.darkMetal, SP_X0 - 0.04, SP_X0 + 0.12, SP_CLER_Y0, SP_CLER_Y1, SP_Z1 - 0.12, SP_Z1, { px: 0, nx: 1, py: 0, ny: 0, pz: 1, nz: 0 });
  addBox(M.darkMetal, SP_X1 - 0.12, SP_X1 + 0.04, SP_CLER_Y0, SP_CLER_Y1, SP_Z1 - 0.12, SP_Z1, { px: 1, nx: 0, py: 0, ny: 0, pz: 1, nz: 0 });

  // Ground-floor architectural rhythm on Sports Hall north wall
  for (let i = 0; i < 6; i++) {
    const gx0 = SP_X0 + 8 + i * 16;
    winNz(SP_Z0 - 0.04, gx0, gx0 + 5.5, 0.3, 3.6, 0.45);
  }
  // Barrel-vaulted Sports Hall roof (16 smooth N-S segments, single unique M.concrete top surface)
  // Plus arched east & west clerestory glazing filling the exact curve under the roof.
  const SP_ARCH_N = 16;
  for (let i = 0; i < SP_ARCH_N; i++) {
    const za = SP_Z0 + ((SP_Z1 - SP_Z0) * i) / SP_ARCH_N;
    const zb = SP_Z0 + ((SP_Z1 - SP_Z0) * (i + 1)) / SP_ARCH_N;
    const yaT = sportsRoofY(za), ybT = sportsRoofY(zb);
    const yaB = yaT - SP_SLAB, ybB = ybT - SP_SLAB;
    // Top roof surface (single exposed top, facing +y; matte light-grey M.concrete avoids midday bloom halo)
    addQuad(M.concrete, [SP_X0, yaT, za], [SP_X0, ybT, zb], [SP_X1, ybT, zb], [SP_X1, yaT, za]);
    // Dark metal gable fascia band along East (SP_X1) and West (SP_X0) edges
    addQuad(M.darkMetal, [SP_X1, ybB, zb], [SP_X1, yaB, za], [SP_X1, yaT, za], [SP_X1, ybT, zb]);
    addQuad(M.darkMetal, [SP_X0, yaB, za], [SP_X0, ybB, zb], [SP_X0, ybT, zb], [SP_X0, yaT, za]);
    // Arched clerestory glazing on East & West gables (y = SP_CLER_Y0 .. yaB/ybB)
    addLitQuad([SP_X1, SP_CLER_Y0, zb], [SP_X1, SP_CLER_Y0, za], [SP_X1, yaB, za], [SP_X1, ybB, zb], 0.55);
    addLitQuad([SP_X0, SP_CLER_Y0, za], [SP_X0, SP_CLER_Y0, zb], [SP_X0, ybB, zb], [SP_X0, yaB, za], 0.55);
    if (i > 0) {
      addBox(M.darkMetal, SP_X1, SP_X1 + 0.08, SP_CLER_Y0, yaB, za - 0.09, za + 0.09, { px: 1, nx: 0, py: 0, ny: 0, pz: 1, nz: 1 });
      addBox(M.darkMetal, SP_X0 - 0.08, SP_X0, SP_CLER_Y0, yaB, za - 0.09, za + 0.09, { px: 0, nx: 1, py: 0, ny: 0, pz: 1, nz: 1 });
    }
  }
  // North & South eave fascia strips closing the roof slab thickness
  addQuad(M.darkMetal, [SP_X1, SP_EAVE - SP_SLAB, SP_Z0], [SP_X0, SP_EAVE - SP_SLAB, SP_Z0], [SP_X0, SP_EAVE, SP_Z0], [SP_X1, SP_EAVE, SP_Z0]);
  addQuad(M.darkMetal, [SP_X0, SP_EAVE - SP_SLAB, SP_Z1], [SP_X1, SP_EAVE - SP_SLAB, SP_Z1], [SP_X1, SP_EAVE, SP_Z1], [SP_X0, SP_EAVE, SP_Z1]);

  // =================================================================================================================
  // 2. EAST ENTRANCE & FOYER BLOCK (u = +34.04..+72.25, w = -62.26..+13.66)
  // =================================================================================================================
  const EF_X0 = 34.04, EF_X1 = 72.25, EF_Z0 = -62.26, EF_ZMID = 5.50, EF_Z1 = 13.66;
  const EF_ROOF = 10.80, EF_PARA = 11.40;
  // Main warm sandstone brick volume (west face buried against Sports Hall & spine, omitted)
  addBox(M.sandstone, EF_X0, EF_X1, 0, EF_ROOF, EF_Z0, EF_ZMID, { px: 1, nx: 0, py: 0, ny: 0, pz: 0, nz: 1 });
  // South face of main block above south step (y = 6.20..10.80)
  addQuad(M.sandstone, [EF_X0, 6.20, EF_ZMID], [EF_X1, 6.20, EF_ZMID], [EF_X1, EF_ROOF, EF_ZMID], [EF_X0, EF_ROOF, EF_ZMID]);
  // Flat dark-grey roof deck (inset inside 0.60 m perimeter parapet so zero coplanar overlap)
  const PW = 0.60;
  addQuad(M.granite, [EF_X0, EF_ROOF, EF_Z0 + PW], [EF_X0, EF_ROOF, EF_ZMID - PW], [EF_X1 - PW, EF_ROOF, EF_ZMID - PW], [EF_X1 - PW, EF_ROOF, EF_Z0 + PW]);
  // Perimeter sandstone parapet walls (N, E, S)
  addBox(M.sandstone, EF_X0, EF_X1, EF_ROOF, EF_PARA, EF_Z0, EF_Z0 + PW, { px: 1, nx: 0, py: 1, ny: 0, pz: 1, nz: 1 });
  addBox(M.sandstone, EF_X1 - PW, EF_X1, EF_ROOF, EF_PARA, EF_Z0 + PW, EF_ZMID - PW, { px: 1, nx: 1, py: 1, ny: 0, pz: 0, nz: 0 });
  addBox(M.sandstone, 34.35, EF_X1, EF_ROOF, EF_PARA, EF_ZMID - PW, EF_ZMID, { px: 1, nx: 0, py: 1, ny: 0, pz: 1, nz: 1 });

  // South lower step of East Foyer (u = 34.04..72.25, w = 5.50..13.66, y = 0..6.20, parapet 6.60)
  addBox(M.sandstone, EF_X0, EF_X1, 0, 6.20, EF_ZMID, EF_Z1, { px: 1, nx: 0, py: 0, ny: 0, pz: 1, nz: 0 });
  addQuad(M.granite, [34.35, 6.20, EF_ZMID], [34.35, 6.20, EF_Z1 - PW], [EF_X1 - PW, 6.20, EF_Z1 - PW], [EF_X1 - PW, 6.20, EF_ZMID]);
  addBox(M.sandstone, EF_X1 - PW, EF_X1, 6.20, 6.60, EF_ZMID, EF_Z1 - PW, { px: 1, nx: 1, py: 1, ny: 0, pz: 0, nz: 0 });
  addBox(M.sandstone, 34.35, EF_X1, 6.20, 6.60, EF_Z1 - PW, EF_Z1, { px: 1, nx: 0, py: 1, ny: 0, pz: 1, nz: 1 });

  // NE Glazed Stairwell Corner Pavilion (12.20 m, matching Termy_Maltańskie_01.JPG)
  const ST_X0 = 59.5, ST_X1 = EF_X1, ST_Z0 = EF_Z0, ST_Z1 = -51.5;
  addBox(M.stoneGrey, ST_X0, ST_X1 - PW, EF_ROOF, 12.20, ST_Z0 + PW, ST_Z1, { px: 0, nx: 1, py: 1, ny: 0, pz: 1, nz: 0 });
  addBox(M.stoneGrey, ST_X0, ST_X1, EF_PARA, 12.20, ST_Z0, ST_Z0 + PW, { px: 1, nx: 1, py: 1, ny: 0, pz: 0, nz: 1 });
  addBox(M.stoneGrey, ST_X1 - PW, ST_X1, EF_PARA, 12.20, ST_Z0 + PW, ST_Z1, { px: 1, nx: 0, py: 1, ny: 0, pz: 1, nz: 0 });
  for (let fl = 0; fl < 3; fl++) {
    const wy0 = 0.8 + fl * 3.6;
    const wy1 = wy0 + 3.0;
    winPx(EF_X1 + 0.04, wy0, wy1, -61.5, -52.2, 0.65);
    winNz(EF_Z0 - 0.04, 60.2, 71.5, wy0, wy1, 0.65);
  }

  // Rooftop central skylight monitor & low HVAC plant enclosures on East Foyer flat roof (matching ortho.jpg)
  addBox(M.stoneGrey, 44.0, 63.0, EF_ROOF, 11.70, -33.0, -27.0);
  addLitQuad([44.0, 11.70, -27.0], [63.0, 11.70, -27.0], [63.0, 12.60, -30.0], [44.0, 12.60, -30.0], 0.50);
  addLitQuad([63.0, 11.70, -33.0], [44.0, 11.70, -33.0], [44.0, 12.60, -30.0], [63.0, 12.60, -30.0], 0.50);
  addTri(M.stoneGrey, [44.0, 11.70, -33.0], [44.0, 11.70, -27.0], [44.0, 12.60, -30.0]);
  addTri(M.stoneGrey, [63.0, 11.70, -27.0], [63.0, 11.70, -33.0], [63.0, 12.60, -30.0]);
  addBox(M.stoneGrey, 43.0, 61.0, EF_ROOF, 12.10, -50.0, -42.0);
  addBox(M.stoneGrey, 43.0, 61.0, EF_ROOF, 12.10, -16.0, -9.0);

  // East Facade windows (ul. Termalna front, matching 2019 photo: glazed lobby aligned to the w = -38 bridge + 2-storey windows)
  for (let i = 0; i < 6; i++) {
    const wz0 = -47.5 + i * 3.35;
    winPx(EF_X1 + 0.04, 0.3, 3.4, wz0, wz0 + 3.0, 0.70);
    winPx(EF_X1 + 0.04, 4.2, 8.8, wz0, wz0 + 3.0, 0.75);
  }
  for (const wz of [-24.0, -20.5, -17.0, -13.5, -10.0, -6.5, -3.0, 0.5, 3.8]) {
    winPx(EF_X1 + 0.04, 1.4, 3.4, wz - 1.1, wz + 1.1, 0.50);
    winPx(EF_X1 + 0.04, 5.6, 7.6, wz - 1.1, wz + 1.1, 0.50);
  }
  for (let i = 0; i < 5; i++) {
    const wx = 37.5 + i * 4.2;
    winNz(EF_Z0 - 0.04, wx, wx + 2.4, 1.4, 3.4, 0.45);
    winNz(EF_Z0 - 0.04, wx, wx + 2.4, 5.6, 7.6, 0.45);
  }
  for (let i = 0; i < 6; i++) {
    const wx = 38.0 + i * 5.2;
    winPz(EF_Z1 + 0.04, wx, wx + 3.2, 1.4, 4.4, 0.45);
  }

  // Main Entrance Pedestrian Bridge, Broad Eastern Landing, Pale Portal Gate, 16-Riser Grand Staircase & Paved Forecourt
  // Georeferenced to the GUGiK orthophoto (bridge axis w = -38.0): spans cleanly OVER the u = 83.1 service road
  // (w = 4 m -> u = 81.1..85.1) with 3.60 m clear headroom and piers outside the roadway at u = 79.0 and u = 87.5.
  const BR_X0 = EF_X1, BR_X1 = 93.00, BR_Z0 = -43.5, BR_Z1 = -32.5;
  const BR_Y0 = 3.60, BR_Y1 = 4.00, BR_RAIL = 4.95;
  addBox(M.plasterCream, BR_X0, BR_X1, BR_Y0, BR_Y1, BR_Z0, BR_Z1, { px: 0, nx: 0, py: 1, ny: 1, pz: 1, nz: 1 });
  // Low concrete bridge side parapets (N & S)
  addBox(M.stoneGrey, BR_X0, BR_X1, BR_Y1, BR_RAIL, BR_Z0, BR_Z0 + 0.35, { px: 0, nx: 0, py: 1, ny: 0, pz: 1, nz: 1 });
  addBox(M.stoneGrey, BR_X0, BR_X1, BR_Y1, BR_RAIL, BR_Z1 - 0.35, BR_Z1, { px: 0, nx: 0, py: 1, ny: 0, pz: 1, nz: 1 });
  // Four bridge support columns clear of the u = 83.1 (81.1..85.1) service road
  const bridgeCols = [[79.0, -42.8], [79.0, -33.2], [87.5, -42.8], [87.5, -33.2]];
  for (const [cx, cz] of bridgeCols) {
    // Tops are buried by the bridge slab's underside; omitting them avoids a coplanar pair at y = 3.60.
    addBox(M.darkMetal, cx - 0.25, cx + 0.25, 0, BR_Y0, cz - 0.25, cz + 0.25,
      { px: 1, nx: 1, py: 0, ny: 0, pz: 1, nz: 1 });
  }

  // Broad elevated eastern landing (u = 93.00..104.00, w = -48.5..-27.5, y = 0..4.00 m)
  const LND_X0 = BR_X1, LND_X1 = 104.00, LND_Z0 = -48.5, LND_Z1 = -27.5;
  addBox(M.sandstone, LND_X0, LND_X1, 0, BR_Y1, LND_Z0, LND_Z1, { px: 0, nx: 1, py: 0, ny: 0, pz: 1, nz: 1 });
  addQuad(M.plasterCream, [LND_X0, BR_Y1, LND_Z0], [LND_X0, BR_Y1, LND_Z1], [LND_X1, BR_Y1, LND_Z1], [LND_X1, BR_Y1, LND_Z0]);
  // Top riser face closing the 0.24 m vertical step from the first tread up to the 4.00 m landing edge
  const TOP_STEP_Y = BR_Y1 - BR_Y1 / 16.5;
  addQuad(M.plasterCream, [LND_X1, TOP_STEP_Y, LND_Z1], [LND_X1, TOP_STEP_Y, LND_Z0], [LND_X1, BR_Y1, LND_Z0], [LND_X1, BR_Y1, LND_Z1]);

  // Pale-concrete Portal Gate standing on the landing (u = 94.50..95.80, w = -43.0..-33.0, y = 4.00..9.00 m)
  // Open walk-through underneath (w = -41.9..-34.1, y = 4.00..8.00 m); plain blue band on east face for the wordmark.
  const P_X0 = 94.50, P_X1 = 95.80, P_Z0 = -43.0, P_Z1 = -33.0, P_PIER = 1.10;
  addBox(M.plasterCream, P_X0, P_X1, BR_Y1, 8.00, P_Z0, P_Z0 + P_PIER,
    { px: 1, nx: 1, py: 0, ny: 0, pz: 1, nz: 1 });
  addBox(M.plasterCream, P_X0, P_X1, BR_Y1, 8.00, P_Z1 - P_PIER, P_Z1,
    { px: 1, nx: 1, py: 0, ny: 0, pz: 1, nz: 1 });
  addBox(M.plasterCream, P_X0, P_X1, 8.00, 9.00, P_Z0, P_Z1, { px: 1, nx: 1, py: 1, ny: 1, pz: 1, nz: 1 });
  // Plain blue fascia band on east face of portal arch (proud by 0.06 m, zero coplanar overlap)
  addBox(M.glass, P_X1, P_X1 + 0.06, 8.15, 8.85, P_Z0 + 0.5, P_Z1 - 0.5, { px: 1, nx: 0, py: 1, ny: 1, pz: 1, nz: 1 });

  // Long flight of 16 shallow risers (0.25 m rise × 0.70 m tread, u = 104.00..115.20, w = -48.5..-27.5)
  const STAIR_STEPS = 16;
  const STAIR_X0 = LND_X1, STAIR_X1 = 115.20;
  const STAIR_STEP_W = (STAIR_X1 - STAIR_X0) / STAIR_STEPS; // 0.70 m tread
  for (let s = 0; s < STAIR_STEPS; s++) {
    const sx0 = STAIR_X0 + s * STAIR_STEP_W;
    const sx1 = sx0 + STAIR_STEP_W;
    const syTop = BR_Y1 - (s + 1) * (BR_Y1 / (STAIR_STEPS + 0.5));
    // The last riser's east face is buried by the forecourt's west face (the forecourt stands 0.46 m above it).
    addBox(M.plasterCream, sx0, sx1, 0, syTop, LND_Z0, LND_Z1,
      { px: s === STAIR_STEPS - 1 ? 0 : 1, nx: 0, py: 1, ny: 0, pz: 1, nz: 1 });
  }
  // Simple paved forecourt directly east of the stairs (raised to 0.46 m above park lawn, clear of u = 127.8 loop road)
  const FORE_X0 = STAIR_X1, FORE_X1 = 123.50, FORE_Z0 = -50.0, FORE_Z1 = -26.0, FORE_Y = 0.46;
  addBox(M.stoneGrey, FORE_X0, FORE_X1, 0, FORE_Y, FORE_Z0, FORE_Z1, { px: 1, nx: 1, py: 1, ny: 0, pz: 1, nz: 1 });
  // Paved approach joining the forecourt to the mapped ul. Termalna loop pavement. The park's lawn bed ends at the
  // pavement edge (city-grid.js inscribes block 612's lawn 5 m inside the block outline); these are that bed outline's
  // three local corners beside the path. The path butts against the edge exactly — no grass strip and no overlap with
  // the walk — at 0.42 m (1 cm above the 0.41 m lawn), so the park kerb keeps its 0.16 m step down to the 0.26 m walk.
  // The east end face is omitted: the bed coping's outer face closes the joint flush, so no coplanar pair. The west
  // face is omitted against the forecourt's east face.
  const PATH_Z0 = -42.0, PATH_Z1 = -38.0, PATH_FLAT_X1 = 129.2, PATH_END_Y = 0.42;
  const PATH_EDGE = [[131.762, PATH_Z0], [134.138, -40.347], [145.897, PATH_Z1]];
  addQuad(M.stoneGrey, [FORE_X1, FORE_Y, PATH_Z0], [FORE_X1, FORE_Y, PATH_Z1],
    [PATH_FLAT_X1, FORE_Y, PATH_Z1], [PATH_FLAT_X1, FORE_Y, PATH_Z0]);
  // Ramp top corners: flat A/E, pavement-edge B/C/D. Triangles wind so their normals point up, as the flat quad does.
  const A = [PATH_FLAT_X1, FORE_Y, PATH_Z0], B = [PATH_EDGE[0][0], PATH_END_Y, PATH_Z0];
  const C = [PATH_EDGE[1][0], PATH_END_Y, PATH_EDGE[1][1]], D = [PATH_EDGE[2][0], PATH_END_Y, PATH_Z1];
  const E = [PATH_FLAT_X1, FORE_Y, PATH_Z1];
  addTri(M.stoneGrey, A, C, B);
  addTri(M.stoneGrey, A, E, C);
  addTri(M.stoneGrey, C, E, D);
  addQuad(M.stoneGrey, [PATH_FLAT_X1, 0, PATH_Z0], [FORE_X1, 0, PATH_Z0],
    [FORE_X1, FORE_Y, PATH_Z0], [PATH_FLAT_X1, FORE_Y, PATH_Z0]);
  addQuad(M.stoneGrey, [PATH_EDGE[0][0], 0, PATH_Z0], [PATH_FLAT_X1, 0, PATH_Z0],
    [PATH_FLAT_X1, FORE_Y, PATH_Z0], [PATH_EDGE[0][0], PATH_END_Y, PATH_Z0]);
  addQuad(M.stoneGrey, [FORE_X1, 0, PATH_Z1], [PATH_FLAT_X1, 0, PATH_Z1],
    [PATH_FLAT_X1, FORE_Y, PATH_Z1], [FORE_X1, FORE_Y, PATH_Z1]);
  addQuad(M.stoneGrey, [PATH_FLAT_X1, 0, PATH_Z1], [PATH_EDGE[2][0], 0, PATH_Z1],
    [PATH_EDGE[2][0], PATH_END_Y, PATH_Z1], [PATH_FLAT_X1, FORE_Y, PATH_Z1]);

  // =================================================================================================================
  // 3. CONNECTING SPINE & WEST SAUNA / WELLNESS TERRACE WING
  // =================================================================================================================
  // Central connecting spine between Sports Hall and Aquapark Hall (u = -27.08..+34.04, w = -4.65..+5.50, y = 0..10.90)
  const SPINE_Z1 = 5.50, SPINE_H = 10.90;
  addQuad(M.granite, [-27.08, SPINE_H, SP_Z1], [-27.08, SPINE_H, SPINE_Z1], [EF_X0, SPINE_H, SPINE_Z1], [EF_X0, SPINE_H, SP_Z1]);

  // West Sauna / Wellness Terrace Wing (u = -64.43..-27.08, w = -4.65..+10.20)
  const WS_X0 = -64.43, WS_X1 = -27.08, WS_ZMID = 5.50, WS_Z1 = 10.20;
  const WS_H1 = 11.00, WS_P1 = 11.40, WS_H2 = 6.40, WS_P2 = 6.80;
  addBox(M.sandstone, WS_X0, WS_X1, 0, WS_H1, SP_Z1, WS_ZMID, { px: 0, nx: 1, py: 0, ny: 0, pz: 0, nz: 0 });
  addQuad(M.sandstone, [WS_X0, WS_H2, WS_ZMID], [WS_X1, WS_H2, WS_ZMID], [WS_X1, WS_H1, WS_ZMID], [WS_X0, WS_H1, WS_ZMID]);
  addQuad(M.granite, [WS_X0 + PW, WS_H1, SP_Z1], [WS_X0 + PW, WS_H1, WS_ZMID - PW], [WS_X1, WS_H1, WS_ZMID - PW], [WS_X1, WS_H1, SP_Z1]);
  addBox(M.sandstone, WS_X0, WS_X0 + PW, WS_H1, WS_P1, SP_Z1, WS_ZMID - PW, { px: 1, nx: 1, py: 1, ny: 0, pz: 0, nz: 0 });
  addBox(M.sandstone, WS_X0, WS_X1, WS_H1, WS_P1, WS_ZMID - PW, WS_ZMID, { px: 0, nx: 1, py: 1, ny: 0, pz: 1, nz: 1 });
  addBox(M.sandstone, WS_X0, WS_X1, 0, WS_H2, WS_ZMID, WS_Z1, { px: 0, nx: 1, py: 0, ny: 0, pz: 1, nz: 0 });
  addQuad(M.stoneGrey, [WS_X0 + PW, WS_H2, WS_ZMID], [WS_X0 + PW, WS_H2, WS_Z1 - PW], [WS_X1, WS_H2, WS_Z1 - PW], [WS_X1, WS_H2, WS_ZMID]);
  addBox(M.sandstone, WS_X0, WS_X0 + PW, WS_H2, WS_P2, WS_ZMID, WS_Z1 - PW, { px: 1, nx: 1, py: 1, ny: 0, pz: 0, nz: 0 });
  addBox(M.sandstone, WS_X0, WS_X1, WS_H2, WS_P2, WS_Z1 - PW, WS_Z1, { px: 0, nx: 1, py: 1, ny: 0, pz: 1, nz: 1 });
  for (let i = 0; i < 5; i++) {
    const wx = WS_X0 + 3.0 + i * 6.5;
    winPz(WS_Z1 + 0.04, wx, wx + 4.5, 1.6, 4.6, 0.45);
  }

  // =================================================================================================================
  // 4. SOUTH-CENTRAL AQUAPARK HALL (Baseny Rekreacyjne: u = -27.08..+34.35, w = +5.50..+66.15)
  // =================================================================================================================
  const AQ_X0 = -27.08, AQ_X1 = 34.35, AQ_Z0 = 5.50, AQ_Z1 = 66.15;
  const AQ_SLAB = 0.35;
  const aquaRoofY = (z) => {
    const t = Math.max(0, Math.min(1, (z - AQ_Z0) / (AQ_Z1 - AQ_Z0)));
    return 15.60 - 6.20 * t - 0.45 * Math.sin(2 * Math.PI * t);
  };
  const AQ_NORTH_TOP = aquaRoofY(AQ_Z0); // 15.60
  const AQ_SOUTH_TOP = aquaRoofY(AQ_Z1); // 9.40

  // North wall of Aquapark Hall above connecting spine (y = 10.90..15.25)
  addQuad(M.granite, [AQ_X1, SPINE_H, AQ_Z0], [AQ_X0, SPINE_H, AQ_Z0], [AQ_X0, AQ_NORTH_TOP - AQ_SLAB, AQ_Z0], [AQ_X1, AQ_NORTH_TOP - AQ_SLAB, AQ_Z0]);
  addQuad(M.darkMetal, [AQ_X1, AQ_NORTH_TOP - AQ_SLAB, AQ_Z0], [AQ_X0, AQ_NORTH_TOP - AQ_SLAB, AQ_Z0], [AQ_X0, AQ_NORTH_TOP, AQ_Z0], [AQ_X1, AQ_NORTH_TOP, AQ_Z0]);

  // Low sandstone plinth around exposed W, S, E perimeter of Aquapark Hall (y = 0..1.20)
  addQuad(M.sandstone, [AQ_X0, 0, 10.20], [AQ_X0, 0, AQ_Z1], [AQ_X0, 1.20, AQ_Z1], [AQ_X0, 1.20, 10.20]);
  addQuad(M.sandstone, [AQ_X1, 0, AQ_Z1], [AQ_X1, 0, EF_Z1], [AQ_X1, 1.20, EF_Z1], [AQ_X1, 1.20, AQ_Z1]);
  addQuad(M.sandstone, [AQ_X0, 0, AQ_Z1], [AQ_X1, 0, AQ_Z1], [AQ_X1, 1.20, AQ_Z1], [AQ_X0, 1.20, AQ_Z1]);

  // Sweeping sloped/curved Aquapark roof (12 segments, single unique M.concrete top) + panoramic E & W glass walls
  const AQ_SEG = 12;
  for (let i = 0; i < AQ_SEG; i++) {
    const za = AQ_Z0 + ((AQ_Z1 - AQ_Z0) * i) / AQ_SEG;
    const zb = AQ_Z0 + ((AQ_Z1 - AQ_Z0) * (i + 1)) / AQ_SEG;
    const yaT = aquaRoofY(za), ybT = aquaRoofY(zb);
    const yaB = yaT - AQ_SLAB, ybB = ybT - AQ_SLAB;
    // Roof top surface (single exposed top, facing +y; matte light-grey M.concrete avoids midday bloom halo)
    addQuad(M.concrete, [AQ_X0, yaT, za], [AQ_X0, ybT, zb], [AQ_X1, ybT, zb], [AQ_X1, yaT, za]);
    addQuad(M.darkMetal, [AQ_X1, ybB, zb], [AQ_X1, yaB, za], [AQ_X1, yaT, za], [AQ_X1, ybT, zb]);
    addQuad(M.darkMetal, [AQ_X0, yaB, za], [AQ_X0, ybB, zb], [AQ_X0, ybT, zb], [AQ_X0, yaT, za]);
    const wyBot = za < 10.20 ? WS_H2 : 1.20;
    // End bays stop at the corner mullions' inner faces so the panoramic glass never doubles their exposed faces.
    const zaG = i === 0 ? za + 0.10 : za;
    const zbG = i === AQ_SEG - 1 ? zb - 0.10 : zb;
    const yaG = aquaRoofY(zaG) - AQ_SLAB, ybG = aquaRoofY(zbG) - AQ_SLAB;
    addLitQuad([AQ_X0, wyBot, zaG], [AQ_X0, wyBot, zbG], [AQ_X0, ybG, zbG], [AQ_X0, yaG, zaG], 0.65);
    const eyBot = za < EF_Z1 ? 6.20 : 1.20;
    addLitQuad([AQ_X1, eyBot, zbG], [AQ_X1, eyBot, zaG], [AQ_X1, yaG, zaG], [AQ_X1, ybG, zbG], 0.65);
    if (i > 0) {
      addBox(M.darkMetal, AQ_X0 - 0.08, AQ_X0, wyBot, yaB, za - 0.09, za + 0.09, { px: 0, nx: 1, py: 0, ny: 0, pz: 1, nz: 1 });
      addBox(M.darkMetal, AQ_X1, AQ_X1 + 0.08, eyBot, yaB, za - 0.09, za + 0.09, { px: 1, nx: 0, py: 0, ny: 0, pz: 1, nz: 1 });
    }
  }
  const zStepW = AQ_Z0 + ((AQ_Z1 - AQ_Z0) * 1) / AQ_SEG;
  if (zStepW > 10.20) addQuad(M.sandstone, [AQ_X0, 1.20, 10.20], [AQ_X0, 1.20, zStepW], [AQ_X0, WS_H2, zStepW], [AQ_X0, WS_H2, 10.20]);
  const zStepE = AQ_Z0 + ((AQ_Z1 - AQ_Z0) * 2) / AQ_SEG;
  if (zStepE > EF_Z1) addQuad(M.sandstone, [AQ_X1, 1.20, zStepE], [AQ_X1, 1.20, EF_Z1], [AQ_X1, 6.20, EF_Z1], [AQ_X1, 6.20, zStepE]);

  // South Lake-Facing Panoramic Curtain Wall (w = +66.15, y = 1.20..9.05)
  // Vertical mullions are split strictly below (1.20..5.05) and above (5.25..9.05) the horizontal transom (5.05..5.25)
  // so no coplanar overlap occurs at z = 66.23 on any crossing.
  const AQ_S_NBAYS = 12;
  const aqBayW = (AQ_X1 - AQ_X0) / AQ_S_NBAYS;
  const AQ_TRANS_Y0 = 5.05, AQ_TRANS_Y1 = 5.25;
  for (let i = 0; i < AQ_S_NBAYS; i++) {
    const bx0 = AQ_X0 + i * aqBayW;
    const bx1 = bx0 + aqBayW;
    winPz(AQ_Z1, bx0 + 0.10, bx1 - 0.10, 1.20, AQ_SOUTH_TOP - AQ_SLAB, 0.70);
    if (i > 0) {
      addBox(M.darkMetal, bx0 - 0.10, bx0 + 0.10, 1.20, AQ_TRANS_Y0, AQ_Z1 - 0.04, AQ_Z1 + 0.08, { px: 1, nx: 1, py: 0, ny: 0, pz: 1, nz: 0 });
      addBox(M.darkMetal, bx0 - 0.10, bx0 + 0.10, AQ_TRANS_Y1, AQ_SOUTH_TOP - AQ_SLAB, AQ_Z1 - 0.04, AQ_Z1 + 0.08, { px: 1, nx: 1, py: 0, ny: 0, pz: 1, nz: 0 });
    }
  }
  addBox(M.darkMetal, AQ_X0, AQ_X1, AQ_TRANS_Y0, AQ_TRANS_Y1, AQ_Z1, AQ_Z1 + 0.08, { px: 1, nx: 1, py: 1, ny: 1, pz: 1, nz: 0 });
  addQuad(M.darkMetal, [AQ_X0, AQ_SOUTH_TOP - AQ_SLAB, AQ_Z1], [AQ_X1, AQ_SOUTH_TOP - AQ_SLAB, AQ_Z1], [AQ_X1, AQ_SOUTH_TOP, AQ_Z1], [AQ_X0, AQ_SOUTH_TOP, AQ_Z1]);
  addBox(M.darkMetal, AQ_X0, AQ_X0 + 0.10, 1.20, AQ_SOUTH_TOP - AQ_SLAB, AQ_Z1 - 0.10, AQ_Z1, { px: 0, nx: 1, py: 0, ny: 0, pz: 1, nz: 0 });
  addBox(M.darkMetal, AQ_X1 - 0.10, AQ_X1, 1.20, AQ_SOUTH_TOP - AQ_SLAB, AQ_Z1 - 0.10, AQ_Z1, { px: 1, nx: 0, py: 0, ny: 0, pz: 1, nz: 0 });

  // =================================================================================================================
  // 5. ORTHOPHOTO-ALIGNED OUTDOOR SLIDE COMPLEXES & EAST SPLASH BASIN
  // =================================================================================================================
  // Helper: frame basis (tangent d, right r, up u) along a 3D polyline
  const polyFrames = (pts) => pts.map((_, i) => {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const tx = next[0] - prev[0], ty = next[1] - prev[1], tz = next[2] - prev[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    const dx = tx / tl, dy = ty / tl, dz = tz / tl;
    let rx = -dz, rz = dx;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl; rz /= rl;
    const ux = -rz * dy, uy = rz * dx - rx * dz, uz = rx * dy;
    return { p: pts[i], d: [dx, dy, dz], r: [rx, 0, rz], u: [ux, uy, uz] };
  });

  // Closed slide tube with outward-wound shell and outward-wound end caps (Finding 4).
  const addClosedSlideTube = (mat, pts, radius = 0.65, sides = 6) => {
    const frames = polyFrames(pts);
    const rings = frames.map(({ p, r, u }) => {
      const ring = [];
      for (let s = 0; s < sides; s++) {
        const a = (s * Math.PI * 2) / sides;
        const ca = Math.cos(a) * radius, sa = Math.sin(a) * radius;
        ring.push([p[0] + r[0] * ca + u[0] * sa, p[1] + u[1] * sa, p[2] + r[2] * ca + u[2] * sa]);
      }
      return ring;
    });
    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      for (let s = 0; s < sides; s++) {
        const s1 = (s + 1) % sides;
        // Outward winding: (r0[s], r1[s], r1[s1], r0[s1]) points radially outward from centreline
        addQuad(mat, r0[s], r1[s], r1[s1], r0[s1]);
      }
    }
    const c0 = pts[0], c1 = pts[pts.length - 1];
    for (let s = 0; s < sides; s++) {
      const s1 = (s + 1) % sides;
      addTri(mat, c0, rings[0][s], rings[0][s1]);
      addTri(mat, c1, rings[rings.length - 1][s1], rings[rings.length - 1][s]);
    }
  };

  // Open U-profile slide chute with explicit inner and outer walls (wall thickness 0.08 m, outward-wound on both faces).
  const addOpenChute = (mat, pts, halfW = 0.75, depth = 0.55) => {
    const th = 0.08;
    // Cross-section closed loop in (r, u) coordinates (CCW around solid wall, 8 vertices):
    // outer left top -> outer left bot -> outer right bot -> outer right top -> inner right top -> inner right bot -> inner left bot -> inner left top
    const prof = [
      [-halfW - th, depth], [-halfW - th, -th], [halfW + th, -th], [halfW + th, depth],
      [halfW, depth], [halfW, 0], [-halfW, 0], [-halfW, depth]
    ];
    const frames = polyFrames(pts);
    const rings = frames.map(({ p, r, u }) => prof.map(([pr, pu]) => [
      p[0] + r[0] * pr + u[0] * pu, p[1] + u[1] * pu, p[2] + r[2] * pr + u[2] * pu
    ]));
    const M_V = prof.length;
    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      for (let s = 0; s < M_V; s++) {
        const s1 = (s + 1) % M_V;
        addQuad(mat, r0[s], r1[s], r1[s1], r0[s1]);
      }
    }
  };

  // Open-air slide pool: a closed rim ring with visible outer and inner walls, a 1 m coping and the pool-water surface
  // inside. Every face is authored once; the four rim strips meet edge-to-edge rather than as overlapping boxes, so the
  // pool passes the zero-budget doubled-face test. `yWater` sits up to 0.08 m below the coping, as a shallow outdoor
  // pool, and the pale floor 5 cm below it shows through the translucent turquoise as a visible bottom (the city lawn
  // under the basin is at 0.41 m, so the floor stays 2 cm above it and never z-fights).
  const addSplashPool = (x0, x1, z0, z1, rim = 1.0, yRim = 0.56, yWater = 0.48) => {
    const ix0 = x0 + rim, ix1 = x1 - rim, iz0 = z0 + rim, iz1 = z1 - rim;
    // outer faces
    addQuad(M.plasterCream, [x0, 0, z0], [x0, 0, z1], [x0, yRim, z1], [x0, yRim, z0]);
    addQuad(M.plasterCream, [x1, 0, z1], [x1, 0, z0], [x1, yRim, z0], [x1, yRim, z1]);
    addQuad(M.plasterCream, [x1, 0, z0], [x0, 0, z0], [x0, yRim, z0], [x1, yRim, z0]);
    addQuad(M.plasterCream, [x0, 0, z1], [x1, 0, z1], [x1, yRim, z1], [x0, yRim, z1]);
    // inner faces (towards the water)
    addQuad(M.plasterCream, [ix0, 0, iz1], [ix0, 0, iz0], [ix0, yRim, iz0], [ix0, yRim, iz1]);
    addQuad(M.plasterCream, [ix1, 0, iz0], [ix1, 0, iz1], [ix1, yRim, iz1], [ix1, yRim, iz0]);
    addQuad(M.plasterCream, [ix0, 0, iz0], [ix1, 0, iz0], [ix1, yRim, iz0], [ix0, yRim, iz0]);
    addQuad(M.plasterCream, [ix1, 0, iz1], [ix0, 0, iz1], [ix0, yRim, iz1], [ix1, yRim, iz1]);
    // coping ring
    addQuad(M.plasterCream, [x0, yRim, z0], [x0, yRim, iz0], [x1, yRim, iz0], [x1, yRim, z0]);
    addQuad(M.plasterCream, [x0, yRim, iz1], [x0, yRim, z1], [x1, yRim, z1], [x1, yRim, iz1]);
    addQuad(M.plasterCream, [x0, yRim, iz0], [x0, yRim, iz1], [ix0, yRim, iz1], [ix0, yRim, iz0]);
    addQuad(M.plasterCream, [ix1, yRim, iz0], [ix1, yRim, iz1], [x1, yRim, iz1], [x1, yRim, iz0]);
    // Pale basin floor under the translucent water; opaque and in the plasterCream batch, so it adds no draw call.
    const yFloor = Math.max(0.43, yWater - 0.05);
    addQuad(M.plasterCream, [ix0, yFloor, iz0], [ix0, yFloor, iz1], [ix1, yFloor, iz1], [ix1, yFloor, iz0]);
    addQuad(waterMat, [ix0, yWater, iz0], [ix0, yWater, iz1], [ix1, yWater, iz1], [ix1, yWater, iz0]);
  };
  const slidePosts = [];
  const addSlidePost = (px, pz, h, cap = true) => {
    addBox(M.darkMetal, px - 0.22, px + 0.22, 0, h, pz - 0.22, pz + 0.22,
      { px: 1, nx: 1, py: cap ? 1 : 0, ny: 0, pz: 1, nz: 1 });
    slidePosts.push([px, pz, h]);
  };

  // --- 5A. EAST OUTDOOR SLIDES & VISIBLE SPLASH BASIN (georeferenced to GUGiK orthophoto) ---
  // East slide pool directly south of the racing chutes (u = 39.6..61.5, w = 71.0..89.5). The west edge reaches under
  // the terracotta tube's landing so every east slide ends in water, matching the outdoor pool in the orthophoto.
  addSplashPool(39.6, 61.5, 71.0, 89.5);
  // Launch platform (u = 42.0..58.0, w = 43.0..47.0, y = 7.00..7.35 m) on 6 grounded posts
  const E_PLAT = [42.0, 58.0, 43.0, 47.0, 7.00, 7.35];
  addBox(M.stoneGrey, E_PLAT[0], E_PLAT[1], E_PLAT[4], E_PLAT[5], E_PLAT[2], E_PLAT[3], { px: 1, nx: 1, py: 1, ny: 1, pz: 1, nz: 1 });
  for (const [px, pz] of [[42.4, 43.4], [50.0, 43.4], [57.6, 43.4], [42.4, 46.6], [50.0, 46.6], [57.6, 46.6]]) {
    addSlidePost(px, pz, E_PLAT[4], false);
  }
  // Three open-profile parallel racing chutes descending into the east splash basin (w = 46.5..72.5)
  const eastBlue = [[56.5, 7.1, 46.5], [56.5, 4.7, 54.0], [56.5, 2.5, 63.0], [56.5, 0.85, 72.5]];
  const eastTurq = [[52.5, 7.1, 46.5], [52.5, 5.1, 54.0], [52.5, 2.9, 63.0], [52.5, 0.85, 72.5]];
  const eastOchre = [[48.5, 7.1, 46.5], [48.5, 5.0, 54.0], [48.5, 2.8, 63.0], [48.5, 0.85, 72.5]];
  addOpenChute(M.glass, eastBlue, 0.72, 0.55);
  addOpenChute(M.copper, eastTurq, 0.90, 0.55);
  addOpenChute(M.plasterOchre, eastOchre, 0.72, 0.55);
  for (const px of [48.5, 52.5, 56.5]) {
    addSlidePost(px, 54.0, 4.6);
    addSlidePost(px, 63.0, 2.4);
  }
  // Coiled closed-profile orange-terracotta spiral tube slide (outward-wound, u = 40.5..46.0, w = 47.0..78.0). The
  // 30 m z advance keeps each turn's curvature radius above the 0.65 m tube radius (a 23.5 m advance pinched the far
  // turn and overlapped its own shell), and the lower end falls inside the pool water.
  const eastCoil = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const a = t * Math.PI * 3.0;
    eastCoil.push([43.2 + Math.cos(a) * 2.4, 6.9 - 5.95 * t, 48.0 + 30.0 * t + Math.sin(a) * 2.1]);
  }
  addClosedSlideTube(M.tileRed, eastCoil, 0.65, 6);
  addSlidePost(43.2, 56.0, 4.2);
  addSlidePost(43.2, 65.0, 2.0);

  // --- 5B. WEST OUTDOOR LOOPING WILD RIVER & COILS (no unsupported west rectangular basin; preserves tree at (-54.13, 68.01)) ---
  const W_PLAT = [-36.0, -30.5, 19.0, 24.0, 6.80, 7.15];
  addBox(M.stoneGrey, W_PLAT[0], W_PLAT[1], W_PLAT[4], W_PLAT[5], W_PLAT[2], W_PLAT[3], { px: 1, nx: 1, py: 1, ny: 1, pz: 1, nz: 1 });
  for (const [px, pz] of [[-35.6, 19.4], [-30.9, 19.4], [-35.6, 23.6], [-30.9, 23.6]]) {
    addSlidePost(px, pz, W_PLAT[4], false);
  }
  // Multi-loop open turquoise Wild River channel (matching the tight loops in codex-ortho-overlay.png)
  const westWildRiver = [
    [-33.2, 6.8, 23.5], [-40.0, 6.2, 24.5], [-44.0, 5.7, 29.0], [-40.5, 5.2, 34.0],
    [-48.0, 4.6, 36.5], [-56.0, 4.1, 34.0], [-58.5, 3.6, 39.5], [-52.0, 3.1, 43.0],
    [-44.0, 2.6, 44.5], [-51.0, 2.1, 50.0], [-60.5, 1.6, 54.0], [-58.0, 1.2, 60.5],
    [-48.0, 0.9, 57.0], [-40.0, 0.7, 61.5], [-34.0, 0.55, 57.5]
  ];
  addOpenChute(M.copper, westWildRiver, 0.95, 0.55);
  // The outdoor Wild River ends in its own braking pool (official depth 1.40 m), the rounded blue basin in the
  // orthophoto at the last channel turn. Its low rim keeps the channel mouth clear as it enters the water.
  addSplashPool(-37.5, -28.2, 50.0, 61.0, 0.9, 0.54, 0.48);
  for (const [px, pz, ph] of [[-44.0, 29.0, 5.5], [-56.0, 34.0, 3.9], [-58.5, 39.5, 3.4], [-44.0, 44.5, 2.4], [-60.5, 54.0, 1.4]]) {
    addSlidePost(px, pz, ph);
  }
  // Upper-west coiled closed-profile terracotta & ochre slide tubes (u = -48..-31, w = 17..35)
  const westCoilRed = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const a = t * Math.PI * 2.2;
    westCoilRed.push([-37.5 + Math.cos(a) * 3.2, 6.7 - 4.8 * t, 22.0 + 13.0 * t + Math.sin(a) * 2.8]);
  }
  addClosedSlideTube(M.tileRed, westCoilRed, 0.60, 6);
  const westCoilOchre = [
    [-35.0, 6.7, 21.0], [-43.0, 5.6, 19.5], [-46.5, 4.3, 24.5], [-40.5, 3.1, 28.5], [-35.0, 1.9, 34.0]
  ];
  addClosedSlideTube(M.plasterOchre, westCoilOchre, 0.58, 6);
  addSlidePost(-46.5, 24.5, 3.8);

  // Emit one unrotated BufferGeometry mesh per material (zero inner rotations)
  for (const [mat, b] of buckets) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    obj.add(mesh);
  }

  // Fit at exact scale = 1.000 and exact origin (tSite.x, tSite.z), compensating for asymmetric entrance & east basin
  const rawBox = new THREE.Box3().setFromObject(obj);
  const bc = rawBox.getCenter(new THREE.Vector3());
  const c0 = colliders.length;
  const pushC = (minX, maxX, minZ, maxZ, maxY, minY = 0) => {
    const c = { minX, maxX, minZ, maxZ, maxY };
    if (minY > 0) c.minY = minY;
    colliders.push(c);
  };

  // Sports Hall: walls to eaves (18.30 m) + 6 stepped barrel-arch bands (18.30..21.60 m)
  // Sample half-span at band midpoint with bounded crown minimum so the 21.60 m summit is never dropped.
  pushC(SP_X0, SP_X1, SP_Z0, SP_Z1, SP_EAVE);
  const SP_BANDS = 6;
  for (let i = 0; i < SP_BANDS; i++) {
    const y0 = SP_EAVE + ((SP_TOP - SP_EAVE) * i) / SP_BANDS;
    const y1 = SP_EAVE + ((SP_TOP - SP_EAVE) * (i + 1)) / SP_BANDS;
    const ySample = y0 + (y1 - y0) * 0.55;
    const frac = Math.sqrt(Math.max(0, 1 - (ySample - SP_EAVE) / (SP_TOP - SP_EAVE)));
    const hz = Math.max(4.0, SP_HZ * frac);
    pushC(SP_X0, SP_X1, SP_ZMID - hz, SP_ZMID + hz, y1, y0);
  }

  // East Foyer Block: main mass (0..10.80 m) + 3 perimeter parapet rims (10.80..11.40 m, roof centre FREE)
  pushC(EF_X0, EF_X1, EF_Z0, EF_ZMID, EF_ROOF);
  pushC(EF_X0, EF_X1, EF_Z0, EF_Z0 + PW, EF_PARA, EF_ROOF);
  pushC(EF_X1 - PW, EF_X1, EF_Z0 + PW, EF_ZMID - PW, EF_PARA, EF_ROOF);
  pushC(EF_X0, EF_X1, EF_ZMID - PW, EF_ZMID, EF_PARA, EF_ROOF);
  pushC(ST_X0, ST_X1, ST_Z0, ST_Z1, 12.20, EF_ROOF);
  pushC(44.0, 63.0, -33.0, -27.0, 12.60, EF_ROOF);
  pushC(43.0, 61.0, -50.0, -42.0, 12.10, EF_ROOF);
  pushC(43.0, 61.0, -16.0, -9.0, 12.10, EF_ROOF);
  pushC(EF_X0, EF_X1, EF_ZMID, EF_Z1, 6.20);
  pushC(EF_X1 - PW, EF_X1, EF_ZMID, EF_Z1 - PW, 6.60, 6.20);
  pushC(34.35, EF_X1, EF_Z1 - PW, EF_Z1, 6.60, 6.20);

  // Main Entrance: elevated bridge (minY = 3.60 -> service road underneath FREE), 4 exact column OBBs, landing,
  // portal gate piers & lintel (walk-through FREE), and 8 stepped staircase collider bands (air above outer treads FREE)
  pushC(BR_X0, BR_X1, BR_Z0, BR_Z1, BR_Y1, BR_Y0);
  pushC(BR_X0, BR_X1, BR_Z0, BR_Z0 + 0.35, BR_RAIL, BR_Y1);
  pushC(BR_X0, BR_X1, BR_Z1 - 0.35, BR_Z1, BR_RAIL, BR_Y1);
  for (const [cx, cz] of bridgeCols) {
    pushC(cx - 0.25, cx + 0.25, cz - 0.25, cz + 0.25, BR_Y0);
  }
  pushC(LND_X0, LND_X1, LND_Z0, LND_Z1, BR_Y1);
  pushC(P_X0, P_X1, P_Z0, P_Z0 + P_PIER, 8.00, BR_Y1);
  pushC(P_X0, P_X1, P_Z1 - P_PIER, P_Z1, 8.00, BR_Y1);
  pushC(P_X0, P_X1, P_Z0, P_Z1, 9.00, 8.00);
  const STAIR_BANDS = 8;
  for (let b = 0; b < STAIR_BANDS; b++) {
    const sx0 = STAIR_X0 + ((STAIR_X1 - STAIR_X0) * b) / STAIR_BANDS;
    const sx1 = STAIR_X0 + ((STAIR_X1 - STAIR_X0) * (b + 1)) / STAIR_BANDS;
    // Match the height of the upper step in each 2-riser band
    const sIdx = b * 2;
    const syTop = BR_Y1 - (sIdx + 1) * (BR_Y1 / (STAIR_STEPS + 0.5));
    pushC(sx0, sx1, LND_Z0, LND_Z1, syTop);
  }

  // Connecting Spine & West Sauna Wing
  pushC(-27.08, EF_X0, SP_Z1, SPINE_Z1, SPINE_H);
  pushC(WS_X0, WS_X1, SP_Z1, WS_ZMID, WS_H1);
  pushC(WS_X0, WS_X0 + PW, SP_Z1, WS_ZMID - PW, WS_P1, WS_H1);
  pushC(WS_X0, WS_X1, WS_ZMID - PW, WS_ZMID, WS_P1, WS_H1);
  pushC(WS_X0, WS_X1, WS_ZMID, WS_Z1, WS_H2);
  pushC(WS_X0, WS_X0 + PW, WS_ZMID, WS_Z1 - PW, WS_P2, WS_H2);
  pushC(WS_X0, WS_X1, WS_Z1 - PW, WS_Z1, WS_P2, WS_H2);

  // Aquapark Hall: wall volume to south eave (9.40 m) + 8 stepped sloped-roof bands (9.40..15.60 m)
  // Sample zMax at band midpoint with bounded high-roof minimum so (4, 7, 15.2) is covered.
  pushC(AQ_X0, AQ_X1, AQ_Z0, AQ_Z1, AQ_SOUTH_TOP);
  const AQ_BANDS = 8;
  for (let i = 0; i < AQ_BANDS; i++) {
    const y0 = AQ_SOUTH_TOP + ((AQ_NORTH_TOP - AQ_SOUTH_TOP) * i) / AQ_BANDS;
    const y1 = AQ_SOUTH_TOP + ((AQ_NORTH_TOP - AQ_SOUTH_TOP) * (i + 1)) / AQ_BANDS;
    const ySample = y0 + (y1 - y0) * 0.55;
    let zMax = AQ_Z0 + 3.0;
    for (let k = 1; k <= 60; k++) {
      const zk = AQ_Z0 + ((AQ_Z1 - AQ_Z0) * k) / 60;
      if (aquaRoofY(zk) >= ySample) zMax = zk;
    }
    pushC(AQ_X0, AQ_X1, AQ_Z0, zMax, y1, y0);
  }

  // Slide launch decks, every grounded support column, narrow segmented chute envelopes & east splash basin
  pushC(E_PLAT[0], E_PLAT[1], E_PLAT[2], E_PLAT[3], E_PLAT[5], E_PLAT[4]);
  pushC(W_PLAT[0], W_PLAT[1], W_PLAT[2], W_PLAT[3], W_PLAT[5], W_PLAT[4]);
  for (const [px, pz, ph] of slidePosts) {
    pushC(px - 0.22, px + 0.22, pz - 0.22, pz + 0.22, ph);
  }
  const pushChuteSegments = (pts, halfW, halfH) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const x0 = Math.min(a[0], b[0]) - halfW, x1 = Math.max(a[0], b[0]) + halfW;
      const z0 = Math.min(a[2], b[2]) - halfW, z1 = Math.max(a[2], b[2]) + halfW;
      const y0 = Math.max(0, Math.min(a[1], b[1]) - halfH);
      const y1 = Math.max(a[1], b[1]) + halfH;
      pushC(x0, x1, z0, z1, y1, y0);
    }
  };
  pushChuteSegments(eastBlue, 0.80, 0.55);
  pushChuteSegments(eastTurq, 0.95, 0.55);
  pushChuteSegments(eastOchre, 0.80, 0.55);
  pushChuteSegments(eastCoil, 0.70, 0.65);
  pushChuteSegments(westWildRiver, 1.00, 0.55);
  pushChuteSegments(westCoilRed, 0.65, 0.60);
  pushChuteSegments(westCoilOchre, 0.62, 0.58);
  // East and west outdoor slide pools (rims block the player; the water is inside the same footprint)
  pushC(39.6, 61.5, 71.0, 89.5, 0.56);
  pushC(-37.5, -28.2, 50.0, 61.0, 0.54);

  group.add(obj);
  fitToSite([obj], tSite, colliders, c0, { height: SP_TOP, horizontal: 1, offset: [bc.x, bc.z] });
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
