import * as THREE from 'three/webgpu';
import { fitToSite, addMesh, box, cylinder, lathe, pitchedRoof, profileSlab, collider, site } from './landmark-kit.js';
import { GOAT_SHOW, goatShowPhases, goatShowTime } from './city-clock.js';

// js/landmarks-rynek.js
// Stary Rynek's central block: the Ratusz with its loggia, attic and tower (and the koziołki, the noon goats), the
// Domki Budnicze arcaded row south of it, and the Wieża Wójtowska house. The kamienice round the square are not built
// from buildArcadedHouseRow: they are buildings.js rynekHouses (batched facade boxes with roofs.js gables and their
// stepped / volute screens).

// -------------------------------------------------------------------------------------------------------------------
// Shared bits
// -------------------------------------------------------------------------------------------------------------------

// The face of one arcade bay as a single inverted-U outline (no holes, so profileSlab can extrude it): a w-wide bay
// from y0 to y1 with a round arch of the bay's clear width (w - pier) springing at springY
function archBayOutline(w, pier, y0, y1, springY, segments = 8) {
  const hw = w / 2;
  const r = (w - pier) / 2;
  const pts = [[-hw, y0], [-hw, y1], [hw, y1], [hw, y0], [r, y0], [r, springY]];
  for (let i = 1; i < segments; i++) {
    const a = (i / segments) * Math.PI;
    pts.push([Math.cos(a) * r, springY + Math.sin(a) * r]);
  }
  pts.push([-r, springY], [-r, y0]);
  return pts;
}

// A round-headed panel outline, w wide and h tall: blind niches
function roundArchOutline(w, h, segments = 8) {
  const r = w / 2;
  const pts = [[-r, 0], [r, 0]];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI;
    pts.push([Math.cos(a) * r, h - r + Math.sin(a) * r]);
  }
  return pts;
}

// An equilateral pointed (Gothic) arch panel outline, w wide and h tall: each side is an arc of radius w centred on
// the opposite springer, so the apex stands 0.866 w over the springing line
function pointedArchOutline(w, h, segments = 5) {
  const hw = w / 2;
  const spring = h - 0.866 * w;
  const pts = [[-hw, 0], [hw, 0]];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * (Math.PI / 3);
    pts.push([-hw + Math.cos(a) * w, spring + Math.sin(a) * w]);
  }
  for (let i = segments - 1; i >= 0; i--) {
    const a = (i / segments) * (Math.PI / 3);
    pts.push([hw - Math.cos(a) * w, spring + Math.sin(a) * w]);
  }
  return pts;
}

// A disc (clock face, medallion) of radius r and thickness t facing ±x ('x') or ±z ('z'), centred at (x, y, z)
function disc(parent, r, t, material, x, y, z, axis = 'x', segments = 16) {
  const m = addMesh(parent, new THREE.CylinderGeometry(r, r, t, segments), material, x, y, z);
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  else m.rotation.x = Math.PI / 2;
  return m;
}

// -------------------------------------------------------------------------------------------------------------------
// Arcaded house row (Domki Budnicze). The row runs along local z from
// z0, the fronts face +x: every house is `depth` deep (x -depth/2..depth/2), has a ground-floor arcade (podcienie)
// `arcadeDepth` deep under its upper floors, `storeys` floors in all and a gable to the front under a pitched roof
// with its ridge across the row (the saw-tooth Rynek skyline). `houses`: [{ width, storeys, wall, windows }], wall a
// plain plaster material (pastels), windows 1 or 2 per floor. Returns the top height and the row's length.
// -------------------------------------------------------------------------------------------------------------------
function buildArcadedHouseRow(parent, M, {
  houses,
  depth = 8,
  z0 = 0,
  groundHeight = 3.4,
  storeyHeight = 2.8,
  arcadeDepth = 2.4,
  gableHeight = 2.6,
  roof = M.tileRed,
  trim = M.plasterWhite
}) {
  const fx = depth / 2;
  let z = z0;
  let top = 0;
  for (const h of houses) {
    const w = h.width;
    const zc = z + w / 2;
    const eave = groundHeight + (h.storeys - 1) * storeyHeight;
    const wall = h.wall;
    // Shop/back rooms behind the arcade, and the upper floors over it
    box(parent, depth - arcadeDepth, groundHeight, w, wall, -arcadeDepth / 2, 0, zc);
    box(parent, depth, eave - groundHeight, w, wall, 0, groundHeight, zc);
    // Arcade front: one round arch per house between half piers, a string course over it
    const arch = archBayOutline(w, 0.7, 0, groundHeight, groundHeight - 0.35 - (w - 0.7) / 2);
    profileSlab(parent, arch, 0.5, wall, fx - 0.25, 0, zc, Math.PI / 2);
    box(parent, 0.2, 0.18, w, trim, fx + 0.05, groundHeight, zc);
    // A glazed door and shop window at the back of the arcade
    box(parent, 0.06, 2.4, Math.min(w - 1.2, 2.6), M.glass, fx - arcadeDepth + 0.02, 0.2, zc);
    // Windows: 1 or 2 per floor on both long faces, with a sill band per floor
    const nWin = h.windows || (w > 4.6 ? 2 : 1);
    for (let s = 1; s < h.storeys; s++) {
      const y = groundHeight + (s - 1) * storeyHeight + 0.7;
      for (let k = 0; k < nWin; k++) {
        const wz = zc + (nWin === 1 ? 0 : (k - 0.5) * w * 0.45);
        box(parent, 0.06, 1.5, 0.9, M.glass, fx + 0.02, y, wz);
        box(parent, 0.06, 1.5, 0.9, M.glass, -fx - 0.02, y, wz);
        box(parent, 0.14, 0.1, 1.15, trim, fx + 0.05, y - 0.1, wz);
      }
    }
    // Gable roof tucked inside the front/back gable parapets (parapets rise 3 cm above the roof slope so neither
    // the roof ends nor the slopes share a plane with the plaster walls), each with an attic window and white coping
    const gh = gableHeight * Math.min(1, w / 4.4);
    pitchedRoof(parent, depth - 0.48, w, gh - 0.03, roof, 0, eave, zc, { ridge: 'x' });
    const gable = [[-w / 2, 0], [-w / 2, 0.03], [0, gh], [w / 2, 0.03], [w / 2, 0]];
    profileSlab(parent, gable, 0.3, wall, fx - 0.1, eave, zc, Math.PI / 2);
    profileSlab(parent, gable, 0.3, wall, -fx + 0.1, eave, zc, Math.PI / 2);
    box(parent, 0.06, 0.9, 0.6, M.glass, fx + 0.06, eave + 0.3, zc);
    box(parent, 0.3, 0.16, w, trim, fx + 0.08, eave - 0.16, zc);
    top = Math.max(top, eave + gh);
    z += w;
  }
  return { top, length: z - z0 };
}

// -------------------------------------------------------------------------------------------------------------------
// Koziołki: two goats come out above the Ratusz clock at noon and butt heads 12 times. The show's timetable (when it
// starts and repeats, and how long each stage takes) is city-clock.js GOAT_SHOW, shared with the audio's knocks.
// -------------------------------------------------------------------------------------------------------------------
// Goat pivot positions (Ratusz local metres): u in the wall → on the ledge; w ± apart while facing each other
const GOAT_U_IN = 17.4;
const GOAT_U_OUT = 18.55;
const GOAT_W_REST = 0.85;
const GOAT_W_HIT = 0.64; // head tips touch at w = 0
const GOAT_W_BACK = 0.95;
const GOAT_REAR = 0.32; // rad, how far a goat rears up on its hind legs before the lunge

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// A goat about 1 m long and 0.75 m tall facing local +x; the returned `rear` group pivots at the hind feet so the goat
// can rear up (rotation.z) before butting
function buildGoat(M) {
  const goat = new THREE.Group();
  const rear = new THREE.Group();
  rear.position.x = -0.3;
  goat.add(rear);
  const coat = M.plasterWhite;
  box(rear, 0.1, 0.36, 0.26, coat, 0.06, 0, 0); // hind legs
  box(rear, 0.1, 0.36, 0.26, coat, 0.54, 0, 0); // forelegs
  box(rear, 0.7, 0.32, 0.32, coat, 0.3, 0.34, 0); // body
  box(rear, 0.18, 0.26, 0.16, coat, 0.66, 0.5, 0); // neck
  box(rear, 0.26, 0.2, 0.2, coat, 0.82, 0.62, 0); // head
  box(rear, 0.06, 0.14, 0.08, M.stoneGrey, 0.9, 0.5, 0); // beard
  for (const s of [-1, 1]) {
    const horn = addMesh(rear, new THREE.ConeGeometry(0.045, 0.3, 6), M.bronze, 0.74, 0.88, s * 0.06);
    horn.rotation.z = 0.7; // swept back over the neck
  }
  return { goat, rear };
}

// -------------------------------------------------------------------------------------------------------------------
// Ratusz. Measures: OSM way 30611684 (35.9 × 20.8 m; local x = u faces ≈ east, z = w ≈ south). Main block
// u -17.2..12.7 × w ±9, the loggia front u 12.7..18 × w ±10.4, pilaster risalits at u -6..-2 and 1..4.4 on both
// long sides (centred on the tower, which rises over the middle of the block), a stair bay at the NW corner.
// Heights: tower 61 m with the eagle (poznan-plan §9.1; pl.wikipedia "Ratusz w Poznaniu": the 1783 copper eagle is
// 1.8 m tall with a 2 m span), walls 16 m over three storeys, the attic to ≈ 24.5 m (photos: about half the loggia's
// height).
// -------------------------------------------------------------------------------------------------------------------
const RATUSZ = {
  wallTop: 16,
  atticTop: 24.5,
  front: 18, // loggia / attic face (u)
  frontHalf: 10.4,
  towerU: -0.6,
  towerHalf: 3.6,
  levels: [[0, 5.6], [5.6, 11], [11, 16]] // loggia storeys [y0, y1]
};

function buildRatusz({ group, dynamic, colliders, M }) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const R = RATUSZ;
  const wallTop = R.wallTop;

  // --- Main block, stair bay and risalits
  box(obj, 29.9, wallTop, 18, M.plasterCream, -2.25, 0, 0);
  box(obj, 2.2, wallTop + 0.6, 2.6, M.plasterCream, -16.9, 0, -8.4);
  for (const [u0, u1, side] of [[-5, -2.2, -1], [0.8, 4.1, -1], [-6.2, -3, 1], [1.1, 4.4, 1]]) {
    box(obj, u1 - u0, wallTop + 0.4, 1.4, M.plasterCream, (u0 + u1) / 2, 0, side * 9.65);
  }
  // Plinth and the crowning cornice; painted ochre bands between the storeys
  box(obj, 30.3, 0.9, 18.4, M.sandstone, -2.25, 0, 0);
  // ends 5 cm inside the loggia back wall (x 12.7) so its top never shares an open plane with the wall's top
  box(obj, 30.25, 0.5, 18.6, M.plasterWhite, -2.375, wallTop - 0.5, 0);
  for (const y of [5.4, 10.8]) box(obj, 30.1, 0.35, 18.2, M.plasterOchre, -2.25, y, 0);
  // Windows on the long sides (skipping the risalits) and the west end, three storeys
  const sideU = [-15, -11.8, -8.6, -0.7, 6.6, 9.6];
  for (const [y, h] of [[1.6, 2.6], [6.6, 3], [11.8, 2.8]]) {
    for (const u of sideU) {
      for (const s of [-1, 1]) box(obj, 1.4, h, 0.06, M.glass, u, y, s * 9.03);
    }
    for (const w of [-5.5, -1.8, 1.8, 5.5]) box(obj, 0.06, h, 1.4, M.glass, -17.23, y, w);
  }
  // Hipped roof (bluish slate) over the main block, its east end hidden behind the attic
  pitchedRoof(obj, 30.4, 18.4, 8, M.slate, -2.25, wallTop, 0, { ridge: 'x', hip: 0.55 });

  // --- East loggia: back wall with doors and windows, floors, three storeys of five arcades with balustrades
  const fh = R.frontHalf;
  // The back wall and the side walls stand 5 cm inside the pier slabs' end planes (w = ±fh), and the side walls stop
  // on the slabs' back face (u = front - 0.5) and on the back wall, so no two faces are coplanar
  box(obj, 0.6, wallTop, 2 * fh - 0.1, M.plasterCream, 13.0, 0, 0);
  box(obj, R.front - 0.5 - 13.3, wallTop, 0.6, M.plasterCream, (R.front - 0.5 + 13.3) / 2, 0, -fh + 0.35);
  box(obj, R.front - 0.5 - 13.3, wallTop, 0.6, M.plasterCream, (R.front - 0.5 + 13.3) / 2, 0, fh - 0.35);
  const bays = 5;
  const bw = (2 * fh) / bays;
  for (const [y0, y1] of R.levels) {
    const spring = y1 - 0.6 - (bw - 0.8) / 2;
    for (let i = 0; i < bays; i++) {
      const w = -fh + bw * (i + 0.5);
      profileSlab(obj, archBayOutline(bw, 0.8, y0, y1, spring), 0.5, M.plasterWhite, R.front - 0.25, 0, w, Math.PI / 2);
      box(obj, 0.06, Math.min(2.6, y1 - y0 - 2.2), 1.3, M.glass, 13.32, y0 + 0.6, w); // door / window in the back wall
      if (y0 > 0) box(obj, 0.25, 1.0, bw - 0.8, M.plasterWhite, R.front - 0.3, y0, w); // balustrade
    }
    // floor: its top 5 cm above the pier-slab joint and its edge 5 cm behind the slabs' front plane
    if (y0 > 0) box(obj, R.front - 0.05 - 13.3, 0.35, 2 * fh - 1.2, M.stoneGrey, (R.front - 0.05 + 13.3) / 2, y0 - 0.3, 0);
    // painted frieze (medallions on ochre) over each level
    box(obj, 0.12, 0.55, 2 * fh - 0.1, M.plasterOchre, R.front + 0.02, y1 - 0.6, 0); // ends 5 cm under the pier-slab joint
    for (let i = 0; i <= bays; i++) disc(obj, 0.26, 0.1, M.gold, R.front + 0.1, y1 - 0.3, -fh + bw * i, 'x', 10);
  }
  box(obj, 0.8, 0.5, 2 * fh + 0.4, M.plasterWhite, R.front - 0.2, wallTop - 0.1, 0); // cornice under the attic

  // --- Attic: a tall decorated screen wall over the loggia hiding the roof, with blind niches (the painted kings),
  // the clock and the goats' doors on the axis, and three turrets (the middle one taller)
  const atticH = R.atticTop - wallTop;
  box(obj, 0.55, atticH, 2 * fh - 0.1, M.plasterWhite, R.front - 0.275, wallTop, 0); // inside the cornice's back face and the returns' ends
  box(obj, 5.15, atticH, 0.5, M.plasterWhite, R.front - 2.625, wallTop, -fh + 0.25); // short returns on the sides, 5 cm behind the screen's front
  box(obj, 5.15, atticH, 0.5, M.plasterWhite, R.front - 2.625, wallTop, fh - 0.25);
  for (const w of [-8.4, -6.2, -4.0, 4.0, 6.2, 8.4]) {
    // rows of blind round-headed niches with the painted Jagiellonians (ochre)
    profileSlab(obj, roundArchOutline(1.5, 4.2), 0.1, M.plasterOchre, R.front + 0.02, wallTop + 1.4, w, Math.PI / 2);
    box(obj, 0.2, atticH - 0.55, 0.3, M.plasterCream, R.front + 0.05, wallTop + 0.2, w + 1.1); // pilasters, up to the coping's underside
  }
  box(obj, 0.9, 0.4, 2 * fh + 0.4, M.plasterWhite, R.front - 0.3, R.atticTop - 0.35, 0); // coping, 5 cm over the screen's top
  // Clock on the axis, the goats' ledge and dark niche above it
  disc(obj, 1.25, 0.15, M.plasterWhite, R.front + 0.08, 19.6, 0, 'x', 20);
  disc(obj, 1.42, 0.1, M.gold, R.front + 0.04, 19.6, 0, 'x', 20);
  box(obj, 0.06, 0.65, 0.12, M.darkMetal, R.front + 0.17, 19.6, 0); // both hands at twelve
  box(obj, 0.06, 0.9, 0.08, M.darkMetal, R.front + 0.23, 19.6, 0); // the minute hand in front of the hour hand
  box(obj, 1.05, 0.16, 3.8, M.plasterWhite, R.front + 0.52, 21.85, 0); // ledge
  box(obj, 0.04, 1.45, 2.7, M.darkMetal, R.front + 0.02, 22.0, 0); // the niche behind the doors
  // Turrets: corner ones 1.6 m square to 27.5 m, the middle one 2.6 m to 30 m, each with a slate helmet and a gold
  // finial
  for (const [w, s, h] of [[-fh + 0.8, 1.6, 3.0], [0, 2.6, 4.0], [fh - 0.8, 1.6, 3.0]]) {
    const y = R.atticTop;
    box(obj, s, h - 0.05, s, M.plasterWhite, R.front - s / 2, y, w); // top 5 cm inside the cap
    box(obj, s + 0.3, 0.3, s + 0.3, M.plasterCream, R.front - s / 2, y + h - 0.3, w);
    const helmet = [[s * 0.62, 0], [s * 0.55, s * 0.5], [s * 0.25, s * 1.0], [0.08, s * 1.4], [0, s * 1.45]];
    lathe(obj, helmet, 8, M.slate, R.front - s / 2, y + h, w);
    cylinder(obj, 0.04, 0.04, 0.6, 4, M.gold, R.front - s / 2, y + h + s * 1.4, w);
  }

  // --- Tower (classicist, 1781–84, Solari): a square shaft rising through the roof with clocks on all four faces, an
  // octagonal belfry with a gallery, a bell helmet, an open lantern, a small dome, the spire and the crowned eagle
  const tu = R.towerU;
  const ts = R.towerHalf * 2;
  box(obj, ts, 36 - wallTop + 2, ts, M.plasterCream, tu, wallTop - 2, 0);
  for (const [du, dw] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    const p = R.towerHalf - 0.2;
    box(obj, 0.7, 36 - wallTop - 1, 0.7, M.plasterWhite, tu + du * p, wallTop + 1, dw * p); // corner pilasters
  }
  box(obj, ts + 0.8, 0.7, ts + 0.8, M.plasterWhite, tu, 35.5, 0); // cornice
  for (const [axis, du, dw] of [['x', 1, 0], ['x', -1, 0], ['z', 0, 1], ['z', 0, -1]]) {
    const ox = tu + du * (R.towerHalf + 0.05);
    const oz = dw * (R.towerHalf + 0.05);
    disc(obj, 1.5, 0.2, M.plasterWhite, ox, 32, oz, axis, 20);
    disc(obj, 1.7, 0.12, M.gold, ox - du * 0.04, 32, oz - dw * 0.04, axis, 20);
    // tall belfry openings below the clock
    if (axis === 'x') box(obj, 0.06, 4.2, 1.6, M.glass, ox, 25.5, 0);
    else box(obj, 1.6, 4.2, 0.06, M.glass, tu, 25.5, oz);
  }
  cylinder(obj, 3.3, 3.3, 6, 8, M.plasterCream, tu, 36.2, 0); // belfry
  cylinder(obj, 3.9, 3.9, 0.3, 8, M.plasterWhite, tu, 36.2, 0); // gallery floor
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    box(obj, 0.12, 0.9, 2.9, M.plasterWhite, tu + Math.cos(a) * 3.55, 36.5, Math.sin(a) * 3.55, -a); // balustrade
    box(obj, 0.06, 3.4, 1.2, M.glass, tu + Math.cos(a) * 3.07, 37.6, Math.sin(a) * 3.07, -a);
  }
  cylinder(obj, 3.6, 3.6, 0.5, 8, M.plasterWhite, tu, 42.0, 0); // cornice
  lathe(obj, [[3.5, 0], [3.4, 0.6], [3.0, 1.7], [2.2, 2.9], [1.5, 3.7], [1.3, 4.3]], 16, M.slate, tu, 42.5, 0);
  cylinder(obj, 1.3, 1.3, 3.4, 8, M.plasterCream, tu, 46.8, 0); // lantern
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    box(obj, 0.05, 2.2, 0.6, M.glass, tu + Math.cos(a) * 1.25, 47.3, Math.sin(a) * 1.25, -a);
  }
  cylinder(obj, 1.6, 1.6, 0.3, 8, M.plasterWhite, tu, 50.2, 0);
  lathe(obj, [[1.55, 0], [1.4, 0.8], [0.9, 1.6], [0.4, 2.2], [0.22, 2.6]], 12, M.slate, tu, 50.5, 0);
  cylinder(obj, 0.06, 0.22, 5.5, 6, M.darkMetal, tu, 53.1, 0); // spire
  addMesh(obj, new THREE.SphereGeometry(0.4, 10, 8), M.gold, tu, 56.0, 0);
  cylinder(obj, 0.3, 0.12, 0.5, 6, M.gold, tu, 58.6, 0); // the eagle's perch
  // Eagle (white, crowned) facing east over the Rynek: body, head, spread wings raised in a V, tail
  const ey = 59.1;
  lathe(obj, [[0.05, 0], [0.32, 0.25], [0.38, 0.7], [0.3, 1.1], [0.14, 1.3]], 8, M.plasterWhite, tu, ey, 0);
  addMesh(obj, new THREE.SphereGeometry(0.2, 8, 6), M.plasterWhite, tu + 0.08, ey + 1.45, 0);
  for (const s of [-1, 1]) {
    const wing = box(obj, 0.08, 0.7, 1.05, M.plasterWhite, tu + s * 0.03, ey + 0.55, s * 0.55); // staggered so the pair never share a face
    wing.rotation.x = -s * 0.5;
  }
  box(obj, 0.25, 0.35, 0.4, M.plasterWhite, tu - 0.15, ey - 0.15, 0); // tail
  cylinder(obj, 0.17, 0.14, 0.22, 8, M.gold, tu + 0.08, ey + 1.62, 0); // crown -> the top at ≈ 61 m with the eagle

  group.add(obj);

  // --- Koziołki (dynamic): two doors and two goats above the clock. They are fitted with the Ratusz (same fitToSite
  // call), then animated in their parents' local frame.
  const anim = new THREE.Group();
  const doors = [];
  for (const s of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(R.front + 0.06, 21.98, s * 1.35);
    box(hinge, 0.08, 1.4, 1.3, M.wood, 0, 0, -s * 0.65);
    anim.add(hinge);
    doors.push(hinge);
  }
  const goats = [];
  for (const s of [-1, 1]) {
    const g = buildGoat(M);
    g.side = s;
    g.goat.position.set(GOAT_U_IN, 22.01, s * GOAT_W_REST);
    g.goat.visible = false;
    anim.add(g.goat);
    goats.push(g);
  }
  dynamic.add(anim);

  // Colliders: the main block with its risalits, the stair bay and the loggia's side walls and back wall (its
  // ground-floor arcade stays walkable)
  collider(colliders, -17.2, 12.7, -9, 9, wallTop);
  collider(colliders, -6.2, 4.4, -10.4, 10.4, wallTop);
  collider(colliders, -18, -15.8, -9.7, -7.1, wallTop);
  collider(colliders, 12.7, R.front, -fh, -fh + 0.6, wallTop);
  collider(colliders, 12.7, R.front, fh - 0.6, fh, wallTop);
  // offset: the model's box runs u -18..19 (the goats' ledge), so its centre sits 0.5 m east of the local origin
  fitToSite([obj, anim], site('Ratusz'), colliders, c0, { height: 61, offset: [0.5, 0] });

  return createGoatShow(doors, goats);
}

// The noon show's per-frame driver: sets the doors' and goats' local transforms from the time into the current show;
// no allocation per frame
function createGoatShow(doors, goats) {
  const S = GOAT_SHOW;
  const phases = goatShowPhases();
  const tOpen = phases.open;
  const tOut = phases.out;
  const tTurn = phases.turn;
  const tButts = phases.butts;
  const tTurnBack = phases.turnBack;
  const tIn = phases.slideIn;
  const tClose = phases.close;
  const show = { midday: false, start: 0 };
  let idle = false;

  const pose = (door, slide, turn, wOff, rear, visible) => {
    // the doors hinge at their outer edges and swing out over the ledge
    for (let i = 0; i < 2; i++) doors[i].rotation.y = (doors[i].position.z < 0 ? 1 : -1) * door * Math.PI / 2;
    for (let i = 0; i < goats.length; i++) {
      const g = goats[i];
      g.goat.visible = visible;
      g.goat.position.x = GOAT_U_IN + (GOAT_U_OUT - GOAT_U_IN) * slide;
      g.goat.position.z = g.side * wOff;
      g.goat.rotation.y = g.side * turn * Math.PI / 2; // -1 side turns to face +w, +1 to face -w
      g.rear.rotation.z = rear;
    }
  };

  return (dt, elapsed, presetId) => {
    const t = goatShowTime(show, elapsed, presetId);
    if (t < 0 || t >= tClose) {
      if (!idle) pose(0, 0, 0, GOAT_W_REST, 0, false);
      idle = true;
      return;
    }
    idle = false;
    if (t < tOpen) pose(smooth(t / tOpen), 0, 0, GOAT_W_REST, 0, false);
    else if (t < tOut) pose(1, smooth((t - tOpen) / S.slideOut), 0, GOAT_W_REST, 0, true);
    else if (t < tTurn) pose(1, 1, smooth((t - tOut) / S.turnIn), GOAT_W_REST, 0, true);
    else if (t < tButts) {
      const p = ((t - tTurn) % S.buttPeriod) / S.buttPeriod;
      // ease into the first rear-up from the resting distance; afterwards rear back (70 %) and lunge (30 %)
      const back = p < 0.7 ? smooth(p / 0.7) : 1 - (p - 0.7) / 0.3;
      const near = t - tTurn < S.buttPeriod * 0.7 ? GOAT_W_REST : GOAT_W_HIT;
      const w = near + (GOAT_W_BACK - near) * back;
      pose(1, 1, 1, w, GOAT_REAR * back, true);
    } else if (t < tTurnBack) pose(1, 1, 1 - smooth((t - tButts) / S.turnOut), GOAT_W_REST, 0, true);
    else if (t < tIn) pose(1, 1 - smooth((t - tTurnBack) / S.slideIn), 0, GOAT_W_REST, 0, true);
    else pose(1 - smooth((t - tIn) / S.doorsClose), 0, 0, GOAT_W_REST, 0, false);
  };
}

// -------------------------------------------------------------------------------------------------------------------
// Domki Budnicze: OSM site 8.1 × 52.7 m along w (≈ south) just south of the Ratusz, arcades facing east (+u, the
// Ratusz loggia side). pl.wikipedia "Domki budnicze w Poznaniu": narrow three- or four-storey houses with one- or
// two-window fronts and painted façades (Bednarowicz, 1953–61), rebuilt with arcades after 1945. Eleven houses here.
// -------------------------------------------------------------------------------------------------------------------
function buildDomkiBudnicze({ group, colliders, M }, pastels) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const [mint, sky, lilac] = pastels;
  const walls = [
    M.plasterPink, mint, M.plasterOchre, sky, M.plasterCream, lilac,
    M.plasterPink, M.plasterWhite, mint, M.plasterOchre, sky
  ];
  const widths = [5.0, 4.0, 4.6, 4.2, 5.2, 4.0, 4.8, 4.4, 4.6, 5.0, 5.4];
  const storeys = [4, 3, 4, 3, 4, 4, 3, 4, 3, 4, 4];
  const houses = widths.map((width, i) => ({ width, storeys: storeys[i], wall: walls[i] }));
  const length = widths.reduce((a, b) => a + b, 0);
  const depth = 7.6;
  const { top } = buildArcadedHouseRow(obj, M, { houses, depth, z0: -length / 2 });
  group.add(obj);
  // The rooms behind the arcade (the arcade itself stays walkable)
  collider(colliders, -depth / 2, depth / 2 - 2.4, -length / 2, length / 2, 9);
  fitToSite([obj], site('Domki Budnicze'), colliders, c0, { height: top });
}

// -------------------------------------------------------------------------------------------------------------------
// Wieża Wójtowska (Stary Rynek 48): the stump of the Gothic brick bailiff's tower (late 13th century) built into a
// kamienica. Modelled modestly: a three-storey plastered house (12 m eaves, OSM 3 levels) and at its west end the
// brick tower with blind pointed-arch niches, slit windows and a steep tiled pyramid, rising a few metres over the
// house ridge. OSM site 23.6 × 7.7 m, local x = u ≈ east.
// -------------------------------------------------------------------------------------------------------------------
function buildWiezaWojtowska({ group, colliders, M }) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const d = 7.6;
  // House: u -4.2..11.7
  box(obj, 15.9, 12, d, M.facade.plasterOchre, 3.75, 0, 0);
  box(obj, 16.1, 0.35, d + 0.3, M.plasterWhite, 3.75, 11.8, 0);
  pitchedRoof(obj, 16.1, d + 0.4, 3.8, M.tileRed, 3.75, 12.1, 0, { ridge: 'x' });
  // Tower: u -11.8..-4.2, brick to 16 m with a corbelled top
  const tc = -8;
  const tw = 7.6;
  box(obj, tw, 16, d, M.brick, tc, 0, 0);
  box(obj, tw + 0.4, 0.5, d + 0.4, M.clinker, tc, 15.5, 0);
  for (const s of [-1, 1]) {
    for (const du of [-2, 0, 2]) {
      profileSlab(obj, pointedArchOutline(1.4, 5.0), 0.12, M.clinker, tc + du, 9.3, s * (d / 2 + 0.03));
      box(obj, 0.35, 1.4, 0.06, M.glass, tc + du, 12.0, s * (d / 2 + 0.1));
    }
    profileSlab(obj, pointedArchOutline(2.2, 3.6), 0.12, M.clinker, tc, 0, s * (d / 2 + 0.03)); // portal
    box(obj, 1.6, 2.6, 0.06, M.wood, tc, 0, s * (d / 2 + 0.1));
  }
  for (const du of [-2, 2]) box(obj, 0.06, 1.4, 0.35, M.glass, tc - tw / 2 - 0.03, 12.0, du); // west slits
  pitchedRoof(obj, tw + 0.5, d + 0.5, 4.5, M.tileRed, tc, 16, 0, { ridge: 'x', hip: 1 });
  group.add(obj);
  collider(colliders, -11.8, 11.7, -d / 2, d / 2, 12);
  fitToSite([obj], site('Wieża Wójtowska'), colliders, c0, { height: 20.5 });
}

// -------------------------------------------------------------------------------------------------------------------
// Merged-part helpers (same convention as landmarks-historic.js): boxes, convex polygons and frustum rings gathered
// per material into one BufferGeometry per building/material, so detailed facades add zero draw calls after batching.
// Modelled window panes use M.glassLit with a unique seed in uv.x and lit share in uv.y.
// -------------------------------------------------------------------------------------------------------------------
const PX = 1, NX = 2, PY = 4, NY = 8, PZ = 16, NZ = 32;
const SIDES = PX | NX | PZ | NZ;
const BOX_FACES = [
  [PX, [1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
  [NX, [-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
  [PY, [0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
  [NY, [0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
  [PZ, [0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
  [NZ, [0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]]
];

let _litPaneId = 2000;

function newell(pts) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

function partsVertexCount(list) {
  let n = 0;
  for (const e of list) {
    if (Array.isArray(e)) {
      let mask = e[6] ?? 63;
      for (; mask; mask &= mask - 1) n += 6;
    } else if (e.poly) {
      n += (e.poly.length - 2) * 3;
    } else if (e.ring) {
      const segs = e.ring[3];
      n += segs * (e.ring[1] > 0 ? 6 : 3);
      if (e.cap && e.ring[1] > 0) n += segs * 3;
    }
  }
  return n;
}

function partsGeometry(list, rotY = 0) {
  const count = partsVertexCount(list);
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const csR = rotY ? Math.cos(rotY) : 1;
  const snR = rotY ? Math.sin(rotY) : 0;
  let iv = 0;
  const vert = (p, n, uvVal) => {
    const i3 = iv * 3, i2 = iv * 2;
    if (rotY) {
      pos[i3] = p[0] * csR + p[2] * snR;
      pos[i3 + 1] = p[1];
      pos[i3 + 2] = -p[0] * snR + p[2] * csR;
      nor[i3] = n[0] * csR + n[2] * snR;
      nor[i3 + 1] = n[1];
      nor[i3 + 2] = -n[0] * snR + n[2] * csR;
    } else {
      pos[i3] = p[0]; pos[i3 + 1] = p[1]; pos[i3 + 2] = p[2];
      nor[i3] = n[0]; nor[i3 + 1] = n[1]; nor[i3 + 2] = n[2];
    }
    if (uvVal) {
      uv[i2] = uvVal[0];
      uv[i2 + 1] = uvVal[1];
    } else {
      const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
      if (ax >= ay && ax >= az) { uv[i2] = p[2]; uv[i2 + 1] = p[1]; }
      else if (ay >= az) { uv[i2] = p[0]; uv[i2 + 1] = p[2]; }
      else { uv[i2] = p[0]; uv[i2 + 1] = p[1]; }
    }
    iv++;
  };
  const fan = (pts, want, ns, uvVal) => {
    let p = pts;
    let vn = ns;
    let n = newell(pts);
    if (n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0) {
      p = pts.slice().reverse();
      vn = ns && ns.slice().reverse();
      n = [-n[0], -n[1], -n[2]];
    }
    for (let i = 1; i < p.length - 1; i++) {
      vert(p[0], vn ? vn[0] : n, uvVal);
      vert(p[i], vn ? vn[i] : n, uvVal);
      vert(p[i + 1], vn ? vn[i + 1] : n, uvVal);
    }
  };
  for (const e of list) {
    if (Array.isArray(e)) {
      const [w, h, d, x, y, z, mask = 63] = e;
      for (const [bit, n, cs] of BOX_FACES) {
        if (mask & bit) {
          fan(cs.map(([sx, sy, sz]) => [x + sx * w / 2, y + h / 2 + sy * h / 2, z + sz * d / 2]), n);
        }
      }
    } else if (e.poly) {
      fan(e.poly, e.n || newell(e.poly), null, e.uv);
    } else if (e.ring) {
      const [rb, rt, h, segs, x, y, z] = e.ring;
      const k = (rb - rt) / h;
      const l = Math.hypot(1, k);
      const at = (r, a, py) => [x + r * Math.sin(a), py, z + r * Math.cos(a)];
      const sn = (a) => [Math.sin(a) / l, k / l, Math.cos(a) / l];
      const cap = [[x, y + h, z]];
      for (let i = 0; i < segs; i++) {
        const a = (Math.PI * 2 * i) / segs;
        const b = (Math.PI * 2 * (i + 1)) / segs;
        const m = (a + b) / 2;
        const want = [Math.sin(m), k, Math.cos(m)];
        if (rt > 0) fan([at(rb, a, y), at(rb, b, y), at(rt, b, y + h), at(rt, a, y + h)], want, [sn(a), sn(b), sn(b), sn(a)]);
        else fan([at(rb, a, y), at(rb, b, y), [x, y + h, z]], want, [sn(a), sn(b), sn(m)]);
        if (e.cap) cap.push(at(rt, a, y + h));
      }
      if (e.cap && rt > 0) {
        cap.push(at(rt, 0, y + h));
        fan(cap, [0, 1, 0]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

const parts = (litShare = 0.45) => Object.assign(new Map(), { litShare });
function put(b, material, entry) {
  let l = b.get(material);
  if (!l) b.set(material, (l = []));
  l.push(entry);
}
function emit(parent, b, rotY = 0) {
  for (const [material, list] of b) if (list.length) addMesh(parent, partsGeometry(list, rotY), material);
  b.clear();
}

const face = (axis, at, s) => ({ axis, at, s });
const faceN = (f) => (f.axis === 'z' ? [0, 0, f.s] : [f.s, 0, 0]);
const faceT = (f) => (f.axis === 'z' ? [1, 0, 0] : [0, 0, 1]);
const facePt = (f, u, v, off) => (f.axis === 'z' ? [u, v, f.at + f.s * off] : [f.at + f.s * off, v, u]);
function fbox(f, u, du, v, h, off, dn, mask = 63) {
  const back = f.axis === 'z' ? (f.s > 0 ? NZ : PZ) : f.s > 0 ? NX : PX;
  const c = f.at + f.s * off;
  return f.axis === 'z' ? [du, h, dn, u, v, c, mask & ~back] : [dn, h, du, c, v, u, mask & ~back];
}
function band(b, material, f, u0, u1, v, h, dn, mask = 63) {
  put(b, material, fbox(f, (u0 + u1) / 2, u1 - u0, v, h, dn / 2, dn, mask));
}
function pilaster(b, material, f, u, v, h, w = 0.55, dn = 0.2) {
  put(b, material, fbox(f, u, w, v, h, dn / 2, dn));
}
function panel(b, material, f, outline, u, v, off = 0.035, litShare = b.litShare ?? 0.45) {
  const entry = { poly: outline.map(([du, dv]) => facePt(f, u + du, v + dv, off)), n: faceN(f) };
  if (material && (material.isLitWindow || material.userData?.isLitWindow)) {
    entry.uv = [++_litPaneId, litShare];
  }
  put(b, material, entry);
}
const rectOutline = (w, h) => [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
function spread(u0, u1, n) {
  if (n === 1) return [(u0 + u1) / 2];
  const out = [];
  for (let i = 0; i < n; i++) out.push(u0 + ((u1 - u0) * i) / (n - 1));
  return out;
}
function win(b, M, f, u, v, w, h, opts = {}) {
  const { shape = 'rect', trim = M.sandstone, glass = M.glassLit, sill = true, hood = false, jambs = false, mullion = false, litShare = b.litShare ?? 0.45 } = opts;
  const outline = shape === 'arch' ? roundArchOutline(w, h, 6) : rectOutline(w, h);
  panel(b, glass, f, outline, u, v, 0.035, litShare);
  if (sill) band(b, trim, f, u - w / 2 - 0.14, u + w / 2 + 0.14, v - 0.14, 0.14, 0.22, SIDES | PY);
  if (hood === 'pediment') {
    band(b, trim, f, u - w / 2 - 0.22, u + w / 2 + 0.22, v + h + 0.04, 0.16, 0.26);
    panel(b, trim, f, [[-w / 2 - 0.26, 0], [w / 2 + 0.26, 0], [0, 0.48]], u, v + h + 0.2, 0.18);
  } else if (hood) {
    band(b, trim, f, u - w / 2 - 0.2, u + w / 2 + 0.2, v + h + 0.04, 0.18, 0.26);
  }
  if (jambs) {
    for (const s of [-1, 1]) put(b, trim, fbox(f, u + s * (w / 2 + 0.09), 0.18, v, h, 0.055, 0.11, SIDES | PY));
  }
  if (mullion) {
    put(b, trim, fbox(f, u, 0.1, v, h, 0.055, 0.08, SIDES | PY));
  }
}
function dormer(b, M, f, u, v, roofMat, { w = 1.25, h = 1.45, d = 1.5, off = 0, wall = M.plasterCream } = {}) {
  put(b, wall, fbox(f, u, w, v, h, off - d / 2, d, SIDES | PY));
  panel(b, M.glassLit, f, rectOutline(w - 0.45, h - 0.4), u, v + 0.2, off + 0.025);
  const p = (du, dv, dd) => facePt(f, u + du, v + h + dv, off + dd);
  const hw = w / 2 + 0.12;
  const n = faceN(f);
  const t = faceT(f);
  put(b, roofMat, { poly: [p(-hw, 0, 0.12), p(0, 0.58, 0.12), p(0, 0.58, -d), p(-hw, 0, -d)], n: [-t[0], 1, -t[2]] });
  put(b, roofMat, { poly: [p(hw, 0, -d), p(0, 0.58, -d), p(0, 0.58, 0.12), p(hw, 0, 0.12)], n: [t[0], 1, t[2]] });
  put(b, wall, { poly: [p(-w / 2, 0, 0.04), p(w / 2, 0, 0.04), p(0, 0.5, 0.04)], n });
}
function tuscanColumn(b, material, x, y, z, h, r, segs = 10) {
  put(b, material, [r * 2.6, 0.32, r * 2.6, x, y, z, SIDES | PY]); // plinth
  put(b, material, { ring: [r * 1.18, r * 1.05, 0.18, segs, x, y + 0.32, z] }); // torus
  const shaft = h - 0.5 - 0.55;
  put(b, material, { ring: [r, r * 0.85, shaft, segs, x, y + 0.5, z] }); // tapered shaft
  put(b, material, { ring: [r * 0.85, r * 1.24, 0.35, segs, x, y + 0.5 + shaft, z] }); // echinus
  put(b, material, [r * 2.7, 0.2, r * 2.7, x, y + h - 0.2, z, SIDES | PY]); // abacus
}

// -------------------------------------------------------------------------------------------------------------------
// Waga Miejska (Stary Rynek 2): post-war reconstruction (design 1950s by Z. Zieliński & R. Pawulanka, built 1958–60,
// CYRYL WUIA archive) of Jan Baptysta di Quadro's Renaissance weigh house (1532–63). OSM way 30611685 (25.8 × 17.6 m,
// ang −12.5°); 2024-09-17 GUGiK NMPT − NMT (sheet N-33-130-D-d-1-2) gives eaves ~11.5 m, steep ridge 23.0–23.2 m,
// gable apex 23.6 m, NE transverse wing 14.5 m and low east annex 5.9 m. West & south elevations follow the 1965/1968
// municipal conservator photographs (two first-floor windows, projecting tiled portal bay, steep pointed gable with
// concave volutes, four vertical pilasters, two low rectangular gable windows and central oval city crest; three
// upper side windows and modest rectangular ground openings on the south flank).
// -------------------------------------------------------------------------------------------------------------------
function buildWagaMiejska({ group, colliders, M }) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts(0.45);
  const eave = 11.5;
  const ridgeTop = 23.0;
  const top = 23.6;

  // Main Renaissance hall: u -12.6..5.4 (18.0 m), w -3.9..8.1 (12.0 m), centre (-3.6, 2.1)
  const mu0 = -12.6, mu1 = 5.4, mw0 = -3.9, mw1 = 8.1;
  const mcU = (mu0 + mu1) / 2, mcW = (mw0 + mw1) / 2;
  const mLen = mu1 - mu0, mWid = mw1 - mw0;
  put(b, M.plasterCream, [mLen, eave, mWid, mcU, 0, mcW, SIDES]);
  put(b, M.sandstone, [mLen + 0.24, 0.75, mWid + 0.24, mcU, 0, mcW, SIDES | PY]); // stone plinth
  put(b, M.plasterWhite, [mLen + 0.36, 0.36, mWid + 0.36, mcU, eave - 0.36, mcW, SIDES | PY | NY]); // eaves cornice

  // South (+z) and north (-z) long elevations: 3 tall rectangular first-floor windows with moulded stone surrounds
  // and lintel cornices, plus modest rectangular ground-floor openings (per 1968 southwest photo)
  const sideUpperU = [-9.4, -3.6, 2.2];
  const sideGroundU = [-6.5, -2.5, 1.5];
  for (const [side, wt] of [[-1, mw0], [1, mw1]]) {
    const f = face('z', wt, side);
    for (const u of sideUpperU) {
      win(b, M, f, u, 5.7, 1.75, 3.4, { trim: M.sandstone, sill: true, hood: true, jambs: true, mullion: true });
      put(b, M.darkMetal, fbox(f, u, 1.75, 7.6, 0.08, 0.05, 0.06, SIDES)); // transom bar
    }
    for (const u of sideGroundU) {
      win(b, M, f, u, 1.35, 1.15, 1.85, { trim: M.sandstone, sill: true, jambs: false });
    }
  }

  // West main facade (u = -12.6, facing -x onto Stary Rynek, per 1965 & 1968 CYRYL photographs):
  // compact projecting 1-storey tiled portal bay with round-arched doorway & geometric sgraffito ashlar, small north
  // ground window, two large rectangular first-floor windows, and a continuous tiled eaves band
  {
    const f = face('x', mu0, -1);
    // Compact projecting tiled portal bay (u: -13.45..-12.6, w: -0.6..7.6, height 3.85 m) + neat red-tile lean-to cap
    put(b, M.plasterCream, [0.85, 3.85, 8.2, mu0 - 0.425, 0, 3.5, SIDES | PY]);
    put(b, M.sandstone, [0.95, 0.62, 8.3, mu0 - 0.425, 0, 3.5, SIDES | PY]);
    // Compact red-tile lean-to cap over the projecting portal bay
    put(b, M.tileRed, {
      poly: [[mu0 - 1.12, 3.78, -0.7], [mu0 - 1.12, 3.78, 7.7], [mu0, 4.3, 7.7], [mu0, 4.3, -0.7]],
      n: [-0.45, 0.9, 0]
    });
    const fp = face('x', mu0 - 0.85, -1);
    // Recessed round-arched dark portal doorway on the north side of the projecting bay (w = 0.9)
    panel(b, M.sandstone, fp, roundArchOutline(2.12, 3.12, 8), 0.9, 0.18, 0.02);
    panel(b, M.darkMetal, fp, roundArchOutline(1.78, 2.92, 8), 0.9, 0.22, 0.04);
    panel(b, M.wood, fp, roundArchOutline(1.62, 2.8, 8), 0.9, 0.24, 0.055);
    // Geometric sgraffito / diamond-ashlar rustication across the south half of the portal bay (w = 2.4..7.2)
    for (let y = 0.85; y < 3.45; y += 0.62) {
      band(b, M.sandstone, fp, 2.35, 7.25, y, 0.08, 0.035);
    }
    for (const wu of [2.4, 3.6, 4.8, 6.0, 7.2]) {
      put(b, M.sandstone, fbox(fp, wu, 0.09, 0.7, 2.9, 0.02, 0.035, SIDES));
    }
    for (const wu of [3.0, 4.2, 5.4, 6.6]) {
      for (const vy of [1.22, 2.46]) {
        panel(b, M.stoneGrey, fp, [[0, -0.18], [0.24, 0], [0, 0.18], [-0.24, 0]], wu, vy, 0.03);
      }
    }
    // Small square grated ground window to the north of the portal bay (w = -2.3)
    win(b, M, f, -2.3, 1.35, 1.1, 1.2, { trim: M.sandstone, sill: true });
    // Two large rectangular first-floor windows (w = -0.3 and w = +4.5) with moulded surrounds, cornices & 4-pane cross
    for (const w of [mcW - 2.4, mcW + 2.4]) {
      win(b, M, f, w, 5.7, 2.05, 3.5, { trim: M.sandstone, sill: true, hood: true, jambs: true, mullion: true });
      put(b, M.darkMetal, fbox(f, w, 2.05, 7.75, 0.09, 0.055, 0.07, SIDES)); // horizontal transom
    }
    // Continuous tiled cornice band at eaves height across the west front
    put(b, M.tileRed, {
      poly: [[mu0 - 0.55, eave - 0.35, mw0 - 0.15], [mu0 - 0.55, eave - 0.35, mw1 + 0.15],
        [mu0, eave + 0.15, mw1 + 0.15], [mu0, eave + 0.15, mw0 - 0.15]],
      n: [-0.6, 0.8, 0]
    });
  }

  // Steep pitched red-tile roof (eave 11.5 -> ridge 23.0) with one modest dormer per slope (per 1968 photo)
  pitchedRoof(obj, mLen - 0.2, mWid + 0.3, ridgeTop - eave, M.tileRed, mcU, eave, mcW, { ridge: 'x' });
  for (const [side, wt] of [[-1, mw0], [1, mw1]]) {
    const f = face('z', wt, side);
    dormer(b, M, f, mcU + 2.2, eave + 1.5, M.tileRed, { w: 1.3, h: 1.35, d: 1.6, off: -1.0 });
  }

  // Steep pointed Renaissance gables at west (u = -12.6) and east (u = +5.4), rising to 23.6 m:
  // concave scrolled volute shoulders with curled stone bolsters, four tall vertical pilasters with finials, two low
  // rectangular gable windows and central oval Poznań city crest medallion with relief (per 1965 & 1968 CYRYL photos)
  const gablePts = [
    [-6.1, 0], [6.1, 0], [6.1, 0.5], [5.1, 1.3], [4.35, 3.0], [4.35, 4.9],
    [3.85, 4.9], [3.1, 6.2], [2.25, 8.2], [2.25, 9.0], [1.75, 9.0],
    [0, top - eave],
    [-1.75, 9.0], [-2.25, 9.0], [-2.25, 8.2], [-3.1, 6.2], [-3.85, 4.9],
    [-4.35, 4.9], [-4.35, 3.0], [-5.1, 1.3], [-6.1, 0.5]
  ];
  const scrollDisc = (r, segs = 10) => {
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return pts;
  };
  const voluteOuter = scrollDisc(0.46, 10);
  const voluteInner = scrollDisc(0.24, 8);
  for (const [gx, side] of [[mu0 + 0.2, -1], [mu1 - 0.2, 1]]) {
    profileSlab(obj, gablePts, 0.5, M.plasterCream, gx, eave, mcW, Math.PI / 2);
    const f = face('x', gx + side * 0.25, side);
    // Curled scroll volute bolsters along both concave gable shoulders
    for (const s of [-1, 1]) {
      for (const [dw, dy, rScale] of [[5.55, 0.85, 1.0], [4.55, 2.2, 0.78], [3.45, 5.4, 0.85], [2.5, 7.6, 0.68]]) {
        put(b, M.sandstone, [0.58, 0.62 * rScale, 0.62 * rScale, gx, eave + dy - 0.31 * rScale, mcW + s * dw, SIDES | PY | NY]);
        panel(b, M.plasterWhite, f, voluteOuter.map(([u, v]) => [u * rScale, v * rScale]), mcW + s * dw, eave + dy, 0.05);
        panel(b, M.sandstone, f, voluteInner.map(([u, v]) => [u * rScale, v * rScale]), mcW + s * dw, eave + dy, 0.08);
      }
    }
    // Four vertical rectangular pilasters (two tall inner, two shorter outer) with coping caps
    for (const [dw, ph] of [[-2.0, 9.0], [2.0, 9.0], [-4.1, 4.9], [4.1, 4.9]]) {
      pilaster(b, M.plasterWhite, f, mcW + dw, eave + 0.1, ph, 0.52, 0.2);
      put(b, M.sandstone, fbox(f, mcW + dw, 0.66, eave + ph, 0.22, 0.12, 0.26, SIDES | PY));
      put(b, M.sandstone, { ring: [0.16, 0.08, 0.45, 6, gx, eave + ph + 0.22, mcW + dw], cap: true });
    }
    // Two low rectangular gable windows in the outer bays right above the tiled cornice
    for (const dw of [-3.05, 3.05]) {
      win(b, M, f, mcW + dw, eave + 0.35, 1.05, 1.45, { trim: M.sandstone, sill: true, mullion: true });
      put(b, M.darkMetal, fbox(f, mcW + dw, 1.05, eave + 1.05, 0.07, 0.05, 0.06, SIDES));
    }
    // Central oval Poznań city crest medallion in the middle bay (y ≈ 17.7 m) with simplified 3-tower castle relief
    const oval = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      oval.push([Math.cos(a) * 0.78, Math.sin(a) * 1.02]);
    }
    panel(b, M.sandstone, f, oval, mcW, eave + 6.2, 0.05);
    panel(b, M.plasterWhite, f, oval.map(([u, v]) => [u * 0.8, v * 0.8]), mcW, eave + 6.2, 0.09);
    // Simplified Poznań coat-of-arms relief: fortified wall base, three towers & dark-stone gate/keys accent
    panel(b, M.sandstone, f, rectOutline(0.76, 0.42), mcW, eave + 5.72, 0.115);
    panel(b, M.sandstone, f, rectOutline(0.22, 0.58), mcW, eave + 6.14, 0.115); // central tower
    for (const s of [-1, 1]) {
      panel(b, M.sandstone, f, rectOutline(0.18, 0.42), mcW + s * 0.28, eave + 6.12, 0.115); // flanking towers
    }
    panel(b, M.stoneGrey, f, roundArchOutline(0.24, 0.34, 6), mcW, eave + 5.74, 0.13); // castle gate arch
    panel(b, M.stoneGrey, f, [[0, 0.14], [0.16, 0], [0, -0.14], [-0.16, 0]], mcW, eave + 6.82, 0.13); // crest shield
  }

  // SW corner single-storey annex (u: -12.9..-9.4, w: 6.0..8.8, 4.0 m + tiled cap, matching 1968 photo)
  put(b, M.plasterCream, [3.5, 4.0, 2.8, -11.15, 0, 7.4, SIDES | PY]);
  put(b, M.sandstone, [3.65, 0.65, 2.95, -11.15, 0, 7.4, SIDES | PY]);
  pitchedRoof(obj, 3.7, 3.0, 0.65, M.tileRed, -11.15, 4.0, 7.4, { ridge: 'x', hip: 0.75 });

  // SE corner bay (u: 5.1..9.3, w: 6.0..8.8, matching OSM outline)
  {
    const bu = 7.2, bw = 4.2;
    put(b, M.plasterCream, [bw, eave - 0.5, 2.8, bu, 0, 7.4, SIDES | PY]);
    put(b, M.sandstone, [bw + 0.2, 0.75, 3.0, bu, 0, 7.4, SIDES | PY]);
    pitchedRoof(obj, bw + 0.2, 3.0, 1.8, M.tileRed, bu, eave - 0.5, 7.4, { ridge: 'x', hip: 0.7 });
    const f = face('z', 8.8, 1);
    win(b, M, f, bu, 1.4, 1.1, 1.8, { trim: M.sandstone });
    win(b, M, f, bu, 5.7, 1.4, 2.8, { trim: M.sandstone, hood: true });
  }

  // North-east transverse wing (u: 1.8..10.0, w: -8.8..-3.9): eaves 10.0 m, roof ridge 14.5 m
  {
    const nu0 = 1.8, nu1 = 10.0, nw0 = -8.8, nw1 = -3.9;
    const nu = (nu0 + nu1) / 2, nw = (nw0 + nw1) / 2;
    const nW = nu1 - nu0, nD = nw1 - nw0;
    const neave = 10.0;
    put(b, M.plasterCream, [nW, neave, nD, nu, 0, nw, SIDES]);
    put(b, M.sandstone, [nW + 0.2, 0.75, nD + 0.2, nu, 0, nw, SIDES | PY]);
    put(b, M.plasterWhite, [nW + 0.3, 0.35, nD + 0.3, nu, neave - 0.35, nw, SIDES | PY]);
    pitchedRoof(obj, nW + 0.2, nD + 0.2, 4.5, M.tileRed, nu, neave, nw, { ridge: 'z' });
    profileSlab(obj, [[-nW / 2, 0], [nW / 2, 0], [0, 4.5]], 0.35, M.plasterCream, nu, neave, nw0 + 0.15, 0);
    const fn = face('z', nw0, -1);
    for (const u of [nu - 2.0, nu + 2.0]) {
      win(b, M, fn, u, 1.4, 1.2, 2.0, { trim: M.sandstone });
      win(b, M, fn, u, 5.6, 1.5, 2.8, { trim: M.sandstone, hood: true });
    }
    win(b, M, fn, nu, neave + 0.8, 0.9, 1.4, { trim: M.sandstone });
  }

  // Low east annex/loggia (u: 5.4..12.9, w: -8.2..6.0): height 4.8 m + hipped tiled roof to 5.9 m
  {
    const eu0 = 5.4, eu1 = 12.9, ew0 = -8.2, ew1 = 6.0;
    const eu = (eu0 + eu1) / 2, ew = (ew0 + ew1) / 2;
    const eW = eu1 - eu0, eD = ew1 - ew0;
    put(b, M.plasterCream, [eW, 4.8, eD, eu, 0, ew, SIDES | PY]);
    put(b, M.sandstone, [eW + 0.2, 0.75, eD + 0.2, eu, 0, ew, SIDES | PY]);
    pitchedRoof(obj, eW + 0.2, eD + 0.2, 1.1, M.tileRed, eu, 4.8, ew, { ridge: 'z', hip: 0.65 });
    const fe = face('x', eu1, 1);
    for (const w of spread(ew0 + 2.0, ew1 - 2.0, 4)) {
      win(b, M, fe, w, 1.3, 1.4, 2.4, { trim: M.sandstone });
    }
  }

  emit(obj, b);
  group.add(obj);
  collider(colliders, mu0, mu1, mw0, mw1, top);
  collider(colliders, -13.45, -12.6, -0.6, 7.6, 4.3);
  collider(colliders, -12.9, -9.4, 6.0, 8.8, 4.65);
  collider(colliders, 5.1, 9.3, 6.0, 8.8, 13.0);
  collider(colliders, 1.8, 10.0, -8.8, -3.9, 14.5);
  collider(colliders, 5.4, 12.9, -8.2, 6.0, 5.9);
  fitToSite([obj], site('Waga Miejska'), colliders, c0, { height: top });
}

// -------------------------------------------------------------------------------------------------------------------
// Odwach (Stary Rynek 3, Muzeum Powstania Wielkopolskiego 1918–1919): 1786–87 classicist guardhouse attributed to
// J. Ch. Kamsetzer (founded by Kazimierz Raczyński), rebuilt post-1945 to its single-storey form with a recessed
// four-column Tuscan portico, arched outer windows with transoms, open attic balustrade and crowned royal cartouche
// with sculptural supporters and freestanding ornaments (per 1963 CYRYL municipal conservator photograph).
// OSM way 262848267 (18.3 × 51.2 m, ang −5.43°); the building walls run −0.087 rad (−5.0°) relative to the minAreaRect
// frame, so the geometry is baked with rotY = −0.087 directly into vertex coordinates (leaving meshes unrotated in obj
// space so Three.js Box3.expandByObject measures tight vertex bounds and fitToSite keeps scale ≈ 1.000). 2024-09-17
// GUGiK NMPT − NMT gives cornice/roof 5.6–5.9 m, balustrade 6.65 m, sculptural crest 7.5 m, and side wings 4.9–5.9 m.
// -------------------------------------------------------------------------------------------------------------------
function buildOdwach({ group, colliders, M }) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const alpha = -0.087; // aligns all Odwach walls to OSM way 262848267 within ~0.15 m

  const b = parts(0.45);
  const corniceY = 5.6;
  const atticY = 6.65;
  const top = 7.5;

  // Central classicist pavilion core: u -4.8..7.0, w -14.6..6.8 (east wall line u = +7.0 runs through all wings)
  const cw0 = -14.6, cw1 = 6.8, cwC = (cw0 + cw1) / 2; // -3.9
  const pw0 = -10.4, pw1 = 2.6, pwC = (pw0 + pw1) / 2; // -3.9
  put(b, M.plasterCream, [11.8, corniceY, cw1 - cw0, 1.1, 0, cwC, SIDES | PY]);
  put(b, M.sandstone, [12.0, 0.6, cw1 - cw0 + 0.16, 1.1, 0, cwC, SIDES | PY]);

  // Two projecting west corner wings (u: -8.3..-4.8) flanking the recessed portico, with arched windows + transoms
  for (const [w0, w1] of [[cw0, pw0], [pw1, cw1]]) {
    const wc = (w0 + w1) / 2, wd = w1 - w0;
    put(b, M.plasterCream, [3.5, corniceY, wd, -6.55, 0, wc, SIDES | PY]);
    put(b, M.sandstone, [3.65, 0.6, wd + 0.16, -6.55, 0, wc, SIDES | PY]);
    const fw = face('x', -8.3, -1);
    // Rustication bands split cleanly around the arched window opening
    for (let y = 0.85; y < 4.35; y += 0.62) {
      if (y > 1.05 && y < 4.0) {
        band(b, M.plasterWhite, fw, w0 + 0.1, wc - 0.96, y, 0.07, 0.045);
        band(b, M.plasterWhite, fw, wc + 0.96, w1 - 0.1, y, 0.07, 0.045);
      } else {
        band(b, M.plasterWhite, fw, w0 + 0.1, w1 - 0.1, y, 0.07, 0.045);
      }
    }
    // Arched outer window with recessed arch surround, sill, transom bar & mullions (per 1963 photo)
    panel(b, M.plasterWhite, fw, roundArchOutline(1.9, 3.05, 8), wc, 1.1, 0.02);
    win(b, M, fw, wc, 1.2, 1.55, 2.8, { shape: 'arch', trim: M.plasterWhite, sill: true, jambs: true });
    put(b, M.plasterWhite, fbox(fw, wc, 1.55, 3.15, 0.1, 0.055, 0.07, SIDES)); // transom at arch spring
    put(b, M.plasterWhite, fbox(fw, wc, 0.08, 1.2, 1.95, 0.055, 0.06, SIDES)); // central mullion
    for (const s of [-1, 1]) pilaster(b, M.plasterWhite, fw, wc + s * (wd / 2 - 0.32), 0.6, 3.95, 0.52, 0.14);
    const side = w0 < pw0 ? -1 : 1;
    const fs = face('z', side < 0 ? w0 : w1, side);
    win(b, M, fs, -6.55, 1.25, 1.35, 2.6, { shape: 'arch', trim: M.plasterWhite, sill: true });
  }

  // Recessed Tuscan portico: stylobate steps, 4 tapering Tuscan columns along u = -7.8, back wall at u = -4.8
  put(b, M.sandstone, [3.7, 0.55, pw1 - pw0, -6.65, 0, pwC, SIDES | PY]);
  put(b, M.sandstone, [0.45, 0.3, pw1 - pw0, -8.65, 0, pwC, SIDES | PY]);
  const colU = -7.8;
  const colW = spread(pw0 + 1.9, pw1 - 1.9, 4); // -8.5, -5.43, -2.37, +0.7
  for (const w of colW) tuscanColumn(b, M.plasterWhite, colU, 0.55, w, 4.1, 0.34, 10);
  // Portico back wall: central arched portal + four tall arched guardhouse windows with transoms (per 1963 photo)
  {
    const fb = face('x', -4.8, -1);
    panel(b, M.wood, fb, roundArchOutline(2.0, 3.6, 8), pwC, 0.55, 0.035);
    panel(b, M.glassLit, fb, roundArchOutline(1.75, 1.0, 8), pwC, 3.15, 0.045);
    for (const w of [pwC - 4.4, pwC - 2.2, pwC + 2.2, pwC + 4.4]) {
      win(b, M, fb, w, 1.15, 1.25, 2.75, { shape: 'arch', trim: M.plasterWhite, sill: true });
      put(b, M.plasterWhite, fbox(fb, w, 1.25, 3.15, 0.08, 0.055, 0.06, SIDES));
    }
  }

  // Entablature across west front & portico: architrave, triglyph frieze, projecting cornice
  put(b, M.plasterWhite, [3.7, 0.95, pw1 - pw0 + 0.3, -6.65, 4.65, pwC, SIDES | PY | NY]);
  put(b, M.plasterWhite, [15.5, 0.28, cw1 - cw0 + 0.4, -0.65, 4.65, cwC, SIDES | PY | NY]);
  put(b, M.plasterCream, [15.4, 0.42, cw1 - cw0 + 0.3, -0.65, 4.93, cwC, SIDES]);
  put(b, M.plasterWhite, [15.8, 0.3, cw1 - cw0 + 0.6, -0.65, 5.32, cwC, SIDES | PY | NY]);
  {
    const fw = face('x', -8.38, -1);
    for (const w of spread(cw0 + 0.6, cw1 - 0.6, 16)) {
      put(b, M.plasterWhite, fbox(fw, w, 0.26, 4.95, 0.38, 0.055, 0.11, SIDES));
    }
  }

  // Signature classicist open-balustrade attic & sculptural heraldic crest (per 1963 CYRYL photo):
  // solid central pedestal, solid end/intermediate pedestals, open stone baluster runs between them,
  // and freestanding sculpted royal cartouche with crown, supporters and flanking trophy ornaments
  const attU = -7.95;
  // Solid central pedestal (w: -6.1..-1.7) & solid outer corner pedestals (w: -14.6..-11.6, 3.8..6.8)
  put(b, M.plasterCream, [0.68, atticY - corniceY, 4.4, attU, corniceY, pwC, SIDES | PY]);
  put(b, M.plasterWhite, [0.84, 0.18, 4.65, attU, atticY - 0.14, pwC, SIDES | PY]);
  for (const [w0, w1] of [[cw0, cw0 + 3.0], [cw1 - 3.0, cw1]]) {
    put(b, M.plasterCream, [0.68, atticY - corniceY, w1 - w0, attU, corniceY, (w0 + w1) / 2, SIDES | PY]);
    put(b, M.plasterWhite, [0.84, 0.18, w1 - w0 + 0.2, attU, atticY - 0.14, (w0 + w1) / 2, SIDES | PY]);
  }
  // Two intermediate pedestals framing the portico bays (w = -10.5 and w = +2.7)
  for (const w of [pw0 - 0.1, pw1 + 0.1]) {
    put(b, M.plasterCream, [0.7, atticY - corniceY, 1.15, attU, corniceY, w, SIDES | PY]);
    put(b, M.plasterWhite, [0.84, 0.18, 1.3, attU, atticY - 0.14, w, SIDES | PY]);
  }
  // Open balustrade runs between pedestals (base rail, top rail, rhythmic vertical turned balusters)
  for (const [w0, w1] of [[-11.6, -6.1], [-1.7, 3.8]]) {
    const wc = (w0 + w1) / 2, wl = w1 - w0;
    put(b, M.plasterWhite, [0.46, 0.2, wl, attU, corniceY, wc, SIDES | PY]); // bottom rail
    put(b, M.plasterWhite, [0.54, 0.18, wl, attU, atticY - 0.18, wc, SIDES | PY | NY]); // top coping rail
    const nBal = Math.round(wl / 0.42);
    for (const bw of spread(w0 + 0.3, w1 - 0.3, nBal)) {
      put(b, M.plasterCream, { ring: [0.09, 0.06, 0.34, 6, attU, corniceY + 0.2, bw] });
      put(b, M.plasterCream, { ring: [0.06, 0.09, 0.33, 6, attU, corniceY + 0.54, bw] });
    }
  }
  // Central crowned royal cartouche (Stanisław August Poniatowski) + allegorical supporters (y = 6.65..7.50 m,
  // per 1963 & 2001 CYRYL photographs: vertically faced oval cartouche shield, arched royal crown and raised banners)
  {
    const fH = face('x', attU - 0.14, -1);
    const ovalPts = (rw, rh, n = 10) => {
      const pts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        pts.push([Math.cos(a) * rw, Math.sin(a) * rh]);
      }
      return pts;
    };
    put(b, M.stoneGrey, [0.46, 0.16, 3.8, attU, atticY, pwC, SIDES | PY]); // sculptural plinth
    // Vertically faced oval cartouche shield + solid stone backing + relief ribs
    put(b, M.stoneGrey, [0.24, 0.5, 1.08, attU - 0.02, atticY + 0.14, pwC, SIDES | PY]);
    panel(b, M.stoneGrey, fH, ovalPts(0.66, 0.28, 12), pwC, atticY + 0.4, 0.02);
    panel(b, M.darkMetal, fH, ovalPts(0.5, 0.21, 10), pwC, atticY + 0.4, 0.045);
    panel(b, M.stoneGrey, fH, rectOutline(0.08, 0.34), pwC, atticY + 0.23, 0.06); // central relief rib
    panel(b, M.stoneGrey, fH, rectOutline(0.76, 0.07), pwC, atticY + 0.37, 0.06);
    // Distinct arched royal crown above the cartouche (y = 7.22..7.50 exact)
    put(b, M.darkMetal, [0.22, 0.09, 0.56, attU - 0.02, atticY + 0.57, pwC, SIDES | PY]); // crown circlet
    put(b, M.darkMetal, [0.18, 0.11, 0.46, attU - 0.02, atticY + 0.66, pwC, SIDES | PY]); // arched crown body
    panel(b, M.stoneGrey, fH, [[-0.28, 0], [0.28, 0], [0.2, 0.16], [0, 0.21], [-0.2, 0.16]], pwC, atticY + 0.57, 0.04);
    put(b, M.darkMetal, [0.08, 0.08, 0.08, attU - 0.02, atticY + 0.77, pwC, SIDES | PY]); // orb/cross finial -> 7.50
    // Flanking allegorical supporter figures holding raised diagonal trumpets/banners
    for (const s of [-1, 1]) {
      // Seated/reclining sculptural figure leaning inward toward the shield
      put(b, M.stoneGrey, [0.28, 0.34, 0.52, attU - 0.02, atticY + 0.14, pwC + s * 1.05, SIDES | PY]);
      put(b, M.stoneGrey, [0.22, 0.22, 0.22, attU - 0.02, atticY + 0.48, pwC + s * 0.96, SIDES | PY]); // head/shoulders
      put(b, M.stoneGrey, [0.24, 0.24, 0.48, attU - 0.02, atticY + 0.14, pwC + s * 1.52, SIDES | PY]); // drapery base
      // Raised diagonal trumpet / banner silhouette rising outward from the supporter
      put(b, M.darkMetal, {
        poly: [
          [attU - 0.16, atticY + 0.38, pwC + s * 0.95],
          [attU - 0.16, atticY + 0.48, pwC + s * 0.95],
          [attU - 0.16, atticY + 0.74, pwC + s * 1.88],
          [attU - 0.16, atticY + 0.62, pwC + s * 1.88]
        ],
        n: [-1, 0, 0]
      });
      put(b, M.darkMetal, {
        poly: [
          [attU + 0.12, atticY + 0.48, pwC + s * 0.95],
          [attU + 0.12, atticY + 0.38, pwC + s * 0.95],
          [attU + 0.12, atticY + 0.62, pwC + s * 1.88],
          [attU + 0.12, atticY + 0.74, pwC + s * 1.88]
        ],
        n: [1, 0, 0]
      });
    }
    // Freestanding vertically faced heraldic shields with crossed military flags/trophies on the 4 flanking pedestals
    for (const w of [pw0 - 0.1, pw1 + 0.1, cw0 + 1.5, cw1 - 1.5]) {
      put(b, M.stoneGrey, [0.4, 0.16, 0.9, attU, atticY, w, SIDES | PY]); // plinth
      put(b, M.stoneGrey, [0.2, 0.44, 0.56, attU - 0.02, atticY + 0.16, w, SIDES | PY]); // shield core
      panel(b, M.stoneGrey, fH, ovalPts(0.32, 0.24, 10), w, atticY + 0.4, 0.02);
      panel(b, M.darkMetal, fH, ovalPts(0.2, 0.15, 8), w, atticY + 0.4, 0.045);
      put(b, M.stoneGrey, [0.16, 0.14, 0.24, attU - 0.02, atticY + 0.58, w, SIDES | PY]); // helmet/crest top
      for (const s of [-1, 1]) {
        put(b, M.darkMetal, {
          poly: [
            [attU - 0.1, atticY + 0.24, w],
            [attU - 0.1, atticY + 0.34, w],
            [attU - 0.1, atticY + 0.68, w + s * 0.58],
            [attU - 0.1, atticY + 0.56, w + s * 0.58]
          ],
          n: [-1, 0, 0]
        });
      }
    }
  }
  // Return parapets & low hidden roof behind the attic
  put(b, M.plasterCream, [14.8, 0.65, 0.45, -0.6, corniceY, cw0 + 0.22, SIDES | PY]);
  put(b, M.plasterCream, [14.8, 0.65, 0.45, -0.6, corniceY, cw1 - 0.22, SIDES | PY]);
  put(b, M.slate, [14.2, 0.3, cw1 - cw0 - 0.9, -0.5, corniceY, cwC, SIDES | PY]);

  // North 1-storey wing (u: 1.5..7.0, w: -25.4..-14.6, 4.9 m; north end bay to 5.8 m)
  // Articulated on east, west (facing Waga/Rynek) and north faces with classicist wall panels, cornice & windows
  put(b, M.plasterCream, [5.5, 4.9, 10.8, 4.25, 0, -20.0, SIDES | PY]);
  put(b, M.sandstone, [5.66, 0.6, 10.96, 4.25, 0, -20.0, SIDES | PY]);
  put(b, M.plasterWhite, [5.74, 0.26, 11.04, 4.25, 4.72, -20.0, SIDES | PY]);
  put(b, M.plasterCream, [5.5, 0.9, 5.4, 4.25, 4.9, -22.7, SIDES | PY]);
  {
    const feN = face('x', 7.0, 1);
    for (const w of spread(-23.8, -16.2, 3)) win(b, M, feN, w, 1.2, 1.25, 2.2, { trim: M.plasterWhite, hood: true });
    const fwN = face('x', 1.5, -1);
    for (const w of spread(-23.2, -16.8, 2)) {
      win(b, M, fwN, w, 1.25, 1.25, 2.2, { trim: M.plasterWhite, sill: true, hood: true, jambs: true });
    }
    for (const w of [-25.0, -20.0, -15.0]) pilaster(b, M.plasterWhite, fwN, w, 0.6, 4.1, 0.45, 0.12);
    const fnN = face('z', -25.4, -1);
    win(b, M, fnN, 4.25, 1.25, 1.3, 2.2, { trim: M.plasterWhite, sill: true, hood: true, jambs: true });
    for (const u of [1.85, 6.65]) pilaster(b, M.plasterWhite, fnN, u, 0.6, 4.1, 0.45, 0.12);
    const feC = face('x', 7.0, 1);
    for (const w of spread(-12.4, 4.8, 5)) win(b, M, feC, w, 1.2, 1.25, 2.2, { trim: M.plasterWhite, hood: true });
  }

  // South 1-storey wing (u: 1.7..7.0, w: 6.8..19.6, 4.9 m) & south pavilion (u: 1.5..10.5, w: 19.6..25.4, 5.9 m)
  put(b, M.plasterCream, [5.3, 4.9, 12.8, 4.35, 0, 13.2, SIDES | PY]);
  put(b, M.sandstone, [5.46, 0.6, 12.96, 4.35, 0, 13.2, SIDES | PY]);
  put(b, M.plasterWhite, [5.54, 0.26, 13.04, 4.35, 4.72, 13.2, SIDES | PY]);
  put(b, M.plasterCream, [9.0, 5.9, 5.8, 6.0, 0, 22.5, SIDES | PY]);
  put(b, M.sandstone, [9.16, 0.6, 5.96, 6.0, 0, 22.5, SIDES | PY]);
  put(b, M.plasterWhite, [9.24, 0.28, 6.04, 6.0, 5.72, 22.5, SIDES | PY]);
  {
    const fwS = face('x', 1.7, -1);
    for (const w of spread(9.2, 17.6, 3)) win(b, M, fwS, w, 1.2, 1.25, 2.2, { trim: M.plasterWhite, hood: true });
    const fwSp = face('x', 1.5, -1);
    win(b, M, fwSp, 22.5, 1.2, 1.35, 2.3, { trim: M.plasterWhite, hood: true });
    const fsS = face('z', 25.4, 1);
    for (const u of [3.4, 6.0, 8.6]) win(b, M, fsS, u, 1.2, 1.3, 2.3, { trim: M.plasterWhite, hood: true });
  }

  emit(obj, b, alpha);
  group.add(obj);

  // Transform building-frame boxes into obj-local centres, then after fitToSite rotate every OBB by alpha so all
  // wall and column colliders align cleanly with the −0.087 rad walls (0.00 m wall gap, > 2.1 m portico passages)
  const csA = Math.cos(alpha), snA = Math.sin(alpha);
  const rotPt = (u, w) => [u * csA + w * snA, -u * snA + w * csA];
  const pushBodyBox = (u0, u1, w0, w1, maxY) => {
    const [cu, cw] = rotPt((u0 + u1) / 2, (w0 + w1) / 2);
    const hu = (u1 - u0) / 2, hw = (w1 - w0) / 2;
    collider(colliders, cu - hu, cu + hu, cw - hw, cw + hw, maxY);
  };
  pushBodyBox(-4.8, 7.0, cw0, cw1, top);
  pushBodyBox(-8.3, -4.8, cw0, pw0, atticY);
  pushBodyBox(-8.3, -4.8, pw1, cw1, atticY);
  pushBodyBox(1.5, 7.0, -25.4, cw0, 5.8);
  pushBodyBox(1.7, 7.0, cw1, 19.6, 4.9);
  pushBodyBox(1.5, 10.5, 19.6, 25.4, 5.9);
  // Four individual Tuscan column colliders (radius 0.42 m -> 0.84 m square, leaving ~2.2 m clear between columns)
  for (const w of colW) {
    const [cu, cw] = rotPt(colU, w);
    collider(colliders, cu - 0.42, cu + 0.42, cw - 0.42, cw + 0.42, corniceY);
  }
  const s = site('Odwach');
  fitToSite([obj], s, colliders, c0, { height: top });
  const totAng = (s?.ang || 0) + alpha;
  const csT = Math.cos(totAng), snT = Math.sin(totAng);
  for (let i = c0; i < colliders.length; i++) {
    const k = colliders[i];
    if (!k.obb) continue;
    k.obb.cs = csT;
    k.obb.sn = snT;
    const ex = Math.abs(csT) * k.obb.hx + Math.abs(snT) * k.obb.hz;
    const ez = Math.abs(snT) * k.obb.hx + Math.abs(csT) * k.obb.hz;
    k.minX = k.obb.cx - ex;
    k.maxX = k.obb.cx + ex;
    k.minZ = k.obb.cz - ez;
    k.maxZ = k.obb.cz + ez;
  }
}

// -------------------------------------------------------------------------------------------------------------------
// Wielkopolskie Muzeum Wojskowe (Stary Rynek 9): 1959–62 modernist 2-storey flat-roofed pavilion by Jan Cieśliński's
// Miastoprojekt team (with Z. Zieliński, Z. Lutomski, R. Pawulanka), lining the east side of Pasaż Quadro.
// OSM way 35273660 (14.1 × 58.9 m, ang −6.79°, clipped at NE notch); 2024-09-17 GUGiK NMPT − NMT gives flat roof
// p50 8.65 m, p99 8.91 m (SW projection 8.4 m). West Pasaż Quadro elevation follows the city's 1:100 technical
// elevation CC (three upper window groups separated by broad solid blank bays, two distinct ground-floor museum
// entry groups and solid end bays).
// -------------------------------------------------------------------------------------------------------------------
function buildMuzeumWojskowe({ group, colliders, M }) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts(0.45);
  const gfTop = 3.8;
  const roofY = 8.55;
  const top = 8.9;

  // Main long pavilion clipped to the OSM NE notch: main body w -26.2..29.45 (u -3.35..7.05), north end w -29.45..-26.2
  // (u -3.35..4.9) so there is no NE corner overshoot.
  const mu0 = -3.35, mu1 = 7.05, mcU = (mu0 + mu1) / 2, mW = mu1 - mu0;
  const mw0 = -26.2, mw1 = 29.45, mD = mw1 - mw0, mcW = (mw0 + mw1) / 2;
  // Recessed ground-floor core & structural concrete piers
  put(b, M.stoneGrey, [mW - 1.2, gfTop, mD - 0.6, mcU, 0, mcW, SIDES]);
  put(b, M.granite, [mW - 1.0, 0.45, mD - 0.4, mcU, 0, mcW, SIDES | PY]);
  // North notched end (w: -29.45..-26.2, u: -3.35..4.9)
  const nU0 = -3.35, nU1 = 4.9, nUc = (nU0 + nU1) / 2, nW = nU1 - nU0;
  put(b, M.stoneGrey, [nW - 1.0, gfTop, 3.25, nUc, 0, -27.825, SIDES]);
  put(b, M.plasterWhite, [nW, roofY - gfTop, 3.25, nUc, gfTop, -27.825, SIDES]);
  // The bands stop at the main body's band face (z = -26.27) so their coplanar tops never double over the main band.
  put(b, M.concrete, [nW + 0.14, 0.42, 3.11, nUc, gfTop, -27.825, SIDES | PY | NY]);
  put(b, M.concrete, [nW + 0.18, 0.45, 3.07, nUc, top - 0.45, -27.825, SIDES | PY | NY]);
  put(b, M.slate, [nW - 0.4, 0.15, 2.8, nUc, roofY, -27.825, PY]);

  // Main upper cantilevered box + floor & parapet concrete bands
  put(b, M.plasterWhite, [mW, roofY - gfTop, mD, mcU, gfTop, mcW, SIDES]);
  put(b, M.concrete, [mW + 0.14, 0.42, mD + 0.14, mcU, gfTop, mcW, SIDES | PY | NY]);
  put(b, M.concrete, [mW + 0.18, 0.45, mD + 0.18, mcU, top - 0.45, mcW, SIDES | PY | NY]);
  put(b, M.slate, [mW - 0.5, 0.15, mD - 0.5, mcU, roofY, mcW, PY]);

  // Structural piers along west (Pasaż Quadro) & east facades at the 1:100 drawing's structural grid
  const pierW = [-29.1, -24.5, -18.5, -12.5, -6.5, -0.5, 5.5, 11.5, 17.5, 23.5, 29.1];
  for (const w of pierW) {
    put(b, M.concrete, [0.42, gfTop, 0.42, mu0 + 0.25, 0, w, SIDES]);
    if (w >= -26.2) put(b, M.concrete, [0.42, gfTop, 0.42, mu1 - 0.25, 0, w, SIDES]);
  }

  // West elevation facing Pasaż Quadro (per city 1:100 elevation CC):
  // Three distinct upper-floor window groups separated by broad solid blank wall bays + solid north end bay
  {
    const fU = face('x', mu0, -1);
    const fG = face('x', mu0 + 0.6, -1);
    const upperGroups = [
      { w0: -23.5, w1: -14.5, divs: 3 }, // north 3-bay group
      { w0: -8.0, w1: 3.0, divs: 4 }, // centre 4-bay group
      { w0: 9.0, w1: 21.5, divs: 5 } // south 5-bay group
    ];
    for (const g of upperGroups) {
      const wc = (g.w0 + g.w1) / 2, span = g.w1 - g.w0;
      panel(b, M.glassLit, fU, rectOutline(span, 2.2), wc, 5.4, 0.035);
      put(b, M.darkMetal, fbox(fU, wc, span + 0.08, 5.33, 0.09, 0.105, 0.1, SIDES | PY));
      put(b, M.darkMetal, fbox(fU, wc, span + 0.08, 7.6, 0.09, 0.105, 0.1, SIDES | NY));
      put(b, M.darkMetal, fbox(fU, wc, span, 6.52, 0.08, 0.105, 0.1, SIDES)); // horizontal transom (per elevation CC)
      for (let i = 0; i <= g.divs; i++) {
        const mw = g.w0 + (span * i) / g.divs;
        put(b, M.darkMetal, fbox(fU, mw, 0.09, 5.4, 2.2, 0.055, 0.09, SIDES));
      }
    }
    // Ground floor along Pasaż Quadro: two museum entry door groups (north & south) + showcase glazing bays
    // separated by solid wall sections (per 1:100 elevation CC)
    const gfBays = [
      { w0: -23.8, w1: -19.2, kind: 'glass' },
      { w0: -17.8, w1: -13.2, kind: 'entry' }, // north museum entrance group
      { w0: -5.8, w1: -1.2, kind: 'glass' },
      { w0: 0.2, w1: 4.8, kind: 'glass' },
      { w0: 6.2, w1: 10.8, kind: 'entry' }, // south museum entrance group
      { w0: 12.2, w1: 16.8, kind: 'glass' },
      { w0: 18.2, w1: 21.5, kind: 'glass' }
    ];
    for (const bay of gfBays) {
      const wc = (bay.w0 + bay.w1) / 2, span = bay.w1 - bay.w0;
      if (bay.kind === 'entry') {
        panel(b, M.glassLit, fG, rectOutline(span, 2.95), wc, 0.48, 0.035);
        put(b, M.darkMetal, fbox(fG, wc, span - 0.09, 2.65, 0.1, 0.11, 0.1, SIDES)); // door transom
        for (const s of [-0.5, -0.18, 0.18, 0.5]) {
          put(b, M.darkMetal, fbox(fG, wc + s * span, 0.09, 0.48, 2.95, 0.06, 0.1, SIDES));
        }
      } else {
        panel(b, M.glassLit, fG, rectOutline(span, 2.8), wc, 0.62, 0.03);
        put(b, M.darkMetal, fbox(fG, wc, span + 0.08, 0.56, 0.08, 0.1, 0.08, SIDES | PY));
        put(b, M.darkMetal, fbox(fG, wc, span + 0.08, 3.42, 0.08, 0.1, 0.08, SIDES | NY));
        put(b, M.darkMetal, fbox(fG, wc, 0.07, 0.62, 2.8, 0.05, 0.08, SIDES));
      }
    }
  }

  // East elevation facing Domki Budnicze (rhythmic exhibition bays + service doors)
  {
    const fU = face('x', mu1, 1);
    const fG = face('x', mu1 - 0.6, 1);
    for (const [w0, w1] of [[-24.0, -14.0], [-9.0, 2.0], [7.0, 20.0]]) {
      const wc = (w0 + w1) / 2, span = w1 - w0;
      panel(b, M.glassLit, fU, rectOutline(span, 2.1), wc, 5.45, 0.035);
      for (const mw of spread(w0, w1, 5)) put(b, M.darkMetal, fbox(fU, mw, 0.08, 5.45, 2.1, 0.05, 0.09, SIDES));
      panel(b, M.glassLit, fG, rectOutline(span - 1.0, 2.7), wc, 0.65, 0.03);
    }
  }
  // North (-z) & south (+z) end facades
  {
    const fn = face('z', -29.45, -1);
    panel(b, M.glassLit, fn, rectOutline(nW - 2.6, 2.15), nUc, 5.45, 0.035);
    const fs = face('z', mw1, 1);
    // Sit the pane 3.5 cm proud of the recessed ground-floor core face (z = 29.15), not on it.
    panel(b, M.glassLit, fs, rectOutline(mW - 2.4, 2.75), mcU, 0.6, -0.265);
    panel(b, M.glassLit, fs, rectOutline(mW - 2.2, 2.15), mcU, 5.45, 0.035);
  }

  // Wider south-west wing (u: -7.05..-3.35, w: 21.95..29.45, height 8.4 m per lidar)
  {
    const su0 = -7.05, su1 = -3.35, sw0 = 21.95, sw1 = 29.45;
    const su = (su0 + su1) / 2, sw = (sw0 + sw1) / 2;
    const sW = su1 - su0, sD = sw1 - sw0;
    const sTop = 8.4;
    put(b, M.stoneGrey, [sW - 0.4, gfTop, sD - 0.6, su + 0.15, 0, sw, SIDES]);
    put(b, M.plasterWhite, [sW, sTop - gfTop - 0.35, sD, su, gfTop, sw, SIDES]);
    // Bands stop 1 cm short of the main body's band (u = -3.42) so their coplanar top faces never overlap.
    put(b, M.concrete, [sW - 0.16, 0.38, sD + 0.12, su, gfTop, sw, SIDES | PY | NY]);
    put(b, M.concrete, [sW - 0.16, 0.4, sD + 0.14, su, sTop - 0.4, sw, SIDES | PY | NY]);
    put(b, M.slate, [sW - 0.3, 0.12, sD - 0.3, su, sTop - 0.35, sw, PY]);
    const fw = face('x', su0, -1);
    panel(b, M.glassLit, fw, rectOutline(sD - 1.6, 2.1), sw, 5.4, 0.035);
    const fs = face('z', sw1, 1);
    panel(b, M.glassLit, fs, rectOutline(sW - 1.0, 2.1), su, 5.4, 0.035);
  }

  emit(obj, b);
  group.add(obj);
  collider(colliders, mu0, mu1, mw0, mw1, top);
  collider(colliders, nU0, nU1, -29.45, mw0, top);
  collider(colliders, -7.05, -3.35, 21.95, 29.45, 8.4);
  fitToSite([obj], site('Wielkopolskie Muzeum Wojskowe'), colliders, c0, { height: top });
}

// -------------------------------------------------------------------------------------------------------------------
// Galeria Miejska Arsenał (Stary Rynek 6): 1962 modernist 2-storey pavilion (Jan Cieśliński et al.; renovated 2024)
// facing Pasaż Quadro opposite Wielkopolskie Muzeum Wojskowe. OSM way 35273661 (14.9 × 57.4 m, ang −7.17°);
// 2024-09-17 GUGiK NMPT − NMT gives southern flat-roofed wing 8.7–8.9 m and northern gallery hall 9.8 m topped by
// three pitched/gabled transverse roof bays with crests at local w = −24, −17, −10 m (12.1 m) and troughs at
// w = −27.5, −20.5, −13.5, −6.5 m (9.8 m), corroborating the gable profile in the city's 1:100 elevation BB.
// East Pasaż Quadro elevation follows elevation BB and post-2024 renovation records (gallery entrance, tall curtain
// glazing bays, framed multimedia wall bay and solid end bays).
// -------------------------------------------------------------------------------------------------------------------
function buildArsenal({ group, colliders, M }) {
  const c0 = colliders.length;
  const obj = new THREE.Group();
  const b = parts(0.45);
  const gfTop = 3.8;
  const southTop = 8.9;
  const northBase = 9.8;
  const top = 12.1;

  // Southern flat-roofed 2-storey block: u -7.35..4.05 (11.4 m) × w -6.5..28.65 (35.15 m)
  const su0 = -7.35, su1 = 4.05, scU = (su0 + su1) / 2, sW = su1 - su0;
  const sw0 = -6.5, sw1 = 28.65, scW = (sw0 + sw1) / 2, sD = sw1 - sw0;
  put(b, M.stoneGrey, [sW - 1.2, gfTop, sD - 0.6, scU, 0, scW, SIDES]);
  put(b, M.granite, [sW - 1.0, 0.45, sD - 0.4, scU, 0, scW, SIDES | PY]);
  put(b, M.plasterWhite, [sW, southTop - gfTop - 0.35, sD, scU, gfTop, scW, SIDES]);
  put(b, M.concrete, [sW + 0.14, 0.42, sD + 0.14, scU, gfTop, scW, SIDES | PY | NY]);
  put(b, M.concrete, [sW + 0.18, 0.45, sD + 0.18, scU, southTop - 0.45, scW, SIDES | PY | NY]);
  put(b, M.slate, [sW - 0.5, 0.15, sD - 0.5, scU, southTop - 0.35, scW, PY]);

  const sPiers = [-6.0, -0.5, 5.0, 10.5, 16.0, 21.5, 28.2];
  for (const w of sPiers) {
    put(b, M.concrete, [0.4, gfTop, 0.4, su0 + 0.24, 0, w, SIDES]);
    if (w < 21.6) put(b, M.concrete, [0.4, gfTop, 0.4, su1 - 0.24, 0, w, SIDES]);
  }

  // East face of southern Arsenał block (Pasaż Quadro, per 1:100 elevation BB & 2024 renovation):
  // near-continuous divided upper glazing run (with vertical mullions and horizontal transoms) and recessed gallery
  // entrance / showcase glazing along the ground floor
  {
    const fU = face('x', su1, 1);
    const fG = face('x', su1 - 0.6, 1);
    // Upper glazing bays with both vertical mullions and horizontal transoms (per elevation BB)
    for (const [w0, w1, divs] of [[-5.6, -0.8, 3], [0.0, 9.8, 5], [10.6, 20.4, 5]]) {
      const wc = (w0 + w1) / 2, span = w1 - w0;
      panel(b, M.glassLit, fU, rectOutline(span, 2.35), wc, 5.3, 0.035);
      put(b, M.darkMetal, fbox(fU, wc, span + 0.08, 5.22, 0.09, 0.06, 0.1, SIDES | PY));
      put(b, M.darkMetal, fbox(fU, wc, span + 0.08, 7.65, 0.09, 0.06, 0.1, SIDES | NY));
      put(b, M.darkMetal, fbox(fU, wc, span, 6.52, 0.08, 0.055, 0.09, SIDES)); // horizontal transom
      for (let i = 0; i <= divs; i++) {
        put(b, M.darkMetal, fbox(fU, w0 + (span * i) / divs, 0.09, 5.3, 2.35, 0.055, 0.09, SIDES));
      }
    }
    // Ground floor: gallery glazing, main entrance door group (w = 0..4.6), and recessed display bays
    panel(b, M.glassLit, fG, rectOutline(4.4, 2.95), -3.2, 0.5, 0.03);
    panel(b, M.glassLit, fG, rectOutline(4.6, 3.0), 2.3, 0.45, 0.035); // main gallery entrance
    put(b, M.darkMetal, fbox(fG, 2.3, 4.7, 2.65, 0.1, 0.06, 0.1, SIDES));
    for (const mw of [0.0, 1.5, 3.1, 4.6]) put(b, M.darkMetal, fbox(fG, mw, 0.09, 0.45, 3.0, 0.06, 0.1, SIDES));
    panel(b, M.glassLit, fG, rectOutline(4.6, 2.85), 7.8, 0.55, 0.03);
    panel(b, M.glassLit, fG, rectOutline(4.6, 2.85), 13.3, 0.55, 0.03);
    panel(b, M.glassLit, fG, rectOutline(4.2, 2.85), 18.6, 0.55, 0.03);
  }
  // West face of southern Arsenał block (facing Odwach courtyard)
  {
    const fU = face('x', su0, -1);
    const fG = face('x', su0 + 0.6, -1);
    for (const [w0, w1] of [[-5.0, 4.5], [7.0, 16.0], [18.5, 26.5]]) {
      const wc = (w0 + w1) / 2, span = w1 - w0;
      panel(b, M.glassLit, fU, rectOutline(span, 2.1), wc, 5.45, 0.035);
      for (const mw of spread(w0, w1, 4)) put(b, M.darkMetal, fbox(fU, mw, 0.08, 5.45, 2.1, 0.05, 0.09, SIDES));
      panel(b, M.glassLit, fG, rectOutline(span - 0.8, 2.65), wc, 0.65, 0.03);
    }
  }
  {
    const fs = face('z', sw1, 1);
    panel(b, M.glassLit, fs, rectOutline(sW - 2.4, 2.8), scU, 0.58, -0.25);
    panel(b, M.glassLit, fs, rectOutline(sW - 2.0, 2.2), scU, 5.4, 0.035);
  }

  // South-east projecting wing (u: 4.05..7.45, w: 21.4..28.65, height 8.9 m):
  // Flat-roofed south wing with divided upper glazing and recessed ground-floor showcase glazing (per elevation BB)
  {
    const eu0 = 4.05, eu1 = 7.45, ew0 = 21.4, ew1 = 28.65;
    const eu = (eu0 + eu1) / 2, ew = (ew0 + ew1) / 2;
    const eW = eu1 - eu0, eD = ew1 - ew0;
    put(b, M.stoneGrey, [eW - 0.5, gfTop, eD - 0.5, eu - 0.25, 0, ew, SIDES]);
    put(b, M.plasterWhite, [eW, southTop - gfTop - 0.35, eD, eu, gfTop, ew, SIDES]);
    put(b, M.concrete, [eW + 0.12, 0.42, eD + 0.12, eu, gfTop, ew, SIDES | PY | NY]);
    put(b, M.concrete, [eW + 0.14, 0.45, eD + 0.14, eu, southTop - 0.45, ew, SIDES | PY | NY]);
    put(b, M.slate, [eW - 0.3, 0.12, eD - 0.3, eu, southTop - 0.35, ew, PY]);
    const fe = face('x', eu1, 1);
    const feG = face('x', eu1 - 0.48, 1);
    // Upper glazing bay with mullions & transom
    panel(b, M.glassLit, fe, rectOutline(eD - 1.4, 2.35), ew, 5.3, 0.035);
    put(b, M.darkMetal, fbox(fe, ew, eD - 1.32, 5.22, 0.09, 0.06, 0.1, SIDES | PY));
    put(b, M.darkMetal, fbox(fe, ew, eD - 1.32, 7.65, 0.09, 0.06, 0.1, SIDES | NY));
    put(b, M.darkMetal, fbox(fe, ew, eD - 1.4, 6.52, 0.08, 0.055, 0.09, SIDES));
    for (const mw of spread(ew0 + 0.7, ew1 - 0.7, 4)) {
      put(b, M.darkMetal, fbox(fe, mw, 0.09, 5.3, 2.35, 0.055, 0.09, SIDES));
    }
    // Recessed ground-floor showcase glazing bay with dark-metal framing
    panel(b, M.glassLit, feG, rectOutline(eD - 1.0, 2.85), ew, 0.55, 0.03);
    put(b, M.darkMetal, fbox(feG, ew, eD - 0.92, 0.48, 0.08, 0.05, 0.08, SIDES | PY));
    put(b, M.darkMetal, fbox(feG, ew, eD - 0.92, 3.4, 0.08, 0.05, 0.08, SIDES | NY));
    for (const mw of spread(ew0 + 0.5, ew1 - 0.5, 4)) {
      put(b, M.darkMetal, fbox(feG, mw, 0.08, 0.55, 2.85, 0.05, 0.08, SIDES));
    }
  }

  // Northern gallery hall (u: -7.1..5.5, w: -28.65..-6.5): 2-storey modernist base to 9.8 m + three symmetric
  // pitched/gabled transverse roof bays matching the 2024 lidar crests at w = -24, -17, -10 m (12.1 m) and troughs
  // at w = -27.5, -20.5, -13.5, -6.5 m (modeled 9.8 m), and the gable profile in elevation BB.
  // The gabled north end on Pasaż Quadro (east face, w = -28.2..-20.8) carries the 2024 cream perforated open-cell
  // concrete screen framing the recessed grey double-leaf gallery entrance door (per elevation BB & 2024 photo).
  const nu0 = -7.1, nu1 = 5.5, ncU = (nu0 + nu1) / 2, nW = nu1 - nu0;
  const nw0 = -28.65, nw1 = -6.5, ncW = (nw0 + nw1) / 2, nD = nw1 - nw0;
  put(b, M.stoneGrey, [nW - 1.2, gfTop, nD - 0.6, ncU, 0, ncW, SIDES]);
  put(b, M.granite, [nW - 1.0, 0.45, nD - 0.4, ncU, 0, ncW, SIDES | PY]);
  const nPiers = [-28.0, -23.5, -18.5, -13.5, -8.5];
  for (const w of nPiers) {
    put(b, M.concrete, [0.4, gfTop, 0.4, nu0 + 0.24, 0, w, SIDES]);
    if (w > -19.5) put(b, M.concrete, [0.4, gfTop, 0.4, nu1 - 0.24, 0, w, SIDES]);
  }
  put(b, M.plasterWhite, [nW, northBase - gfTop - 0.3, nD, ncU, gfTop, ncW, SIDES | PY]);
  put(b, M.concrete, [nW + 0.14, 0.42, nD + 0.14, ncU, gfTop, ncW, SIDES | PY | NY]);
  put(b, M.concrete, [nW + 0.18, 0.45, nD + 0.18, ncU, northBase - 0.45, ncW, SIDES | PY | NY]);
  // East & west gallery facades of the northern hall (tall divided gallery windows + north-end perforated screen/door)
  for (const [side, uWall, uGf] of [[-1, nu0, nu0 + 0.6], [1, nu1, nu1 - 0.6]]) {
    const fG = face('x', uGf, side);
    const fU = face('x', uWall, side);
    for (const [w0, w1, divs] of [[-26.5, -19.0, 3], [-17.8, -8.0, 4]]) {
      const wc = (w0 + w1) / 2, span = w1 - w0;
      if (side < 0 || w0 > -19.0) {
        panel(b, M.glassLit, fG, rectOutline(span - 0.4, 2.95), wc, 0.5, 0.03);
      }
      panel(b, M.glassLit, fU, rectOutline(span, 2.6), wc, 5.5, 0.035);
      put(b, M.darkMetal, fbox(fU, wc, span + 0.08, 5.42, 0.09, 0.06, 0.1, SIDES | PY));
      put(b, M.darkMetal, fbox(fU, wc, span + 0.08, 8.1, 0.09, 0.06, 0.1, SIDES | NY));
      put(b, M.darkMetal, fbox(fU, wc, span, 6.85, 0.08, 0.055, 0.09, SIDES)); // horizontal transom
      for (let i = 0; i <= divs; i++) {
        put(b, M.darkMetal, fbox(fU, w0 + (span * i) / divs, 0.09, 5.5, 2.6, 0.055, 0.09, SIDES));
      }
    }
  }
  // Gabled north end Pasaż Quadro entrance (east face u = nu1, w = -28.2..-20.8, below the north gable per BB):
  // cream perforated open-cell concrete screen framing the recessed grey double-leaf gallery entrance door
  {
    const sw0 = -28.2, sw1 = -20.8, swC = (sw0 + sw1) / 2, swD = sw1 - sw0;
    const doorW = swC;
    const feG = face('x', nu1 - 0.55, 1);
    const screenFace = face('x', nu1 - 0.42, 1);
    panel(b, M.glassLit, feG, rectOutline(swD - 0.3, 3.35), swC, 0.35, 0.02);
    put(b, M.stoneGrey, fbox(feG, doorW, 2.3, 0.25, 2.85, 0.14, 0.24, SIDES | PY)); // grey door frame surround
    panel(b, M.glassLit, feG, rectOutline(1.96, 2.55), doorW, 0.32, 0.28);
    put(b, M.darkMetal, fbox(feG, doorW, 0.09, 0.32, 2.55, 0.29, 0.06, SIDES)); // double-leaf centre stile
    put(b, M.darkMetal, fbox(feG, doorW, 2.0, 2.22, 0.08, 0.29, 0.06, SIDES)); // door transom
    for (const w of spread(sw0 + 0.15, sw1 - 0.15, 13)) {
      if (Math.abs(w - doorW) < 1.15) {
        put(b, M.plasterWhite, fbox(screenFace, w, 0.11, 3.12, 0.68, 0.21, 0.42, SIDES | PY | NY));
      } else {
        put(b, M.plasterWhite, fbox(screenFace, w, 0.11, 0.25, 3.55, 0.21, 0.42, SIDES | PY | NY));
      }
    }
    for (const y of [0.25, 0.82, 1.4, 1.98, 2.56, 3.12, 3.68]) {
      if (y < 3.05) {
        band(b, M.plasterWhite, screenFace, sw0 + 0.1, doorW - 1.12, y, 0.11, 0.42);
        band(b, M.plasterWhite, screenFace, doorW + 1.12, sw1 - 0.1, y, 0.11, 0.42);
      } else {
        band(b, M.plasterWhite, screenFace, sw0 + 0.1, sw1 - 0.1, y, 0.11, 0.42);
      }
    }
  }
  {
    const fn = face('z', nw0, -1);
    panel(b, M.glassLit, fn, rectOutline(nW - 2.6, 2.85), ncU, 0.55, -0.25);
    panel(b, M.glassLit, fn, rectOutline(nW - 2.2, 2.55), ncU, 5.55, 0.035);
  }

  // Three symmetric pitched transverse gallery roof bays: troughs at w = -27.5, -20.5, -13.5, -6.5 (y = 9.8 m),
  // crests at w = -24.0, -17.0, -10.0 (y = 12.1 m), matching the 0.5 m GUGiK NMPT profile and elevation BB
  const monU0 = nu0 + 0.35, monU1 = nu1 - 0.35;
  const roofBays = [[-27.5, -24.0, -20.5], [-20.5, -17.0, -13.5], [-13.5, -10.0, -6.5]];
  for (const [zN, zPeak, zS] of roofBays) {
    // North roof slope (zN, 9.8 -> zPeak, 12.1) with inset glazed gallery skylight band (per 2024 interior photo)
    put(b, M.zinc, {
      poly: [[monU0, northBase, zN], [monU1, northBase, zN], [monU1, top, zPeak], [monU0, top, zPeak]],
      n: [0, 0.85, -0.52]
    });
    const skU0 = monU0 + 1.0, skU1 = monU1 - 1.0;
    const skY0 = northBase + 0.42, skY1 = top - 0.35;
    const skZ0 = zN + (zPeak - zN) * ((skY0 - northBase) / (top - northBase));
    const skZ1 = zN + (zPeak - zN) * ((skY1 - northBase) / (top - northBase));
    put(b, M.glassLit, {
      poly: [
        [skU0, skY0 + 0.03, skZ0 - 0.02],
        [skU1, skY0 + 0.03, skZ0 - 0.02],
        [skU1, skY1 + 0.03, skZ1 - 0.02],
        [skU0, skY1 + 0.03, skZ1 - 0.02]
      ],
      n: [0, 0.85, -0.52],
      uv: [++_litPaneId, 0.45]
    });
    put(b, M.zinc, {
      poly: [[monU0, top, zPeak], [monU1, top, zPeak], [monU1, northBase, zS], [monU0, northBase, zS]],
      n: [0, 0.85, 0.52]
    });
    // Convex triangular concrete gable ends at west (monU0) and east (monU1, facing Pasaż Quadro)
    put(b, M.concrete, { poly: [[monU0, northBase, zN], [monU0, northBase, zS], [monU0, top, zPeak]], n: [-1, 0, 0] });
    put(b, M.concrete, { poly: [[monU1, northBase, zS], [monU1, northBase, zN], [monU1, top, zPeak]], n: [1, 0, 0] });
    // Small triangular clerestory glass insert on the east gable facing Pasaż Quadro
    panel(b, M.glassLit, face('x', monU1, 1), [[-1.6, 0.25], [1.6, 0.25], [0, 1.55]], zPeak, northBase, 0.04);
  }

  emit(obj, b);
  group.add(obj);
  collider(colliders, nu0, nu1, nw0, nw1, top);
  collider(colliders, su0, su1, sw0, sw1, southTop);
  collider(colliders, 4.05, 7.45, 21.4, 28.65, southTop);
  fitToSite([obj], site('Galeria Miejska Arsenał'), colliders, c0, { height: top });
}

function buildRynekLandmarks(ctx) {
  // Three façade pastels for the Domki Budnicze (the shared plasters give pink, ochre, cream and white): mint, pale
  // blue and lilac, from the post-1953 polychromy
  const std = (color) => new THREE.MeshStandardNodeMaterial({ color, roughness: 0.84 });
  const pastels = [std(0xb8d4b0), std(0xa9c4d8), std(0xc8b4d0)];
  const update = buildRatusz(ctx);
  buildDomkiBudnicze(ctx, pastels);
  buildWiezaWojtowska(ctx);
  buildWagaMiejska(ctx);
  buildOdwach(ctx);
  buildMuzeumWojskowe(ctx);
  buildArsenal(ctx);
  return update;
}

export { buildRynekLandmarks, buildArcadedHouseRow };
