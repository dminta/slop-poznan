import * as THREE from 'three/webgpu';
import { fitToSite, box, cylinder, prism, profileSlab, collider, site } from './landmark-kit.js';
import { createBaltykDisco } from './baltyk-disco.js';

// js/landmarks-towers.js
// Poznań's post-war and contemporary high-rises: MVRDV's Bałtyk at Rondo Kaponiera, the Collegium Altum of the
// Uniwersytet Ekonomiczny, the Plac Andersa cluster (Andersia Tower, AND2, Poznań Financial Centre, Novotel), Nowy
// Rynek E on Wierzbięcice and the 1970s Delta office block on Towarowa.
//
// Plans come from the OpenStreetMap building and building:part outlines (way ids in the comments), transformed into
// each site's local frame (local x = site u, local z = site w), so the masses stand where they really are on the lot.
// Those sites are modelled at real size and fitted with `horizontal: 1` and an `offset` that puts the model's box
// centre back where it sits inside the outline's box (fitToSite centres the model's box on the site centre).

// The local box centre of a group's parts, as fitToSite measures it: the `offset` that keeps a model drawn in the
// site's own (u, w) frame where it was drawn
function frameOffset(obj) {
  obj.updateMatrixWorld(true);
  const c = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
  return [c.x, c.z];
}

// -------------------------------------------------------------------------------------------------------------------
// Bałtyk (MVRDV with Natkaniec Ruczkowski, 2017): 16 office storeys + a roof restaurant, 67 m, 3.94 m a level over the
// 17 levels OSM tags. The floors are offset diagonally, so the tower reads differently from every side: a broad
// staircase of terraces descending south-west to 5 storeys at the southern tip, a smaller staircase down to 11 storeys at
// the north-west tip, and towards Rondo Kaponiera (north-east) inverted stairs: the full-height corner is cut away from
// below by 2–8 levels, so the building leans out over the roundabout. Dark glass-fibre concrete with a tight grid of
// small windows. Each row is [top level, bottom level, plan [x, z]]: the building:part ways 1266226545–1266226584 of
// way 490881244, mapped into the site frame (local +x faces ESE, +z SSW; the roundabout is at -z / +x).
// -------------------------------------------------------------------------------------------------------------------
const BALTYK_LEVEL = 67 / 17;
const BALTYK_PARTS = [
  // The full-height core
  [17, 0, [[-12.2, -14.1], [-0.6, -32.6], [6.6, -12.8], [-12.1, 2.1]]],
  // North-west staircase down to the northern tip
  [16, 0, [[-2.5, -33.7], [-0.6, -32.6], [-12.2, -14.1], [-12.2, -18.1]]],
  [15, 0, [[-4.3, -34.7], [-2.5, -33.7], [-12.2, -18.1], [-12.2, -22.2]]],
  [14, 0, [[-6.2, -35.8], [-4.3, -34.7], [-12.2, -22.2], [-12.2, -26.2]]],
  [13, 0, [[-8.0, -36.8], [-6.2, -35.8], [-12.2, -26.2], [-12.2, -30.4]]],
  [12, 0, [[-10.0, -37.9], [-8.0, -36.8], [-12.2, -30.4], [-12.2, -34.5]]],
  [11, 0, [[-12.2, -38.5], [-11.7, -38.9], [-10.0, -37.9], [-12.2, -34.5]]],
  // South-west staircase: diagonal terraces 4 m deep, 16 → 5 levels
  [16, 0, [[-12.1, 2.1], [6.6, -12.8], [7.7, -9.7], [-12.1, 6.2]]],
  [15, 0, [[-12.1, 6.2], [7.7, -9.7], [8.9, -6.3], [-11.2, 9.8]]],
  [14, 0, [[-11.2, 9.8], [8.9, -6.3], [10.0, -3.1], [-10.4, 13.1]]],
  [13, 0, [[-10.4, 13.1], [10.0, -3.1], [11.3, 0.3], [-9.4, 16.6]]],
  [12, 0, [[-8.6, 19.9], [-9.4, 16.6], [11.3, 0.3], [12.4, 3.6]]],
  [11, 0, [[-8.6, 19.9], [12.4, 3.6], [12.4, 7.9], [-7.6, 23.9]]],
  [10, 0, [[-7.6, 23.9], [12.4, 7.9], [12.4, 12.2], [-6.7, 27.3]]],
  [9, 0, [[-6.7, 27.3], [12.4, 12.2], [12.4, 16.4], [-5.9, 30.7]]],
  [8, 0, [[-5.9, 30.7], [12.4, 16.4], [12.4, 20.8], [-5.0, 34.2]]],
  [7, 0, [[-5.0, 34.2], [12.4, 20.8], [12.4, 25.0], [1.4, 33.4], [-8.5, 36.1], [-12.4, 20.9], [-8.6, 19.9]]],
  [6, 0, [[-4.0, 38.0], [-7.8, 38.9], [-8.5, 36.1], [1.4, 33.4], [12.4, 25.0], [12.4, 29.4], [4.3, 35.8]]],
  [5, 0, [[4.3, 35.8], [12.4, 29.4], [12.4, 33.6]]],
  // North-east corner over the roundabout: full height, cut away from below by 2 → 8 levels towards the corner
  [17, 2, [[1.3, -31.5], [7.7, -13.7], [6.6, -12.8], [-0.6, -32.6]]],
  [17, 3, [[3.3, -30.3], [9.0, -14.7], [7.7, -13.7], [1.3, -31.5]]],
  [17, 4, [[5.2, -29.2], [10.1, -15.6], [9.0, -14.7], [3.3, -30.3]]],
  [17, 5, [[7.1, -28.1], [11.3, -16.5], [10.1, -15.6], [5.2, -29.2]]],
  [17, 6, [[9.0, -27.1], [12.4, -17.4], [11.3, -16.5], [7.1, -28.1]]],
  [17, 7, [[10.9, -26.0], [12.4, -21.8], [12.4, -17.4], [9.0, -27.1]]],
  [17, 8, [[10.9, -26.0], [12.4, -21.8], [12.4, -25.1]]],
  // East side, between the corner and the south staircase: stepped both from above and below
  [16, 2, [[7.7, -13.7], [8.8, -10.7], [7.7, -9.7], [6.6, -12.8]]],
  [16, 3, [[9.0, -14.7], [10.0, -11.7], [8.8, -10.7], [7.7, -13.7]]],
  [16, 4, [[10.1, -15.6], [11.2, -12.6], [10.0, -11.7], [9.0, -14.7]]],
  [16, 5, [[11.3, -16.5], [12.4, -13.6], [11.2, -12.6], [10.1, -15.6]]],
  [16, 6, [[12.4, -17.4], [12.4, -13.6], [11.3, -16.5]]],
  [15, 2, [[8.8, -10.7], [10.0, -7.3], [8.9, -6.3], [7.7, -9.7]]],
  [15, 3, [[10.0, -11.7], [11.3, -8.2], [10.0, -7.3], [8.8, -10.7]]],
  [15, 4, [[11.2, -12.6], [12.4, -9.2], [11.3, -8.2], [10.0, -11.7]]],
  [15, 5, [[12.4, -13.6], [12.4, -9.2], [11.2, -12.6]]],
  [14, 2, [[10.0, -7.3], [11.2, -4.1], [10.0, -3.2], [8.9, -6.3]]],
  [14, 3, [[11.3, -8.2], [12.4, -5.1], [11.2, -4.1], [10.0, -7.3]]],
  [14, 4, [[12.4, -9.2], [12.4, -5.1], [11.3, -8.2]]],
  [13, 2, [[12.4, -0.6], [11.2, -4.1], [10.0, -3.2], [11.3, 0.3]]],
  [13, 3, [[12.4, -5.1], [12.4, -0.6], [11.2, -4.1]]],
  [12, 2, [[11.3, 0.3], [12.4, -0.6], [12.4, 3.6]]]
];

// The party room (docs/world.md "Bałtyk 14th-floor disco"). Floors count from the ground floor = 0, so level n's floor
// slab is at n × BALTYK_LEVEL (the "15th-floor terrace" camera stands on the 59.1 m deck of n = 15): the 14th floor
// spans 55.2–59.1 m. Its glazing is the south-south-east riser of the [15, 0] part (BALTYK_PARTS[8]) above the
// roof deck of the [14, 0] part, 3.4 m deep: of every riser that is exposed at that level (the stair risers face
// 154° from north, the short west ends 270°), it is the one that faces the Targi, whose Iglica lies at bearing 204°
// from the tower (50° off; the west ends are 66° off). The room reaches back across the [16, 0] strip to the core's
// glazing wall, so it is 6.4 m deep, and it fills 5…21 m of the riser's 25.7 m, leaving opaque curtain wall at both ends.
const BALTYK_DISCO_FLOOR = 14;
const BALTYK_DISCO_PART = 8; // [15, 0, ...]: its SE edge (plan[2] → plan[3]) is the glazing
const BALTYK_DISCO_NEIGHBOUR = 7; // [16, 0, ...]: the strip behind it, opened on the same level
const BALTYK_DISCO_CORE = 0; // the full-height core, whose south-east wall closes the room
const BALTYK_DISCO_SPAN = [5, 21]; // metres along the glazing from plan[3]
const ROOF_SLAB = 0.45;

// The room frame in the model's local coordinates: origin (plan[3] of the party part, at the ground), x along the
// glazing (towards plan[2]), z out of the glass (the room is at z < 0), `yaw` the rotation about y that takes the
// room's x to the model's, and the room's extent in that frame
function baltykDiscoFrame() {
  const plan = BALTYK_PARTS[BALTYK_DISCO_PART][2];
  const a = plan[3];
  const b = plan[2];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const e = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const n = [-e[1], e[0]]; // out of the glass: the room's +z
  // Depth: from the glazing back to the core's south-east wall (its edge plan[2] → plan[3]), less 0.15 m
  const core = BALTYK_PARTS[BALTYK_DISCO_CORE][2][2];
  let depth = Infinity;
  for (const s of BALTYK_DISCO_SPAN) {
    const q = [a[0] + e[0] * s, a[1] + e[1] * s];
    depth = Math.min(depth, (q[0] - core[0]) * n[0] + (q[1] - core[1]) * n[1]);
  }
  depth -= 0.15;
  const L = BALTYK_LEVEL;
  return {
    origin: a,
    edge: e,
    normal: n,
    length: len,
    yaw: Math.atan2(-e[1], e[0]),
    room: {
      x0: BALTYK_DISCO_SPAN[0],
      x1: BALTYK_DISCO_SPAN[1],
      depth,
      floorY: BALTYK_DISCO_FLOOR * L,
      ceilY: (BALTYK_DISCO_FLOOR + 1) * L - ROOF_SLAB
    }
  };
}

// A thin wall slab along a → b, 0.3 m thick on the inside of the plan, from y for h
function wallSlab(obj, a, b, y, h, material, plan) {
  let cx = 0;
  let cz = 0;
  for (const [px, pz] of plan) {
    cx += px / plan.length;
    cz += pz / plan.length;
  }
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let nx = -(b[1] - a[1]) / len;
  let nz = (b[0] - a[0]) / len;
  if ((cx - a[0]) * nx + (cz - a[1]) * nz > 0) {
    nx = -nx;
    nz = -nz;
  }
  const t = 0.3;
  prism(obj, [a, b, [b[0] - nx * t, b[1] - nz * t], [a[0] - nx * t, a[1] - nz * t]], h, material, 0, y, 0);
}

function buildBaltyk(obj, M) {
  const L = BALTYK_LEVEL;
  const frame = baltykDiscoFrame();
  const deck = BALTYK_DISCO_FLOOR * L;
  const soffit = (BALTYK_DISCO_FLOOR + 1) * L;
  BALTYK_PARTS.forEach(([top, bottom, plan], idx) => {
    const y0 = bottom * L;
    const y1 = top * L;
    // Glazed walls (the curtain shader's world-space grid of small windows), a dark terrace deck / roof slab on top
    // and, where the floor is cut away from below, a dark soffit under the overhang
    if (idx === BALTYK_DISCO_PART || idx === BALTYK_DISCO_NEIGHBOUR) {
      // The party storey is cut out of these two parts: walls only on the edges that are exposed, no south-east wall
      // where the room is (the glazing and the opening's day wall live in baltyk-disco.js)
      prism(obj, plan, deck - y0, M.facade.glassDark, 0, y0, 0);
      const slice = idx === BALTYK_DISCO_PART ? soffit - ROOF_SLAB - deck : soffit - deck;
      wallSlab(obj, plan[3], plan[0], deck, slice, M.facade.glassDark, plan); // the short south-west end
      if (idx === BALTYK_DISCO_PART) {
        const [s0, s1] = BALTYK_DISCO_SPAN;
        const at = (s) => [frame.origin[0] + frame.edge[0] * s, frame.origin[1] + frame.edge[1] * s];
        wallSlab(obj, plan[3], at(s0), deck, slice, M.facade.glassDark, plan);
        wallSlab(obj, at(s1), plan[2], deck, slice, M.facade.glassDark, plan);
      } else {
        prism(obj, plan, y1 - soffit - ROOF_SLAB, M.facade.glassDark, 0, soffit, 0);
      }
    } else {
      const glassY0 = bottom > 0 ? y0 + 0.6 : y0;
      prism(obj, plan, y1 - glassY0 - 0.45, M.facade.glassDark, 0, glassY0, 0);
    }
    prism(obj, plan, 0.45, M.granite, 0, y1 - 0.45, 0);
    if (bottom > 0) prism(obj, plan, 0.6, M.darkMetal, 0, y0, 0);
  });
  // Terrace balustrades: a glass band 1.1 m tall along the low edge of each south-west terrace (its longest edge
  // facing down the stairs, +x +z)
  for (let i = 7; i < 18; i++) {
    const [top, , plan] = BALTYK_PARTS[i];
    let best = null;
    let bestDot = -Infinity;
    for (let k = 0; k < plan.length; k++) {
      const a = plan[k];
      const b = plan[(k + 1) % plan.length];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 6) continue;
      const dot = (a[0] + b[0]) * 0.62 + (a[1] + b[1]) * 0.78;
      if (dot > bestDot) {
        bestDot = dot;
        best = [a, b];
      }
    }
    railing(obj, best[0], best[1], top * L, M.glass);
  }
}

// A thin glass balustrade from a to b ([x, z]) standing at y
function railing(obj, a, b, y, material) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  box(obj, len, 1.1, 0.08, material, (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, -Math.atan2(dz, dx));
}

// Vertical fins every `step` m along the wall line a → b ([x, z]), w thick and d deep, centred on the line (half buried
// in the wall), standing from y for h: the louvres and mullion fins of the curtain walls
function finRow(obj, a, b, y, h, step, w, d, material) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(len / step));
  const ry = -Math.atan2(dz, dx);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    box(obj, w, h, d, material, a[0] + dx * t, y, a[1] + dz * t, ry);
  }
}

// A plan ([x, z] points) pushed out by about k metres from its vertex centroid: spandrel bands proud of the glazing
function inflate(plan, k) {
  let cx = 0;
  let cz = 0;
  for (const [x, z] of plan) {
    cx += x / plan.length;
    cz += z / plan.length;
  }
  return plan.map(([x, z]) => {
    const r = Math.hypot(x - cx, z - cz) || 1;
    return [x + ((x - cx) / r) * k, z + ((z - cz) / r) * k];
  });
}

function buildTowerLandmarks({ group, dynamic, colliders, M }) {
  // ---------------------------------------------------------------------------------------------------------------
  // Bałtyk, 67 m (pl.wikipedia, MVRDV): see BALTYK_PARTS
  // ---------------------------------------------------------------------------------------------------------------
  let disco = null;
  {
    const c0 = colliders.length;
    const obj = new THREE.Group();
    buildBaltyk(obj, M);
    group.add(obj);
    // The levels that reach the ground: core, both staircases (the overhangs over the roundabout stay walkable)
    collider(colliders, -12.2, -1, -36, 6, 67);
    collider(colliders, -1, 6.6, -32, 0, 67);
    collider(colliders, -9, 12.4, 0, 33, 40);
    collider(colliders, 6.6, 12.4, -10, 0, 50);
    collider(colliders, -8, 6, 33, 38.5, 20);
    fitToSite([obj], site('Bałtyk'), colliders, c0, { height: 67, horizontal: 1, offset: frameOffset(obj) });

    // The 14th-floor party (baltyk-disco.js): an animated, hide-by-day part, so it lives in the dynamic root and takes
    // the tower's fitted transform (scale 1: the model is as tall as the real 67 m, drawn at real size)
    if (dynamic) {
      const frame = baltykDiscoFrame();
      disco = createBaltykDisco({ room: frame.room, dayMaterial: M.facade.glassDark });
      disco.group.position.set(frame.origin[0], 0, frame.origin[1]);
      disco.group.rotation.y = frame.yaw;
      const mount = new THREE.Group();
      mount.name = 'BaltykDiscoMount';
      mount.add(disco.group);
      mount.position.copy(obj.position);
      mount.quaternion.copy(obj.quaternion);
      mount.scale.copy(obj.scale);
      dynamic.add(mount);
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Collegium Altum (Uniwersytet Ekonomiczny, 1977–1991): a 4-storey, 16 m library and lecture podium filling the whole
  // lot, and on its north-east half a ~30 × 29 m teaching tower of 19 storeys to 67.7 m: ribbon windows between 1.7 m
  // bands of red metal panels (pl.wikipedia), a 10.75 m solid crown of plant floors to 78.45 m and the 25 m antenna mast
  // (lifted in by helicopter in 1983) to 103.35 m. Heights and the band levels are the building:part ways 239809212–
  // 239809228 (height / min_height); local -z faces NNE (Niezłomnych), +x ESE (Powstańców Wielkopolskich).
  // ---------------------------------------------------------------------------------------------------------------
  {
    const c0 = colliders.length;
    const obj = new THREE.Group();
    // Podium: a box under the tower half and the bevelled west half cut on the diagonal
    box(obj, 28.9, 16, 45.6, M.facade.concrete, 14.2, 0, 0.4);
    prism(obj, [[0, -22.1], [-17.5, -21.8], [-19.5, -20.4], [-21.6, -23.2], [-25.4, -20.3], [-23.4, -17.5],
      [-28.8, -13.5], [-1.6, 23.2], [0, 23.2]], 16, M.facade.concrete, 0, 0, 0);
    box(obj, 29, 0.6, 46, M.concrete, 14.2, 16, 0.4);
    // The library's skylight lanterns on the podium roof (16 → 20 m), two grids: square to the podium edges in the
    // east half, turned 55° along the diagonal wing in the west
    const LANTERNS = [[-1, 21.9], [11.3, 15.8], [-10.55, -5.75], [-4.55, -11.5], [23.5, 21.8], [23.5, 9.65],
      [-4.75, -5.55], [-10.45, -11.7], [11.1, 21.95], [17.4, 15.75], [17.3, 9.55], [23.5, 15.7], [5.1, 9.5],
      [5.1, 21.95], [17.3, 21.85], [11.25, 9.5]];
    for (const [x, z] of LANTERNS) {
      box(obj, 5, 3.2, 5.3, M.concrete, x, 16, z);
      box(obj, 4.4, 0.8, 4.7, M.glass, x, 19.2, z);
    }
    const TURNED_LANTERNS = [[-13.6, 15.65], [-8.6, 12.15], [-17.2, 11.05], [-19.3, -2.15], [-24.3, 1.45], [-15.8, 2.75],
      [-12.2, 7.45], [-22.65, -6.85], [-20.8, 6.35]];
    for (const [x, z] of TURNED_LANTERNS) {
      box(obj, 4.9, 3.2, 5.4, M.concrete, x, 16, z, -0.96);
      box(obj, 4.3, 0.8, 4.8, M.glass, x, 19.2, z, -0.96);
    }
    // Tower: dark ribbon glazing, the red panel bands every 3.4 m, then the solid crown
    const TX = 14.6;
    const TZ = -9.1;
    box(obj, 29.6, 51.7, 28.6, M.glass, TX, 16, TZ);
    for (let y = 20; y < 66; y += 3.42) box(obj, 30.1, 1.7, 29.1, M.brick, TX, y, TZ);
    box(obj, 30.1, 1.7, 29.1, M.brick, TX, 16, TZ);
    box(obj, 30.1, 10.75, 29.1, M.brick, TX, 67.7, TZ);
    // Corner piers in the red cladding, chamfered in plan on the real tower
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) box(obj, 1.6, 62.45, 1.6, M.brick, TX + sx * 14.3, 16, TZ + sz * 13.8, Math.PI / 4);
    }
    // The crown's dark louvre band and the antenna mast on its roof, off-centre where the OSM node puts it
    box(obj, 30.3, 2.4, 29.3, M.darkMetal, TX, 72.5, TZ);
    cylinder(obj, 1.4, 1.6, 3, 8, M.steel, 14.7, 78.45, -9);
    cylinder(obj, 0.25, 0.9, 21.9, 6, M.steel, 14.7, 81.45, -9);
    group.add(obj);
    collider(colliders, 0, 28.6, -22.4, 23.2, 16);
    collider(colliders, -24, 0, -21, 8, 16);
    collider(colliders, -0.2, 29.4, -23.4, 5, 78.45);
    fitToSite([obj], site('Collegium Altum'), colliders, c0, { height: 103.35, horizontal: 1, offset: frameOffset(obj) });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Andersia Tower (Sipiński, 2007): a 53 × 30 m blue-glass slab of 21 storeys (the IBB Andersia hotel below, offices
  // above), 84 m to the roof and 102.1 m with its crown (pl.wikipedia; building:part way 436542397 gives the slab's
  // plan and the 84 m). The crown is a slanted glass screen rising towards Plac Andersa's corner, with a mast at its
  // peak. The SSW half of the lot is the low conference / banquet wing (3 storeys, estimated). Local -z faces NNE.
  // ---------------------------------------------------------------------------------------------------------------
  {
    const c0 = colliders.length;
    const obj = new THREE.Group();
    box(obj, 46.5, 84, 29.7, M.facade.glassBlue, 3.35, 0, -16.45);
    box(obj, 3.8, 80.2, 18.8, M.facade.glassBlue, -21.7, 0, -11);
    box(obj, 2.9, 14, 3.9, M.facade.glassBlue, 27.95, 0, -3.55);
    // Mullion fins on the long faces and light stone piers at the slab's four corners
    finRow(obj, [-19.9, -31.3], [26.6, -31.3], 0, 84, 3.1, 0.25, 0.7, M.steel);
    finRow(obj, [-19.9, -1.6], [26.6, -1.6], 14, 70, 3.1, 0.25, 0.7, M.steel);
    for (const x of [-20.2, 26.9]) {
      for (const z of [-30.9, -2]) box(obj, 1.8, 84.6, 1.8, M.stoneGrey, x, 0, z);
    }
    // Low wing: hotel conference centre and the arcade along the square
    box(obj, 58.8, 14, 31.2, M.facade.glassBlue, 0, 0, 14.0);
    box(obj, 26.7, 14, 1.8, M.facade.glassBlue, -14.9, 0, 30.4);
    box(obj, 59.4, 0.8, 31.8, M.stoneGrey, 0, 14, 14.0);
    // Crown: a glass screen over the plant floors, sloping up from 88 m at the west end to 98 m at the east, and the mast
    box(obj, 44, 4, 27, M.darkMetal, 3.35, 84, -16.45);
    profileSlab(obj, [[-19.9, 84], [26.6, 84], [26.6, 98], [-19.9, 88]], 29.7, M.facade.glassBlue, 0, 0, -16.45);
    profileSlab(obj, [[-20.4, 84], [27.1, 84], [27.1, 98.4], [-20.4, 88.4], [-20.4, 87.6], [26.1, 97.4], [26.1, 84.6]],
      30.3, M.steel, 0, 0, -16.45);
    cylinder(obj, 0.15, 0.5, 4.1, 6, M.steel, 24.6, 98, -16.45);
    group.add(obj);
    collider(colliders, -23.6, 29.4, -31.3, -1.6, 84);
    collider(colliders, -29.4, 29.4, -1.6, 31.3, 14);
    fitToSite([obj], site('Andersia'), colliders, c0, { height: 102.1, horizontal: 1, offset: frameOffset(obj) });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // AND2 (Andersia Silver, Sipiński, topped out 2023, opened 2025): Poznań's tallest building, 26 storeys and 116 m
  // (OSM height, the developer's figure). Two interlocking silver-glass volumes, as the outline's two cut corners
  // suggest: the longer SSW block runs to the full height under a crown screen, the NNE block stops four storeys lower.
  // Local -z faces NNE (towards Andersia's square), +x ESE.
  // ---------------------------------------------------------------------------------------------------------------
  {
    const c0 = colliders.length;
    const obj = new THREE.Group();
    box(obj, 35.3, 106, 59.8, M.facade.glassBlue, -1.95, 0, 3.9);
    box(obj, 27.2, 92, 37.6, M.facade.glassBlue, 6.0, 0, -14.9);
    // Ground-floor double-height lobby set back under the slab, steel fins up every face
    finRow(obj, [-19.6, 33.8], [15.7, 33.8], 0, 106, 3.0, 0.3, 0.8, M.steel);
    finRow(obj, [-19.6, -26], [-19.6, 33.8], 0, 106, 3.0, 0.3, 0.8, M.steel);
    finRow(obj, [15.7, 3.9], [15.7, 33.8], 0, 106, 3.0, 0.3, 0.8, M.steel);
    finRow(obj, [-7.6, -33.7], [19.6, -33.7], 0, 92, 3.0, 0.3, 0.8, M.steel);
    finRow(obj, [19.6, -33.7], [19.6, 3.9], 0, 92, 3.0, 0.3, 0.8, M.steel);
    // Terrace roof of the lower block, crown screen and plant on the tower roof
    box(obj, 27.6, 1.2, 38, M.steel, 6.0, 92, -14.9);
    box(obj, 35.8, 1.2, 60.3, M.steel, -1.95, 106, 3.9);
    box(obj, 34.8, 8.75, 59.3, M.facade.glassBlue, -1.95, 107.2, 3.9);
    box(obj, 35.6, 0.6, 60.1, M.steel, -1.95, 115.4, 3.9);
    group.add(obj);
    collider(colliders, -19.6, 15.7, -26, 33.8, 106);
    collider(colliders, -7.6, 19.6, -33.7, 3.9, 92);
    fitToSite([obj], site('AND2'), colliders, c0, { height: 116, horizontal: 1, offset: frameOffset(obj) });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Poznań Financial Centre (Poznańskie Centrum Finansowe, 2001): a 20-storey green-glass office tower, 91 m with its
  // crown (pl.wikipedia), on the NNE half of the lot, its ESE end a curved glass prow (building:part way 436556639;
  // its last 6 m past the main outline is cut back here). The SSW half is a lower office wing (12 storeys, estimated).
  // The crown: two set-back plant storeys and a barrel-vaulted glass crest along the tower. Local -z faces NNE.
  // ---------------------------------------------------------------------------------------------------------------
  {
    const c0 = colliders.length;
    const obj = new THREE.Group();
    const TOWER = [[-6.1, -2.9], [-6.1, 1.0], [17.0, 1.2], [21.9, 0.7], [27.2, -0.3], [31.4, -1.9], [31.4, -25.2],
      [-5.9, -25.2], [-5.9, -18.8], [-15.1, -18.8], [-15.2, -9.4], [-5.9, -9.4]];
    prism(obj, TOWER, 76, M.facade.glassGreen, 0, 0, 0);
    prism(obj, inflate(TOWER, 0.3), 1.0, M.steel, 0, 76, 0);
    // Rear wing: three axis-aligned blocks following the main outline south of the tower
    box(obj, 50.3, 44, 21.4, M.facade.glassGreen, 3.9, 0, 12.7);
    box(obj, 23.1, 44, 6, M.facade.glassGreen, -17.65, 0, 0);
    box(obj, 27.6, 44, 3, M.facade.glassGreen, 7.8, 0, 22.4);
    box(obj, 58.4, 0.8, 27, M.steel, 0, 44, 10.5);
    // Set-back plant storeys, then the crest: a barrel vault in plan along x, 24 m across, springing at 85 m
    box(obj, 32, 9, 20, M.facade.glassGreen, 8, 77, -12.2);
    const arc = [];
    for (let i = 0; i <= 12; i++) {
      const t = (i / 12) * Math.PI;
      arc.push([Math.cos(t) * 12.5, 86 + Math.sin(t) * 5]);
    }
    profileSlab(obj, arc, 30, M.facade.glassGreen, 8, 0, -12.2, Math.PI / 2);
    box(obj, 32.6, 0.8, 26.2, M.steel, 8, 85.4, -12.2);
    finRow(obj, [-5.9, -25.2], [31.4, -25.2], 0, 76, 3.4, 0.25, 0.6, M.steel);
    group.add(obj);
    collider(colliders, -15.2, 31.4, -25.2, 1, 76);
    collider(colliders, -29.2, 29, -3, 24, 44);
    fitToSite([obj], site('Poznań Financial Centre'), colliders, c0,
      { height: 91, horizontal: 1, offset: frameOffset(obj) });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Novotel Poznań Centrum (the 1974 Hotel Poznań, large-panel concrete): a pinwheel tower of four ~16 m wings round a
  // core, 19 storeys, 68 m to the architectural top / plant floor (CTBUH, Urbanity; the GUGiK lidar puts the wings at
  // 64 m and the plant roof at 68 m; docs/observations/landmark-heights-2026-11-03.md), standing in the
  // SSW part of a lot whose NNE two-thirds is the 2-storey podium and car park deck in front of the hotel. The wings are
  // modelled as boxes so the windows line up in whole bays. Local -z faces NNE, +x ESE.
  // ---------------------------------------------------------------------------------------------------------------
  {
    const c0 = colliders.length;
    const obj = new THREE.Group();
    const H = 64;
    const WINGS = [
      [4.3, 21.5, -8.7, 14.2], // NNE wing
      [-21.8, 0.4, 8.6, 25.5], // WNW wing
      [0.4, 16.7, 12.7, 29.2], // core
      [14.6, 35.2, 18.4, 34.0], // ESE wing
      [-4.9, 11.0, 29.2, 49.5] // SSW wing
    ];
    for (const [x0, x1, z0, z1] of WINGS) {
      box(obj, x1 - x0, H, z1 - z0, M.facade.concrete, (x0 + x1) / 2, 0, (z0 + z1) / 2);
      box(obj, x1 - x0 + 0.6, 0.8, z1 - z0 + 0.6, M.concrete, (x0 + x1) / 2, H, (z0 + z1) / 2);
    }
    // The plant storey on the core, and the stair shafts at the wing ends in bare concrete
    box(obj, 14, 4, 14, M.concrete, 8.5, H, 21);
    box(obj, 2.4, H + 1.2, 6, M.concrete, 35.6, 0, 26);
    box(obj, 6, H + 1.2, 2.4, M.concrete, 3, 0, 50.1);
    box(obj, 2.4, H + 1.2, 6, M.concrete, -22.3, 0, 13);
    box(obj, 6, H + 1.2, 2.4, M.concrete, 17.8, 0, -9.2);
    // Podium: hotel lobby, restaurant and the car park deck to the NNE, glazed under a concrete fascia
    box(obj, 64.2, 8, 59, M.facade.concrete, -4, 0, -21);
    box(obj, 15.2, 8, 13, M.facade.concrete, -28.5, 0, 16);
    box(obj, 64.8, 1.2, 59.6, M.concrete, -4, 8, -21);
    box(obj, 6.2, 8, 9.4, M.facade.concrete, 31.2, 0, 22.6);
    group.add(obj);
    collider(colliders, -36.1, 28.1, -50.5, 8.6, 9.2);
    collider(colliders, -36.1, -21, 8.6, 29.5, 8);
    collider(colliders, -21.8, 21.5, -8.7, 29.2, H);
    collider(colliders, 14.6, 36.1, 18.4, 34, H);
    collider(colliders, -4.9, 11, 29.2, 50.5, H);
    fitToSite([obj], site('Novotel'), colliders, c0, { height: 68, horizontal: 1, offset: frameOffset(obj) });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Nowy Rynek E (Skanska, 2023, corner of Wierzbięcice and Matyi): 16 storeys, 66 m (pl list of tallest buildings;
  // OSM way 917582170, levels 16, flat roof). A green-glass office block whose whole skin is close-set light vertical
  // fins (the 2.7 m teeth along the OSM outline), its top floor a partly roofed terrace screened by a 3-storey frame.
  // Plan: a 46.6 m quadrilateral with the SSW side running on the diagonal; local -z faces N.
  // ---------------------------------------------------------------------------------------------------------------
  {
    const c0 = colliders.length;
    const obj = new THREE.Group();
    const H = 66;
    box(obj, 46.4, H - 12, 45.6, M.facade.glassGreen, -0.1, 0, -5.4);
    prism(obj, [[-23.3, 17.4], [22.0, 17.4], [-23.3, 29.4]], H - 12, M.facade.glassGreen, 0, 0, 0);
    // Top three storeys: glazed on the N and E half, an open terrace on the SW under the frame's roof
    box(obj, 46.4, 8.4, 26, M.facade.glassGreen, -0.1, H - 12, -15.2);
    box(obj, 20, 8.4, 20, M.facade.glassGreen, 13, H - 12, 7);
    box(obj, 46.8, 0.8, 46, M.plasterWhite, -0.1, H - 3.6, -5.4);
    box(obj, 46.8, 2.8, 46, M.plasterWhite, -0.1, H - 2.8, -5.4);
    for (const [x, z] of [[-23, 17.2], [-23, 0], [0, 17.2], [-11.5, 17.2]]) {
      box(obj, 0.8, 9.2, 0.8, M.plasterWhite, x, H - 12, z);
    }
    // The fins, every 2.7 m, full height on every face
    const OUTLINE = [[-23.3, -28.4], [23.3, -29.2], [21.8, 17.4], [-23.3, 29.4]];
    for (let i = 0; i < 4; i++) finRow(obj, OUTLINE[i], OUTLINE[(i + 1) % 4], 0, H, 2.7, 0.35, 0.9, M.plasterWhite);
    group.add(obj);
    collider(colliders, -23.3, 23.3, -29.2, 17.4, H);
    collider(colliders, -23.3, 8, 17.4, 25, H - 12);
    fitToSite([obj], site('Nowy Rynek'), colliders, c0, { height: H, horizontal: 1, offset: frameOffset(obj) });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Delta (Towarowa 35, 2004, Pracownia Architektoniczna Ewy i Stanisława Sipińskich, Ataner): a triangle in plan,
  // ~66 m along its NNW face, 11 storeys in the high part (10 office ribbon levels + roof plant, dominanta 43.5 m)
  // and 6 storeys in the lower wing (OSM ways 1095436555–6), with two stair towers proud of the NNW face.
  // Local +x faces NE, +z SE.
  // ---------------------------------------------------------------------------------------------------------------
  {
    const c0 = colliders.length;
    const obj = new THREE.Group();
    const F = 3.95;
    const TRI = [[-1, 4.3], [-17.8, -13.9], [-18.5, -14.8], [-12.9, -14.7], [-9.1, -14.8], [48.5, -14.7], [47.8, -14.1],
      [12, 18.7], [2.9, 8.8]];
    const WING = [[-17.8, -13.9], [-30.9, -13.4], [-43.7, -18.7], [-48.5, -8.3], [-7.5, 10.2], [-1, 4.3]];
    const ribbons = (plan, floors) => {
      const proud = inflate(plan, 0.25);
      prism(obj, plan, floors * F, M.glass, 0, 0, 0);
      prism(obj, proud, 1.2, M.concrete, 0, 0, 0);
      for (let f = 1; f <= floors; f++) prism(obj, proud, 1.3, M.concrete, 0, f * F - 0.4, 0);
    };
    ribbons(TRI, 10);
    ribbons(WING, 6);
    // The stair towers in bare concrete, and the plant storey on the roof
    prism(obj, [[9, -14.7], [12.8, -17.9], [15.8, -14.6]], 10 * F + 1.6, M.concrete, 0, 0, 0);
    prism(obj, [[17.9, -14.6], [22.2, -18.7], [26, -14.7]], 10 * F + 1.6, M.concrete, 0, 0, 0);
    prism(obj, [[2, -11], [36, -11], [13, 8]], F + 0.4, M.facade.concrete, 0, 10 * F + 0.9, 0);
    group.add(obj);
    collider(colliders, -15, 40, -15, -5, 10 * F + 1);
    collider(colliders, 0, 25, -5, 8, 10 * F + 1);
    collider(colliders, -46, -10, -15, 0, 6 * F + 1);
    fitToSite([obj], site('Delta'), colliders, c0, { height: 43.5, horizontal: 1, offset: frameOffset(obj) });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Collegium Novum UAM (al. Niepodległości 4, 1968, Lech Sternal, Witold Milewski, Zygmunt Skupniewicz; OSM way
  // 34239935): late-modernist academic complex of two offset slab blocks joined by a 2-storey glazed entrance hall,
  // plus the low lecture-hall wing (Blok C) along ul. Kościuszki and a low courtyard bridge framing an open, walkable
  // central courtyard. Heights calibrated to 2024-09-17 GUGiK airborne LiDAR (NMPT − NMT, sheet N-33-130-D-d-1-2):
  // Blok A (set back, 6 upper storeys + ground) 26.5 m parapet (26.25 m deck) + penthouse 29.1 m / mechanical box
  // 29.9 m (summit 29.92 m); Blok B (along al. Niepodległości, 5 upper storeys + ground) 22.7 m parapet (22.45 m deck)
  // + penthouse 24.7 m / curb 25.2 m; glazed entrance link 6.65 m with projecting north entrance vestibule 4.25 m
  // (elevated canopy from 3.55 m over recessed entry glass at w = -17.15); Blok C corridor 5.4 m and three projecting
  // lecture halls 7.1 / 7.1 / 7.4 m; courtyard bridge 4.6 m. Local -u faces WSW (al. Niepodległości), +u ENE (ul.
  // Kościuszki), -w NNW (Św. Marcin), +w SSE (Biblioteka Filologiczna Novum).
  // ---------------------------------------------------------------------------------------------------------------
  {
    const c0 = colliders.length;
    const obj = new THREE.Group();
    const byMat = new Map();
    const getBucket = (mat) => {
      let b = byMat.get(mat);
      if (!b) {
        b = { pos: [], norm: [], uv: [] };
        byMat.set(mat, b);
      }
      return b;
    };
    const pushQuad = (mat, c0p, c1p, c2p, c3p, nx, ny, nz, uvSeed = null, litShare = 0.35) => {
      const b = getBucket(mat);
      const pts = [c0p, c1p, c2p, c3p];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [vx, vy, vz] = pts[k];
        b.pos.push(vx, vy, vz);
        b.norm.push(nx, ny, nz);
        if (uvSeed !== null) b.uv.push(uvSeed, litShare);
        else b.uv.push(vx + vz, vy);
      }
    };
    // Bitmask: 1=+x, 2=-x, 4=+y, 8=-y, 16=+z, 32=-z (default 55 omits buried -y bottom face)
    const pushBox = (mat, x0, x1, y0, y1, z0, z1, mask = 55) => {
      if (x1 <= x0 || y1 <= y0 || z1 <= z0) return;
      if (mask & 1) pushQuad(mat, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0);
      if (mask & 2) pushQuad(mat, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0);
      if (mask & 4) pushQuad(mat, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0);
      if (mask & 8) pushQuad(mat, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0);
      if (mask & 16) pushQuad(mat, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1);
      if (mask & 32) pushQuad(mat, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1);
    };
    const emitMerged = () => {
      for (const [mat, b] of byMat) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
        const m = new THREE.Mesh(g, mat);
        m.castShadow = true;
        m.receiveShadow = true;
        obj.add(m);
      }
    };

    // Helper: unique exposed roof membrane quad at yRoof (concrete core below stops at yRoof - 0.12 -> zero z-fighting)
    // surrounded by four closed perimeter parapet walls (buried -y bottoms omitted).
    const addFlatRoof = (x0, x1, z0, z1, yRoof, yParapet, parapetMat = M.concrete, t = 0.35) => {
      pushQuad(M.slate, [x0 + t, yRoof, z1 - t], [x1 - t, yRoof, z1 - t],
        [x1 - t, yRoof, z0 + t], [x0 + t, yRoof, z0 + t], 0, 1, 0);
      // Every wall below stops at yRoof - 0.12, so the parapet starts exactly there (a lower start overlapped the wall
      // tops' outer faces by 2 cm); the slate edge is still covered by the parapet's inner faces
      const yBase = yRoof - 0.12;
      pushBox(parapetMat, x0, x1, yBase, yParapet, z0, z0 + t, 55);
      pushBox(parapetMat, x0, x1, yBase, yParapet, z1 - t, z1, 55);
      pushBox(parapetMat, x0, x0 + t, yBase, yParapet, z0 + t, z1 - t, 7); // +x, -x, +y
      pushBox(parapetMat, x1 - t, x1, yBase, yParapet, z0 + t, z1 - t, 7);
    };

    // Helper: push deck body collider (minY..yRoof) + 4 raised parapet wall colliders (yRoof..yParapet) so air above
    // the recessed roof deck inside the parapet stays FREE.
    const pushBandCollider = (minX, maxX, minZ, maxZ, minY, maxY) => {
      colliders.push({ minX, maxX, minZ, maxZ, minY, maxY });
    };
    const addRoofColliders = (x0, x1, z0, z1, minY, yRoof, yParapet, t = 0.35) => {
      pushBandCollider(x0, x1, z0, z1, minY, yRoof);
      pushBandCollider(x0, x1, z0, z0 + t, yRoof, yParapet);
      pushBandCollider(x0, x1, z1 - t, z1, yRoof, yParapet);
      pushBandCollider(x0, x0 + t, z0 + t, z1 - t, yRoof, yParapet);
      pushBandCollider(x1 - t, x1, z0 + t, z1 - t, yRoof, yParapet);
    };

    // Helper: rhythmic horizontal ribbon windows (single outward quads with integer uv.x pane IDs) + alternating
    // pale-concrete mullions on long ±u faces; glazing sits 0.02 m behind the main wall face so wall & glazing align
    // with the OBB collider edge within 2 cm.
    let paneIdx = 4000;
    const nextSeed = () => {
      paneIdx += 1;
      return paneIdx;
    };
    const buildSlabWing = (x0, x1, z0, z1, floors, floorH, yBase, yParapet, gableStairU) => {
      const yTop = yBase + floors * floorH;
      const yRoof = yParapet - 0.25;
      const glassInset = 0.02;
      const coreInset = 0.14;
      // Ground plinth (sides only; top buried by wall above)
      pushBox(M.stoneGrey, x0, x1, 0, yBase, z0, z1, 51);
      // Solid structural core behind the ribbon windows (stops 0.12 m below yRoof so slate is unique top)
      pushBox(M.concrete, x0 + coreInset, x1 - coreInset, yBase, yRoof - 0.12, z0 + 0.35, z1 - 0.35, 3);
      // Solid end gable walls (z0 and z1) up to yRoof - 0.12 (parapet covers yRoof - 0.14 .. yParapet cleanly)
      pushBox(M.concrete, x0, x1, yBase, yRoof - 0.12, z0, z0 + 0.35, 51);
      pushBox(M.concrete, x0, x1, yBase, yRoof - 0.12, z1 - 0.35, z1, 51);
      // Vertical stairwell window strip on each end gable as single outward quads
      const sw0 = gableStairU - 1.1;
      const sw1 = gableStairU + 1.1;
      for (let f = 0; f < floors; f++) {
        const wy0 = yBase + f * floorH + 0.45;
        const wy1 = yBase + f * floorH + floorH - 0.95;
        pushQuad(M.glassLit, [sw1, wy0, z0 - 0.05], [sw0, wy0, z0 - 0.05], [sw0, wy1, z0 - 0.05], [sw1, wy1, z0 - 0.05], 0, 0, -1, nextSeed(), 0.45);
        pushQuad(M.glassLit, [sw0, wy0, z1 + 0.05], [sw1, wy0, z1 + 0.05], [sw1, wy1, z1 + 0.05], [sw0, wy1, z1 + 0.05], 0, 0, 1, nextSeed(), 0.45);
      }
      // Horizontal spandrel bands (only ±u faces + thin horizontal sills/soffits; ±z gables already solid)
      for (let f = 0; f < floors; f++) {
        const sp0 = yBase + f * floorH + (floorH - 1.35);
        const sp1 = Math.min(yRoof - 0.12, yBase + (f + 1) * floorH + 0.15);
        pushBox(M.concrete, x0, x1, sp0, sp1, z0 + 0.35, z1 - 0.35, 15);
      }
      // Upper attic fascia below parapet (stops at yRoof - 0.12 -> zero coplanar overlap with slate roof deck); it
      // starts where the top spandrel ends so their outer faces butt instead of overlapping
      pushBox(M.concrete, x0, x1, Math.min(yRoof - 0.12, yTop + 0.15), yRoof - 0.12, z0 + 0.35, z1 - 0.35, 3);
      addFlatRoof(x0, x1, z0, z1, yRoof, yParapet, M.concrete, 0.35);

      // Horizontal window ribbons divided into bays by alternating modernist concrete mullions
      const baySteps = [2.6, 3.2, 2.6, 2.9];
      const zCuts = [z0 + 0.35];
      let cur = z0 + 0.35;
      let bi = 0;
      while (cur + 3.6 < z1 - 0.35) {
        cur += baySteps[bi % baySteps.length];
        zCuts.push(cur);
        bi += 1;
      }
      zCuts.push(z1 - 0.35);

      // Pale vertical concrete mullions on both long faces (only 3 visible faces: front + 2 returns)
      for (let i = 1; i < zCuts.length - 1; i++) {
        const mz = zCuts[i];
        pushBox(M.plasterWhite, x0 - 0.06, x0 + coreInset, yBase, yTop, mz - 0.14, mz + 0.14, 50); // -x, +z, -z
        pushBox(M.plasterWhite, x1 - coreInset, x1 + 0.06, yBase, yTop, mz - 0.14, mz + 0.14, 49); // +x, +z, -z
      }
      // Window panes per floor × bay as single outward quads at x0 + 0.02 / x1 - 0.02
      for (let f = 0; f < floors; f++) {
        const wy0 = yBase + f * floorH + 0.15;
        const wy1 = yBase + f * floorH + (floorH - 1.35);
        for (let i = 0; i < zCuts.length - 1; i++) {
          const pz0 = zCuts[i] + 0.14;
          const pz1 = zCuts[i + 1] - 0.14;
          if (pz1 - pz0 < 0.4) continue;
          pushQuad(M.glassLit, [x0 + glassInset, wy0, pz0], [x0 + glassInset, wy0, pz1],
            [x0 + glassInset, wy1, pz1], [x0 + glassInset, wy1, pz0], -1, 0, 0, nextSeed(), 0.36);
          pushQuad(M.glassLit, [x1 - glassInset, wy0, pz1], [x1 - glassInset, wy0, pz0],
            [x1 - glassInset, wy1, pz0], [x1 - glassInset, wy1, pz1], 1, 0, 0, nextSeed(), 0.36);
        }
        // Horizontal dark-metal transom bar across each ribbon as single outward quad
        const tm = (wy0 + wy1) * 0.5 + 0.2;
        pushQuad(M.darkMetal, [x0 - 0.03, tm - 0.05, z0 + 0.35], [x0 - 0.03, tm - 0.05, z1 - 0.35],
          [x0 - 0.03, tm + 0.05, z1 - 0.35], [x0 - 0.03, tm + 0.05, z0 + 0.35], -1, 0, 0);
        pushQuad(M.darkMetal, [x1 + 0.03, tm - 0.05, z1 - 0.35], [x1 + 0.03, tm - 0.05, z0 + 0.35],
          [x1 + 0.03, tm + 0.05, z0 + 0.35], [x1 + 0.03, tm + 0.05, z1 - 0.35], 1, 0, 0);
      }
    };

    // 1. Blok A (east/north-east 7-level slab set back from al. Niepodległości): u 12.0..27.55, w -55.20..0.00
    buildSlabWing(12.0, 27.55, -55.2, 0.0, 7, 3.43, 1.0, 26.5, 14.8);
    // Blok A rooftop elevator/stair penthouse (walls stop at 28.73 < 28.85 slate deck; parapet 29.1 m) + mech box 29.9 m
    pushBox(M.concrete, 19.8, 25.4, 26.2, 28.73, -17.2, -5.0, 51);
    addFlatRoof(19.8, 25.4, -17.2, -5.0, 28.85, 29.1, M.stoneGrey, 0.3);
    pushBox(M.stoneGrey, 23.2, 25.0, 28.85, 29.9, -15.2, -5.4, 55);

    // 2. Blok B (west/south-west 6-level slab along al. Niepodległości): u -27.55..-12.00, w -11.50..54.65
    buildSlabWing(-27.55, -12.0, -11.5, 54.65, 6, 3.38, 1.0, 22.7, -14.8);
    // Blok B rooftop elevator/stair penthouse (walls stop at 24.33 < 24.45 slate deck; parapet 24.7 m) + curb 25.2 m
    pushBox(M.concrete, -19.4, -12.8, 22.4, 24.33, -1.0, 7.4, 51);
    addFlatRoof(-19.4, -12.8, -1.0, 7.4, 24.45, 24.7, M.stoneGrey, 0.3);
    pushBox(M.stoneGrey, -18.2, -14.0, 24.45, 25.2, 0.7, 5.7, 55);

    // 3. Glazed Entrance Link / Hol Wejściowy connecting Blok B & Blok A: u -12.15..12.15, w -11.50..0.00, h 6.65 m
    pushBox(M.stoneGrey, -12.0, 12.0, 0, 0.6, -11.5, 0.0, 48); // ±z sides only, butting the Blok plinths
    pushBox(M.concrete, -12.15, 12.15, 0.6, 6.28, -11.2, -0.3, 48); // recessed core behind glazing, stops below 6.40 deck
    pushBox(M.concrete, -12.15, 12.15, 3.25, 3.85, -11.55, 0.05, 60); // mid slab band (±z, +y, -y)
    pushBox(M.concrete, -12.15, 12.15, 5.9, 6.28, -11.55, 0.05, 56); // fascia below parapet (±z, -y)
    addFlatRoof(-12.15, 12.15, -11.55, 0.05, 6.4, 6.65, M.concrete, 0.35);
    // Glazed curtain wall on north forecourt (-11.5) and south courtyard (0.0) faces as single outward quads
    for (let i = 0; i < 8; i++) {
      const lx0 = -11.8 + i * 2.95 + 0.1;
      const lx1 = -11.8 + (i + 1) * 2.95 - 0.1;
      pushQuad(M.glassLit, [lx1, 0.6, -11.46], [lx0, 0.6, -11.46], [lx0, 3.25, -11.46], [lx1, 3.25, -11.46], 0, 0, -1, nextSeed(), 0.55);
      pushQuad(M.glassLit, [lx1, 3.85, -11.46], [lx0, 3.85, -11.46], [lx0, 5.9, -11.46], [lx1, 5.9, -11.46], 0, 0, -1, nextSeed(), 0.45);
      pushQuad(M.glassLit, [lx0, 0.6, -0.04], [lx1, 0.6, -0.04], [lx1, 3.25, -0.04], [lx0, 3.25, -0.04], 0, 0, 1, nextSeed(), 0.50);
      pushQuad(M.glassLit, [lx0, 3.85, -0.04], [lx1, 3.85, -0.04], [lx1, 5.9, -0.04], [lx0, 5.9, -0.04], 0, 0, 1, nextSeed(), 0.40);
      // Dark-metal vertical mullions (visible front + 2 side returns)
      pushBox(M.darkMetal, lx0 - 0.12, lx0, 0.6, 5.9, -11.52, -11.2, 35); // +x, -x, -z
      pushBox(M.darkMetal, lx0 - 0.12, lx0, 0.6, 5.9, -0.3, 0.02, 19); // +x, -x, +z
    }

    // 4. Main Entrance Vestibule & Canopy projecting north onto al. Niepodległości forecourt: u -5.85..2.75, w -17.75..-11.35
    pushBox(M.granite, -6.2, 3.1, 0, 0.25, -18.3, -11.35, 55);
    pushBox(M.concrete, -5.8, -5.1, 0.25, 3.55, -17.5, -11.35, 51); // west side pier
    pushBox(M.concrete, 2.0, 2.7, 0.25, 3.55, -17.5, -11.35, 51); // east side pier
    pushBox(M.concrete, -5.1, 2.0, 0.25, 3.55, -17.0, -11.35, 32); // recessed back wall behind entry glass
    // Glazed entrance doors & transom on north face at w = -17.15 (single outward quads)
    for (let i = 0; i < 4; i++) {
      const dx0 = -4.9 + i * 1.68;
      const dx1 = dx0 + 1.54;
      pushQuad(M.glassLit, [dx1, 0.3, -17.15], [dx0, 0.3, -17.15], [dx0, 3.4, -17.15], [dx1, 3.4, -17.15], 0, 0, -1, nextSeed(), 0.70);
      pushBox(M.darkMetal, dx0 - 0.08, dx0, 0.25, 3.55, -17.22, -17.0, 35);
    }
    pushQuad(M.darkMetal, [2.0, 2.45, -17.27], [-5.1, 2.45, -17.27], [-5.1, 2.58, -17.27], [2.0, 2.58, -17.27], 0, 0, -1);
    // Projecting pale-concrete modernist entrance canopy (y = 3.55..3.93 below 4.05 slate roof deck; parapet 4.25 m)
    pushBox(M.plasterWhite, -5.85, 2.75, 3.55, 3.93, -17.75, -11.35, 59); // sides + visible -y soffit, no +y top
    addFlatRoof(-5.85, 2.75, -17.75, -11.35, 4.05, 4.25, M.plasterWhite, 0.3);

    // 5. Blok C (low lecture-hall wing along ul. Kościuszki): corridor spine + three projecting lecture halls
    // Corridor spine: u 7.85..16.10, w -0.15..55.15, deck 5.15 m, parapet 5.4 m (overlaps Blok A at w = 0)
    pushBox(M.stoneGrey, 7.85, 16.1, 0, 1.35, -0.15, 55.15, 51);
    pushBox(M.concrete, 8.05, 16.1, 1.35, 5.03, -0.15, 55.15, 51); // stops below 5.15 slate roof deck
    pushBox(M.concrete, 7.85, 8.05, 4.35, 5.03, -0.15, 55.15, 58); // courtyard fascia (-x, -y, ±z)
    addFlatRoof(7.85, 16.1, -0.15, 55.15, 5.15, 5.4, M.concrete, 0.32);
    // Courtyard-facing ribbon windows along Blok C spine (-u face at u = 7.87)
    for (let z = 0.8; z + 2.8 < 54.4; z += 3.1) {
      pushQuad(M.glassLit, [7.87, 1.4, z], [7.87, 1.4, z + 2.75], [7.87, 4.3, z + 2.75], [7.87, 4.3, z], -1, 0, 0, nextSeed(), 0.35);
      // the mullions run 5 cm past the pane edge so none ends on the courtyard bridge's parapet plane (z = 41.1)
      pushBox(M.plasterWhite, 7.82, 8.05, 1.35, 4.35, z - 0.14, z + 0.05, 50);
    }
    // Three projecting lecture halls along ul. Kościuszki (+u face)
    const LECTURE_HALLS = [
      [15.85, 24.9, 6.0, 18.6, 7.1],
      [15.85, 24.9, 24.3, 36.65, 7.1],
      [12.05, 24.75, 42.15, 55.2, 7.4]
    ];
    for (const [lx0, lx1, lz0, lz1, lh] of LECTURE_HALLS) {
      const lRoof = lh - 0.25;
      pushBox(M.stoneGrey, lx0, lx1, 0, 1.6, lz0, lz1, 51);
      pushBox(M.concrete, lx0, lx1 - 0.14, 1.6, lRoof - 0.12, lz0 + 0.25, lz1 - 0.25, 3);
      pushBox(M.concrete, lx0, lx1, 1.6, lRoof - 0.12, lz0, lz0 + 0.25, 51);
      pushBox(M.concrete, lx0, lx1, 1.6, lRoof - 0.12, lz1 - 0.25, lz1, 51);
      pushBox(M.concrete, lx1 - 0.14, lx1, 1.6, 3.1, lz0 + 0.25, lz1 - 0.25, 5); // lower +u wall + sill
      pushBox(M.concrete, lx1 - 0.14, lx1, lh - 1.35, lRoof - 0.12, lz0 + 0.25, lz1 - 0.25, 9); // upper fascia + soffit
      addFlatRoof(lx0, lx1, lz0, lz1, lRoof, lh, M.concrete, 0.35);
      // Horizontal clerestory window band along Kościuszki (+u face at lx1 - 0.02)
      for (let z = lz0 + 0.6; z + 2.2 < lz1 - 0.4; z += 2.6) {
        pushQuad(M.glassLit, [lx1 - 0.02, 3.1, z + 2.3], [lx1 - 0.02, 3.1, z], [lx1 - 0.02, lh - 1.35, z],
          [lx1 - 0.02, lh - 1.35, z + 2.3], 1, 0, 0, nextSeed(), 0.35);
        pushBox(M.plasterWhite, lx1 - 0.14, lx1 + 0.04, 1.6, lh - 1.35, z - 0.12, z, 49);
      }
    }

    // 6. Low Courtyard Bridge: u -9.45..8.00, w 40.80..47.70, deck 4.35 m, parapet 4.6 m (leaves 2.55 m walkway to Blok B)
    pushBox(M.stoneGrey, -9.45, 8.0, 0, 1.1, 40.8, 47.7, 51);
    pushBox(M.concrete, -9.45, 8.0, 1.1, 3.65, 41.0, 47.5, 51); // the fascia box below carries the wall up to 4.23
    pushBox(M.concrete, -9.45, 8.0, 3.65, 4.23, 40.8, 47.7, 58);
    addFlatRoof(-9.45, 8.0, 40.8, 47.7, 4.35, 4.6, M.concrete, 0.3);
    for (let x = -8.9; x + 2.4 < 7.5; x += 2.7) {
      pushQuad(M.glassLit, [x + 2.45, 1.15, 40.84], [x, 1.15, 40.84], [x, 3.65, 40.84], [x + 2.45, 3.65, 40.84], 0, 0, -1, nextSeed(), 0.35);
      pushQuad(M.glassLit, [x, 1.15, 47.66], [x + 2.45, 1.15, 47.66], [x + 2.45, 3.65, 47.66], [x, 3.65, 47.66], 0, 0, 1, nextSeed(), 0.35);
      pushBox(M.darkMetal, x - 0.08, x, 1.1, 3.65, 40.8, 41.0, 35);
      pushBox(M.darkMetal, x - 0.08, x, 1.1, 3.65, 47.5, 47.7, 19);
    }

    emitMerged();
    group.add(obj);

    // Local-space OBB colliders: roof decks and raised perimeter parapet walls are separate height ranges so air above
    // every deck inside its parapet stays FREE; the entrance vestibule is split into side piers, recessed entry glass
    // body (w = -17.15), and elevated canopy (minY = 3.55) so the player can walk under the canopy right to the glass.
    addRoofColliders(12.0, 27.55, -55.2, 0.0, 0, 26.25, 26.5, 0.35); // Blok A
    addRoofColliders(19.8, 25.4, -17.2, -5.0, 26.25, 28.85, 29.1, 0.3); // Blok A penthouse
    pushBandCollider(23.2, 25.0, -15.2, -5.4, 28.85, 29.9); // Blok A rooftop mechanical box
    addRoofColliders(-27.55, -12.0, -11.5, 54.65, 0, 22.45, 22.7, 0.35); // Blok B
    addRoofColliders(-19.4, -12.8, -1.0, 7.4, 22.45, 24.45, 24.7, 0.3); // Blok B penthouse
    pushBandCollider(-18.2, -14.0, 0.7, 5.7, 24.45, 25.2); // Blok B rooftop mechanical curb
    addRoofColliders(-12.0, 12.0, -11.5, 0.0, 0, 6.4, 6.65, 0.35); // Glazed entrance link
    // Entrance vestibule split: side piers + recessed entry body (glass at w = -17.15) + elevated canopy (minY 3.55)
    pushBandCollider(-5.8, -5.1, -17.5, -11.5, 0, 3.55); // West entrance pier
    pushBandCollider(2.0, 2.7, -17.5, -11.5, 0, 3.55); // East entrance pier
    pushBandCollider(-5.1, 2.0, -17.15, -11.5, 0, 3.55); // Recessed entrance body (flush with glass at w = -17.15)
    addRoofColliders(-5.85, 2.75, -17.75, -11.5, 3.55, 4.05, 4.25, 0.3); // Elevated canopy & parapet
    addRoofColliders(7.85, 16.0, 0.0, 55.15, 0, 5.15, 5.4, 0.32); // Blok C corridor spine
    addRoofColliders(16.0, 24.9, 6.0, 18.6, 0, 6.85, 7.1, 0.35); // Blok C lecture hall 1
    addRoofColliders(16.0, 24.9, 24.3, 36.65, 0, 6.85, 7.1, 0.35); // Blok C lecture hall 2
    addRoofColliders(12.05, 24.75, 42.15, 55.2, 0, 7.15, 7.4, 0.35); // Blok C lecture hall 3
    addRoofColliders(-9.45, 7.85, 40.8, 47.7, 0, 4.35, 4.6, 0.3); // Courtyard bridge

    fitToSite([obj], site('Collegium Novum'), colliders, c0, { height: 29.9, horizontal: 1, offset: frameOffset(obj) });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Domy Towarowe Alfa (ul. Święty Marcin 40–72, 1965–1972, Jerzy Liśniewicz; OSM ways 751066249, 751066248,
  // 129761676, 751066250, 751066251): five 12-storey modernist slab towers standing perpendicular to ul. Święty Marcin
  // on a continuous 2-storey commercial podium with a walkable street-side arcade (podcienia). All five towers stand
  // today (2024-09-17 GUGiK NMPT − NMT, sheet N-33-130-D-d-1-2); OSM tags only the two western ways as 12 levels and
  // the three eastern ways as 2 levels (podium level). Tower 5 (Św. Marcin 40) was rebuilt in 2017–2018 into Hotel
  // Altus (APA Wojciechowski); Towers 3–4 (52/56, 46/50) carry refurbished white horizontal spandrels; Towers 1–2
  // (66/72, 58/64) retain the weathered modernist concrete/aluminium grid, with Tower 2's rooftop telecom mast
  // reaching 55.6 m (summit 55.60 m pointwise / 55.72 m vs ±20 m summit NMT median). Local +u faces ESE along ul.
  // Święty Marcin (towards ul. Ratajczaka), +w faces SSW (towards ul. Święty Marcin), -w faces NNE (courtyard).
  // ---------------------------------------------------------------------------------------------------------------
  {
    const c0 = colliders.length;
    const obj = new THREE.Group();
    const byMat = new Map();
    const getBucket = (mat) => {
      let b = byMat.get(mat);
      if (!b) {
        b = { pos: [], norm: [], uv: [] };
        byMat.set(mat, b);
      }
      return b;
    };
    const pushQuad = (mat, c0p, c1p, c2p, c3p, nx, ny, nz, uvSeed = null, litShare = 0.38) => {
      const b = getBucket(mat);
      const pts = [c0p, c1p, c2p, c3p];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [vx, vy, vz] = pts[k];
        b.pos.push(vx, vy, vz);
        b.norm.push(nx, ny, nz);
        if (uvSeed !== null) b.uv.push(uvSeed, litShare);
        else b.uv.push(vx + vz, vy);
      }
    };
    // Bitmask: 1=+x, 2=-x, 4=+y, 8=-y, 16=+z, 32=-z (default 55 omits buried -y bottom face)
    const pushBox = (mat, x0, x1, y0, y1, z0, z1, mask = 55) => {
      if (x1 <= x0 || y1 <= y0 || z1 <= z0) return;
      if (mask & 1) pushQuad(mat, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0);
      if (mask & 2) pushQuad(mat, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0);
      if (mask & 4) pushQuad(mat, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0);
      if (mask & 8) pushQuad(mat, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0);
      if (mask & 16) pushQuad(mat, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1);
      if (mask & 32) pushQuad(mat, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1);
    };
    const pushBandCollider = (minX, maxX, minZ, maxZ, minY, maxY) => {
      colliders.push({ minX, maxX, minZ, maxZ, minY, maxY });
    };
    // The parapet starts at `yBase` (default 0.14 m under the deck); walls that stop at yRoof - 0.12 pass 0.12 so the
    // parapet's outer faces butt the wall tops instead of overlapping them by 2 cm.
    const addFlatRoof = (x0, x1, z0, z1, yRoof, yParapet, parapetMat = M.concrete, t = 0.35, yBase = yRoof - 0.14) => {
      pushQuad(M.slate, [x0 + t, yRoof, z1 - t], [x1 - t, yRoof, z1 - t],
        [x1 - t, yRoof, z0 + t], [x0 + t, yRoof, z0 + t], 0, 1, 0);
      pushBox(parapetMat, x0, x1, yBase, yParapet, z0, z0 + t, 55);
      pushBox(parapetMat, x0, x1, yBase, yParapet, z1 - t, z1, 55);
      pushBox(parapetMat, x0, x0 + t, yBase, yParapet, z0 + t, z1 - t, 7);
      pushBox(parapetMat, x1 - t, x1, yBase, yParapet, z0 + t, z1 - t, 7);
    };
    const addRoofColliders = (x0, x1, z0, z1, minY, yRoof, yParapet, t = 0.35) => {
      pushBandCollider(x0, x1, z0, z1, minY, yRoof);
      pushBandCollider(x0, x1, z0, z0 + t, yRoof, yParapet);
      pushBandCollider(x0, x1, z1 - t, z1, yRoof, yParapet);
      pushBandCollider(x0, x0 + t, z0 + t, z1 - t, yRoof, yParapet);
      pushBandCollider(x1 - t, x1, z0 + t, z1 - t, yRoof, yParapet);
    };
    let paneIdx = 5000;
    const nextSeed = () => {
      paneIdx += 1;
      return paneIdx;
    };

    const ARCADE_H = 4.35;
    // Five 12-storey towers (exact local u/w spans from OSM ring & 2024 LiDAR, spaced every ~47.9 m)
    const TOWERS = [
      // [u0, u1, w0, w1, yPodium, yRoof, yParapet, yPent, pentU0, pentU1, pentW0, pentW1, style]
      [-101.65, -89.40, -15.15, 12.00, 9.05, 41.60, 42.10, 44.60, -98.8, -92.2, -9.5, 4.5, 'original'], // 66/72
      [-53.85, -41.45, -15.00, 11.65, 9.05, 41.85, 42.35, 44.85, -50.8, -44.4, -8.5, 5.5, 'original'], // 58/64 + mast
      [-6.10, 6.65, -14.90, 12.00, 9.85, 42.50, 43.10, 46.20, -3.2, 3.8, -9.0, 5.5, 'refurb'], // 52/56 Bank Pekao
      [42.08, 54.50, -14.95, 11.80, 9.85, 42.40, 43.00, 45.80, 44.8, 51.8, -9.0, 5.0, 'refurb'], // 46/50
      [89.95, 102.75, -15.00, 12.00, 9.85, 42.80, 43.60, 45.60, 92.6, 100.0, -9.5, 5.0, 'altus'] // 40 Hotel Altus
    ];

    // Podium segments between and flanking the 5 towers (cleanly split at tower edges -> zero overlapping roof decks).
    // The Kantaka link (u -23.00..-6.10) is built separately below as an elevated span over the carriageway and two
    // pedestrian passages. Each: [u0, u1, wNorth, wSouth, wArcadeWall, yRoof, yParapet, kind]
    const PODIUM_SEGS = [
      [-124.72, -101.65, -10.80, 15.32, 12.00, 9.05, 9.35, 'west'], // West end (Gwarna corner, 66/72)
      [-89.40, -71.55, -10.82, 15.29, 12.00, 9.05, 9.35, 'west'], // East half of 66/72
      [-71.55, -53.85, -10.82, 11.60, 8.40, 9.05, 9.35, 'west'], // Between 66/72 & Tower 2
      [-41.45, -23.00, -10.65, 11.58, 8.40, 9.05, 9.35, 'west'], // East of Tower 2 (58/64)
      [6.65, 35.60, -10.75, 12.00, 8.80, 9.85, 10.15, 'east'], // Between Tower 3 & Tower 4 (52/56)
      [35.60, 42.08, -10.75, 11.75, 8.60, 9.85, 10.15, 'east'], // West apron of Tower 4 (46/50)
      [54.50, 72.00, -10.80, 11.85, 11.85, 9.85, 10.15, 'krus'], // KRUS ground-level infill east of Tower 4 (46/50)
      [72.00, 89.95, -10.80, 11.85, 8.65, 9.85, 10.15, 'east'], // Arcade bay west of Hotel Altus (40)
      [102.75, 109.10, -10.82, 11.90, 8.70, 9.85, 10.15, 'altusScreen'], // East of Hotel Altus (perforated screen)
      [109.10, 124.80, -6.85, 11.86, 8.70, 9.85, 10.15, 'altusScreen'] // Eastmost wing to Ratajczaka (perforated screen)
    ];

    // Build each podium segment: recessed ground-floor shopfront behind walkable street-side arcade (except KRUS
    // ground-level infill at 46/50) + 2nd-floor commercial gallery (or APA's perforated screen on the Altus east wing).
    for (const [u0, u1, wN, wS, wArc, yRoof, yPar, kind] of PODIUM_SEGS) {
      const span = u1 - u0;
      const isWest = kind === 'west';
      const isKrus = kind === 'krus';
      const isScreen = kind === 'altusScreen';
      const bodyMat = isWest ? M.concrete : M.plasterWhite;
      const nBays = Math.max(1, Math.round(span / 4.2));
      const bayW = span / nBays;

      // Ground floor: recessed commercial core (or flush KRUS infill where wArc === wS)
      pushBox(M.granite, u0, u1, 0, 0.45, wN, wArc, 51);
      if (isKrus) {
        // KRUS ground-level infill flush to street line: pale grey concrete with institutional ribbon windows
        pushBox(M.concrete, u0, u1, 0.45, ARCADE_H, wN, wS - 0.14, 51);
        pushBox(M.concrete, u0, u1, 0.45, 1.35, wS - 0.14, wS, 23); // lower sill band
        pushBox(M.concrete, u0, u1, 3.65, ARCADE_H, wS - 0.14, wS, 27); // upper lintel band
        for (let i = 0; i < nBays; i++) {
          const bx0 = u0 + i * bayW + 0.22;
          const bx1 = u0 + (i + 1) * bayW - 0.22;
          pushQuad(M.glassLit, [bx0, 1.35, wS - 0.02], [bx1, 1.35, wS - 0.02],
            [bx1, 3.65, wS - 0.02], [bx0, 3.65, wS - 0.02], 0, 0, 1, nextSeed(), 0.42);
          pushBox(M.stoneGrey, bx0 - 0.14, bx0, 1.35, 3.65, wS - 0.14, wS, 19);
        }
      } else {
        pushBox(M.stoneGrey, u0, u1, 0.45, ARCADE_H, wN, wArc - 0.12, 51);
        // Shopfront glazing along the recessed south arcade wall (single outward quads at wArc - 0.02)
        for (let i = 0; i < nBays; i++) {
          const bx0 = u0 + i * bayW + 0.18;
          const bx1 = u0 + (i + 1) * bayW - 0.18;
          pushQuad(M.glassLit, [bx0, 0.50, wArc - 0.02], [bx1, 0.50, wArc - 0.02],
            [bx1, ARCADE_H - 0.35, wArc - 0.02], [bx0, ARCADE_H - 0.35, wArc - 0.02], 0, 0, 1, nextSeed(), 0.55);
          pushBox(M.darkMetal, bx0 - 0.10, bx0, 0.45, ARCADE_H - 0.35, wArc - 0.12, wArc + 0.02, 19);
        }
        // Arcade piers along the south street edge (0.60 × 0.60 m every ~6 m)
        const nPiers = Math.max(2, Math.round(span / 6.0) + 1);
        for (let i = 0; i < nPiers; i++) {
          const pu = u0 + 0.45 + (i / (nPiers - 1)) * (span - 0.90);
          if (i === 0 && u0 > -124) continue;
          pushBox(bodyMat, pu - 0.30, pu + 0.30, 0, ARCADE_H, wS - 0.70, wS - 0.10, 51);
          pushBandCollider(pu - 0.30, pu + 0.30, wS - 0.70, wS - 0.10, 0, ARCADE_H);
        }
      }

      // Overhanging 2nd storey (y = ARCADE_H..yRoof - 0.14): unique -y soffit over arcade + 2nd-floor facade
      pushBox(bodyMat, u0, u1, ARCADE_H, ARCADE_H + 0.65, wN, wS, 59); // slab with -y soffit, no +y top
      pushBox(bodyMat, u0, u1, ARCADE_H + 0.65, yRoof - 0.14, wN, wS - 0.14, 51);
      pushBox(bodyMat, u0, u1, yRoof - 1.15, yRoof - 0.14, wS - 0.14, wS, 27); // upper fascia (+z, -y, ±x)
      addFlatRoof(u0, u1, wN, wS, yRoof, yPar, bodyMat, 0.35);

      if (isScreen) {
        // APA Hotel Altus eastern podium: broad stylised perforated pale screen with recessed dark horizontal slots
        const nSlats = 5;
        const yS0 = ARCADE_H + 0.65;
        const yS1 = yRoof - 1.15;
        const slatStep = (yS1 - yS0) / nSlats;
        pushQuad(M.darkMetal, [u0, yS0, wS - 0.10], [u1, yS0, wS - 0.10],
          [u1, yS1, wS - 0.10], [u0, yS1, wS - 0.10], 0, 0, 1);
        for (let s = 0; s < nSlats; s++) {
          const ly0 = yS0 + s * slatStep + 0.16;
          const ly1 = yS0 + (s + 1) * slatStep - 0.08;
          pushBox(M.plasterWhite, u0, u1, ly0, ly1, wS - 0.08, wS, 27);
        }
        // Subtle vertical panel joints across the perforated screen
        for (let u = u0 + 3.2; u < u1 - 1.0; u += 3.2) {
          pushBox(M.stoneGrey, u - 0.06, u + 0.06, yS0, yS1, wS - 0.08, wS + 0.05, 19);
        }
      } else {
        // 2nd-floor continuous commercial gallery glazing along ul. Święty Marcin (+w face)
        const nG2 = Math.max(2, Math.round(span / 2.6));
        const g2W = span / nG2;
        for (let i = 0; i < nG2; i++) {
          const gx0 = u0 + i * g2W + 0.12;
          const gx1 = u0 + (i + 1) * g2W - 0.12;
          pushQuad(M.glassLit, [gx0, ARCADE_H + 0.70, wS - 0.02], [gx1, ARCADE_H + 0.70, wS - 0.02],
            [gx1, yRoof - 1.15, wS - 0.02], [gx0, yRoof - 1.15, wS - 0.02], 0, 0, 1, nextSeed(), 0.45);
          pushBox(M.darkMetal, gx0 - 0.08, gx0, ARCADE_H + 0.65, yRoof - 1.15, wS - 0.14, wS + 0.02, 19);
        }
      }
      // North courtyard ribbon windows on 2nd floor
      for (let i = 0; i < nBays; i++) {
        const bx0 = u0 + i * bayW + 0.25;
        const bx1 = u0 + (i + 1) * bayW - 0.25;
        pushQuad(M.glassLit, [bx1, ARCADE_H + 1.0, wN - 0.05], [bx0, ARCADE_H + 1.0, wN - 0.05],
          [bx0, yRoof - 1.2, wN - 0.05], [bx1, yRoof - 1.2, wN - 0.05], 0, 0, -1, nextSeed(), 0.30);
      }
      // Podium colliders: ground-floor core (0..ARCADE_H) + elevated 2nd-floor deck & parapets
      pushBandCollider(u0, u1, wN, wArc, 0, ARCADE_H);
      addRoofColliders(u0, u1, wN, wS, ARCADE_H, yRoof, yPar, 0.35);
    }

    // Elevated Kantaka Link Span (OSM way/427825209, building:min_level=1, min_height=3): u -23.00..-6.10, w -6.85..9.90
    // Spans cleanly over the Kazimierza Kantaka carriageway (u ≈ -16.5), west foot passage (u ≈ -21.0) and east foot
    // passage (u ≈ -10.65) with a 4.35 m soffit clearance. Grounded supports sit strictly between the three passages.
    {
      const ku0 = -23.00, ku1 = -6.10, kwN = -6.85, kwS = 9.90, kyRoof = 9.85, kyPar = 10.15;
      // Elevated 2nd-storey bridge deck (unique -y soffit at y = 4.35 m, no coplanar overlap)
      pushBox(M.plasterWhite, ku0, ku1, ARCADE_H, ARCADE_H + 0.65, kwN, kwS, 59); // sides + visible -y soffit
      pushBox(M.plasterWhite, ku0, ku1, ARCADE_H + 0.65, kyRoof - 0.14, kwN + 0.14, kwS - 0.14, 51); // solid bridge core behind glazing
      pushBox(M.plasterWhite, ku0, ku1, kyRoof - 1.15, kyRoof - 0.14, kwS - 0.14, kwS, 27);
      pushBox(M.plasterWhite, ku0, ku1, kyRoof - 1.15, kyRoof - 0.14, kwN, kwN + 0.14, 43);
      addFlatRoof(ku0, ku1, kwN, kwS, kyRoof, kyPar, M.plasterWhite, 0.35);
      // South & north glazed bridge ribbons
      for (let i = 0; i < 6; i++) {
        const gx0 = ku0 + i * ((ku1 - ku0) / 6) + 0.12;
        const gx1 = ku0 + (i + 1) * ((ku1 - ku0) / 6) - 0.12;
        pushQuad(M.glassLit, [gx0, ARCADE_H + 0.70, kwS - 0.02], [gx1, ARCADE_H + 0.70, kwS - 0.02],
          [gx1, kyRoof - 1.15, kwS - 0.02], [gx0, kyRoof - 1.15, kwS - 0.02], 0, 0, 1, nextSeed(), 0.45);
        pushQuad(M.glassLit, [gx1, ARCADE_H + 0.70, kwN + 0.02], [gx0, ARCADE_H + 0.70, kwN + 0.02],
          [gx0, kyRoof - 1.15, kwN + 0.02], [gx1, kyRoof - 1.15, kwN + 0.02], 0, 0, -1, nextSeed(), 0.38);
        pushBox(M.darkMetal, gx0 - 0.08, gx0, ARCADE_H + 0.65, kyRoof - 1.15, kwS - 0.14, kwS + 0.02, 19);
        pushBox(M.darkMetal, gx0 - 0.08, gx0, ARCADE_H + 0.65, kyRoof - 1.15, kwN - 0.02, kwN + 0.14, 35);
      }
      // Slender structural piers strictly between the 3 passages (west footpath -21.0, carriageway -16.5, east footpath -10.65)
      for (const pu of [-19.25, -13.60]) {
        for (const pw of [-6.15, 9.20]) {
          pushBox(M.concrete, pu - 0.28, pu + 0.28, 0, ARCADE_H, pw - 0.35, pw + 0.35, 51);
          pushBandCollider(pu - 0.28, pu + 0.28, pw - 0.35, pw + 0.35, 0, ARCADE_H);
        }
      }
      // East abutment pier flush against Tower 3 (u -7.8..-6.1, clear of east foot passage u = -10.65)
      pushBox(M.concrete, -7.80, -6.10, 0, ARCADE_H, kwN, kwS, 51);
      pushBandCollider(-7.80, -6.10, kwN, kwS, 0, ARCADE_H);
      // Elevated span collider (minY = ARCADE_H = 4.35 m -> cars, trams/peds and player pass freely underneath!)
      addRoofColliders(ku0, ku1, kwN, kwS, ARCADE_H, kyRoof, kyPar, 0.35);
    }

    // Small south podium projection directly in front of Tower 1 (u -101.65..-89.40, w 12.00..15.32) with recessed
    // entrance notch (u -98.1..-92.9, w 9.0..15.3) matching OSM way/751066249
    for (const [pu0, pu1] of [[-101.65, -98.10], [-92.90, -89.40]]) {
      pushBox(M.concrete, pu0, pu1, ARCADE_H, 8.91, 12.00, 15.32, 59);
      addFlatRoof(pu0, pu1, 12.00, 15.32, 9.05, 9.35, M.concrete, 0.30);
      pushBox(M.concrete, pu0 + 0.2, pu0 + 0.8, 0, ARCADE_H, 14.62, 15.22, 51);
      pushBandCollider(pu0 + 0.2, pu0 + 0.8, 14.62, 15.22, 0, ARCADE_H);
      addRoofColliders(pu0, pu1, 12.00, 15.32, ARCADE_H, 9.05, 9.35, 0.30);
    }

    // Build all FIVE 12-storey towers (10 upper floors above the 2-storey podium) with disjoint spandrels, corner piers
    // and mullions (zero coplanar overlapping faces anywhere on the exterior).
    const buildTower = (u0, u1, w0, w1, yPod, yRoof, yPar, yPent, pU0, pU1, pW0, pW1, style, idx) => {
      const spandrelMat = style === 'original' ? M.concrete : M.plasterWhite;
      const mullionMat = style === 'original' ? M.stoneGrey : M.darkMetal;
      const parapetMat = style === 'altus' ? M.plasterWhite : spandrelMat;
      const cornerMat = style === 'altus' ? M.plasterOchre : spandrelMat; // Hotel Altus full-height orange corner trim
      const coreInset = 0.14;
      const glassInset = 0.02;

      // Ground-floor lobby base with distinct per-building street entrance treatment
      if (idx === 3) {
        // Tower 4 (Św. Marcin 46/50, KRUS): ground-level institutional infill flush to street line with recessed entry
        pushBox(M.granite, u0, u1, 0, 0.45, w0, w1, 51);
        pushBox(M.concrete, u0, u1, 0.45, ARCADE_H, w0, w1 - 0.14, 51);
        pushBox(M.concrete, u0, u0 + 3.2, 0.45, ARCADE_H, w1 - 0.14, w1, 19);
        pushBox(M.concrete, u1 - 3.2, u1, 0.45, ARCADE_H, w1 - 0.14, w1, 19);
        pushBox(M.concrete, u0 + 3.2, u1 - 3.2, 3.35, ARCADE_H, w1 - 0.14, w1, 27);
        pushQuad(M.glassLit, [u0 + 3.3, 0.45, w1 - 0.06], [u1 - 3.3, 0.45, w1 - 0.06],
          [u1 - 3.3, 3.35, w1 - 0.06], [u0 + 3.3, 3.35, w1 - 0.06], 0, 0, 1, nextSeed(), 0.55);
        pushBandCollider(u0, u1, w0, w1, 0, ARCADE_H);
      } else {
        const wLobbyS = w1 - 2.60;
        pushBox(M.granite, u0, u1, 0, 0.45, w0, wLobbyS, 51);
        pushBox(M.stoneGrey, u0, u1, 0.45, ARCADE_H, w0, wLobbyS, 51);
        // Corner piers carrying tower front over the entrance arcade
        pushBox(spandrelMat, u0, u0 + 0.70, 0, ARCADE_H, w1 - 0.75, w1 - 0.05, 51);
        pushBox(spandrelMat, u1 - 0.70, u1, 0, ARCADE_H, w1 - 0.75, w1 - 0.05, 51);
        pushBandCollider(u0, u0 + 0.70, w1 - 0.75, w1 - 0.05, 0, ARCADE_H);
        pushBandCollider(u1 - 0.70, u1, w1 - 0.75, w1 - 0.05, 0, ARCADE_H);
        pushBandCollider(u0, u1, w0, wLobbyS, 0, ARCADE_H);

        if (idx === 2) {
          // Tower 3 (Św. Marcin 52/56, Bank Pekao): distinctive low-poly triangular entrance wedge projecting south
          const wu0 = u0 + 2.4, wu1 = u1 - 2.4, wMid = (wu0 + wu1) * 0.5, wApex = w1 - 0.25;
          const nL = Math.hypot(wApex - wLobbyS, wMid - wu0);
          pushQuad(M.glassLit, [wu0, 0.30, wLobbyS + 0.04], [wMid, 0.30, wApex],
            [wMid, 3.45, wApex], [wu0, 3.45, wLobbyS + 0.04], -(wApex - wLobbyS) / nL, 0, (wMid - wu0) / nL, nextSeed(), 0.65);
          pushQuad(M.glassLit, [wMid, 0.30, wApex], [wu1, 0.30, wLobbyS + 0.04],
            [wu1, 3.45, wLobbyS + 0.04], [wMid, 3.45, wApex], (wApex - wLobbyS) / nL, 0, (wu1 - wMid) / nL, nextSeed(), 0.65);
          // Red Bank Pekao fascia cap over the triangular vestibule (y = 3.45..4.15)
          pushBox(M.brick, wu0 - 0.15, wu1 + 0.15, 3.45, 4.15, wLobbyS, wApex + 0.10, 59);
          pushBandCollider(wu0, wu1, wLobbyS, wApex, 0, 4.15);
        } else if (style === 'altus') {
          // Tower 5 (Św. Marcin 40, Hotel Altus): identifiable hotel portal with granite apron, dark-metal canopy & warm header
          const hu0 = u0 + 2.2, hu1 = u1 - 2.2;
          pushBox(M.granite, hu0 - 0.6, hu1 + 0.6, 0, 0.18, wLobbyS, w1 + 0.25, 55);
          pushBox(M.darkMetal, hu0, hu0 + 0.35, 0.18, 3.65, wLobbyS, wLobbyS + 0.45, 51);
          pushBox(M.darkMetal, hu1 - 0.35, hu1, 0.18, 3.65, wLobbyS, wLobbyS + 0.45, 51);
          for (let i = 0; i < 3; i++) {
            const dx0 = hu0 + 0.45 + i * ((hu1 - hu0 - 0.90) / 3) + 0.06;
            const dx1 = hu0 + 0.45 + (i + 1) * ((hu1 - hu0 - 0.90) / 3) - 0.06;
            pushQuad(M.glassLit, [dx0, 0.22, wLobbyS + 0.05], [dx1, 0.22, wLobbyS + 0.05],
              [dx1, 3.55, wLobbyS + 0.05], [dx0, 3.55, wLobbyS + 0.05], 0, 0, 1, nextSeed(), 0.78);
          }
          // Projecting dark-metal & orange-trimmed hotel entrance canopy (minY = 3.65 m -> walkable underneath)
          pushBox(M.darkMetal, hu0 - 0.40, hu1 + 0.40, 3.65, 4.08, wLobbyS, w1 + 0.35, 59);
          pushBox(M.plasterOchre, hu0 - 0.42, hu1 + 0.42, 4.08, 4.24, w1 + 0.15, w1 + 0.38, 55);
          pushQuad(M.warmLit, [hu0 + 0.4, 3.74, w1 + 0.40], [hu1 - 0.4, 3.74, w1 + 0.40],
            [hu1 - 0.4, 4.02, w1 + 0.40], [hu0 + 0.4, 4.02, w1 + 0.40], 0, 0, 1);
          pushBandCollider(hu0 - 0.40, hu1 + 0.40, wLobbyS, w1 + 0.35, 3.65, 4.24);
        } else {
          // Towers 1 & 2: recessed glazed lobby entrance under the arcade overhang
          for (let i = 0; i < 4; i++) {
            const dx0 = u0 + 1.0 + i * ((u1 - u0 - 2.0) / 4) + 0.12;
            const dx1 = u0 + 1.0 + (i + 1) * ((u1 - u0 - 2.0) / 4) - 0.12;
            pushQuad(M.glassLit, [dx0, 0.30, wLobbyS + 0.05], [dx1, 0.30, wLobbyS + 0.05],
              [dx1, ARCADE_H - 0.35, wLobbyS + 0.05], [dx0, ARCADE_H - 0.35, wLobbyS + 0.05], 0, 0, 1, nextSeed(), 0.65);
          }
        }
      }

      // 2nd-floor transition band (ARCADE_H..yPod) with visible -y soffit over entrance + recessed structural core
      pushBox(spandrelMat, u0, u1, ARCADE_H, yPod, w0, w1, 59);
      pushBox(spandrelMat, u0 + coreInset, u1 - coreInset, yPod, yRoof - 0.12, w0 + coreInset, w1 - coreInset, 51);

      // 10 upper storeys from yPod to yRoof - 0.45: strictly DISJOINT spandrel bands and window-band corner piers/mullions
      const floors = 10;
      const floorH = (yRoof - 0.45 - yPod) / floors;
      const spH = 1.15;
      const winH = floorH - spH;
      const cpW = 0.35; // corner pier width

      // Horizontal spandrel bands wrapping all four faces (disjoint y intervals: sy0..sy1)
      // On Hotel Altus, corner strips carry full-height orange trim (M.plasterOchre) cleanly split from white spandrels
      for (let f = 0; f <= floors; f++) {
        const sy0 = f === 0 ? yPod : yPod + f * floorH - 0.15;
        const sy1 = f === floors ? yRoof - 0.12 : f === 0 ? sy0 + spH - 0.15 : sy0 + spH;
        if (sy1 <= sy0) continue;
        if (style === 'altus') {
          // Middle spandrel runs between corner strips (disjoint in u and w -> zero coplanar overlap)
          pushBox(spandrelMat, u0 + cpW, u1 - cpW, sy0, sy1, w0, w1, 48); // ±z faces
          pushBox(spandrelMat, u0, u1, sy0, sy1, w0 + cpW, w1 - cpW, 3); // ±x faces
          // Orange corner blocks matching spandrel y-band
          for (const [cx0, cx1, maskX] of [[u0, u0 + cpW, 2], [u1 - cpW, u1, 1]]) {
            for (const [cz0, cz1, maskZ] of [[w0, w0 + cpW, 32], [w1 - cpW, w1, 16]]) {
              pushBox(cornerMat, cx0, cx1, sy0, sy1, cz0, cz1, maskX | maskZ);
            }
          }
        } else {
          pushBox(spandrelMat, u0, u1, sy0, sy1, w0, w1, 51);
        }
      }

      // Continuous horizontal ribbon windows + DISJOINT corner piers & vertical mullions (strictly within wy0..wy1!)
      const nLong = 10;
      const nShort = 5;
      const stepW = (w1 - w0 - 2 * cpW) / nLong;
      const stepU = (u1 - u0 - 2 * cpW) / nShort;
      const litShare = style === 'altus' ? 0.52 : 0.36;
      for (let f = 0; f < floors; f++) {
        const wy0 = yPod + f * floorH + spH - 0.15;
        const wy1 = wy0 + winH;
        // Corner piers strictly within window band wy0..wy1 (zero overlap with spandrel bands above/below!)
        for (const [cx0, cx1, maskX] of [[u0, u0 + cpW, 2], [u1 - cpW, u1, 1]]) {
          for (const [cz0, cz1, maskZ] of [[w0, w0 + cpW, 32], [w1 - cpW, w1, 16]]) {
            pushBox(cornerMat, cx0, cx1, wy0, wy1, cz0, cz1, maskX | maskZ);
          }
        }
        // Slim vertical mullions strictly within wy0..wy1
        for (let i = 1; i < nLong; i++) {
          const mz = w0 + cpW + i * stepW;
          pushBox(mullionMat, u0 - 0.04, u0 + coreInset, wy0, wy1, mz - 0.07, mz + 0.07, 50);
          pushBox(mullionMat, u1 - coreInset, u1 + 0.04, wy0, wy1, mz - 0.07, mz + 0.07, 49);
        }
        for (let i = 1; i < nShort; i++) {
          const mu = u0 + cpW + i * stepU;
          pushBox(mullionMat, mu - 0.07, mu + 0.07, wy0, wy1, w1 - coreInset, w1 + 0.04, 19);
          pushBox(mullionMat, mu - 0.07, mu + 0.07, wy0, wy1, w0 - 0.04, w0 + coreInset, 35);
        }
        // East & west long-face window panes (single outward quads)
        for (let i = 0; i < nLong; i++) {
          const pz0 = w0 + cpW + i * stepW + 0.08;
          const pz1 = w0 + cpW + (i + 1) * stepW - 0.08;
          pushQuad(M.glassLit, [u0 + glassInset, wy0, pz0], [u0 + glassInset, wy0, pz1],
            [u0 + glassInset, wy1, pz1], [u0 + glassInset, wy1, pz0], -1, 0, 0, nextSeed(), litShare);
          pushQuad(M.glassLit, [u1 - glassInset, wy0, pz1], [u1 - glassInset, wy0, pz0],
            [u1 - glassInset, wy1, pz0], [u1 - glassInset, wy1, pz1], 1, 0, 0, nextSeed(), litShare);
        }
        // South & north short-face window panes (single outward quads)
        for (let i = 0; i < nShort; i++) {
          const pu0 = u0 + cpW + i * stepU + 0.08;
          const pu1 = u0 + cpW + (i + 1) * stepU - 0.08;
          pushQuad(M.glassLit, [pu0, wy0, w1 - glassInset], [pu1, wy0, w1 - glassInset],
            [pu1, wy1, w1 - glassInset], [pu0, wy1, w1 - glassInset], 0, 0, 1, nextSeed(), litShare);
          pushQuad(M.glassLit, [pu1, wy0, w0 + glassInset], [pu0, wy0, w0 + glassInset],
            [pu0, wy1, w0 + glassInset], [pu1, wy1, w0 + glassInset], 0, 0, -1, nextSeed(), litShare);
        }
      }

      // Unique exposed slate roof deck + perimeter parapet
      addFlatRoof(u0, u1, w0, w1, yRoof, yPar, parapetMat, 0.38, yRoof - 0.12);
      addRoofColliders(u0, u1, w0, w1, ARCADE_H, yRoof, yPar, 0.38);

      // Rooftop elevator/stair penthouse (unique slate deck + low parapet)
      const pDeck = yPent - 0.22;
      pushBox(M.concrete, pU0, pU1, yRoof, pDeck - 0.12, pW0, pW1, 51);
      addFlatRoof(pU0, pU1, pW0, pW1, pDeck, yPent, M.stoneGrey, 0.28, pDeck - 0.12);
      addRoofColliders(pU0, pU1, pW0, pW1, yRoof, pDeck, yPent, 0.28);
    };

    TOWERS.forEach((t, idx) => buildTower(...t, idx));

    // Tower 2 (Św. Marcin 58/64) iconic red-and-white rooftop telecom mast at exact measured 2024 LiDAR summit cell
    // EPSG:2180 (358730.0, 506620.5) -> site-local (u = -47.49, w = -6.65), with one tight collider per taper band.
    const mx = -47.49;
    const mz = -6.65;
    for (const [mat, hw, y0, y1] of [
      [M.brick, 0.32, 44.63, 47.40],
      [M.plasterWhite, 0.26, 47.40, 50.20],
      [M.brick, 0.20, 50.20, 53.00],
      [M.plasterWhite, 0.14, 53.00, 55.60]
    ]) {
      pushBox(mat, mx - hw, mx + hw, y0, y1, mz - hw, mz + hw, 55);
      pushBandCollider(mx - hw, mx + hw, mz - hw, mz + hw, y0, y1);
    }

    // Emit merged per-material meshes (zero rotated inner groups -> exact scale 1.000)
    for (const [mat, b] of byMat) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      obj.add(m);
    }
    group.add(obj);
    fitToSite([obj], site('Alfa'), colliders, c0, { height: 55.6, horizontal: 1, offset: frameOffset(obj) });
  }

  return disco ? (dt, elapsed) => disco.update(dt, elapsed) : null;
}

export { buildTowerLandmarks, baltykDiscoFrame, BALTYK_PARTS, BALTYK_LEVEL, BALTYK_DISCO_FLOOR, BALTYK_DISCO_PART, BALTYK_DISCO_NEIGHBOUR };
